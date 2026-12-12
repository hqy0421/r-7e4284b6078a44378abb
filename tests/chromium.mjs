import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

async function installedChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    process.env['ProgramFiles'] && join(process.env['ProgramFiles'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    '/usr/bin/chromium',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  for (const path of candidates) {
    if (await stat(path).then(file => file.isFile(), () => false)) {
      return path;
    }
  }
  throw new Error('请将 CHROMIUM_PATH 指向本机 Chromium、Chrome 或 Edge 可执行文件');
}

export async function until(test, description, limit = 6500) {
  const end = Date.now() + limit;
  let reason;
  while (Date.now() < end) {
    try {
      const found = await test();
      if (found) {
        return found;
      }
    } catch (error) {
      reason = error;
    }
    await delay(25);
  }
  throw new Error(`等待超时：${description}`, { cause: reason });
}

class Protocol {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.sequence = 0;
    this.waiting = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.socket.addEventListener('open', resolve, { once: true });
      this.socket.addEventListener('error', reject, { once: true });
    });
    this.socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      const pending = this.waiting.get(message.id);
      if (pending) {
        this.waiting.delete(message.id);
        clearTimeout(pending.timeout);
        if (message.error) {
          pending.reject(new Error(message.error.message));
        } else {
          pending.resolve(message.result);
        }
      } else if (message.method) {
        this.events.push(message);
      }
    });
    this.socket.addEventListener('close', () => {
      for (const pending of this.waiting.values()) {
        clearTimeout(pending.timeout);
        pending.reject(new Error('Chromium 调试通道已关闭'));
      }
      this.waiting.clear();
    });
  }

  async call(method, params = {}) {
    await this.ready;
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error(`Chromium 未响应 ${method}`));
      }, 8000);
      this.waiting.set(id, { resolve, reject, timeout });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const evaluation = await this.call('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true
    });
    if (evaluation.exceptionDetails) {
      throw new Error(evaluation.exceptionDetails.exception?.description
        ?? evaluation.exceptionDetails.text);
    }
    return evaluation.result.value;
  }

  go(url) {
    return this.call('Page.navigate', { url });
  }

  click(selector) {
    return this.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element || element.disabled) throw new Error('操作尚未开放：' + ${JSON.stringify(selector)});
      element.click();
      return true;
    })()`);
  }

  async screenshot() {
    const { data } = await this.call('Page.captureScreenshot', { format: 'png' });
    return Buffer.from(data, 'base64');
  }
}

export async function launchChromium() {
  const binary = await installedChromium();
  const runtime = fileURLToPath(new URL('../.runtime/', import.meta.url));
  await mkdir(runtime, { recursive: true });
  const directory = await mkdtemp(join(runtime, 'chromium-'));
  const process = spawn(binary, [
    '--headless=new',
    '--disable-gpu',
    '--disable-background-networking',
    '--disable-component-update',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${directory}`,
    'about:blank'
  ], { stdio: 'ignore', windowsHide: true });
  let failed;
  process.once('error', error => { failed = error; });
  const end = new Promise(resolve => process.once('exit', resolve));
  let channel;
  async function close() {
    if (channel && channel.socket.readyState === WebSocket.OPEN) {
      await channel.call('Browser.close').catch(() => {});
      channel.socket.close();
    }
    if (process.exitCode === null && !failed) {
      await Promise.race([end, delay(1200)]);
      if (process.exitCode === null) {
        process.kill();
        await Promise.race([end, delay(800)]);
      }
    }
    await rm(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 120 }).catch(() => {});
  }
  try {
    const devTools = await until(async () => {
      if (failed) {
        return false;
      }
      return readFile(join(directory, 'DevToolsActivePort'), 'utf8');
    }, '启动本机 Chromium', 12000);
    const port = devTools.trim().split(/\r?\n/)[0];
    const [target] = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
    channel = new Protocol(target.webSocketDebuggerUrl);
    await channel.call('Page.enable');
    await channel.call('Runtime.enable');
    await channel.call('Network.enable');
    await channel.call('Emulation.setDeviceMetricsOverride', {
      width: 1380,
      height: 950,
      deviceScaleFactor: 1,
      mobile: false
    });
    const browser = await channel.call('Browser.getVersion');
    return { channel, browser, binary, close };
  } catch (error) {
    await close();
    throw failed ?? error;
  }
}

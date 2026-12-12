import { until } from './chromium.mjs';

export async function openDesk(channel, url) {
  await channel.go(url);
  return until(
    () => channel.evaluate("document.querySelector('#preset-hint')?.textContent"),
    '试跑配方可用'
  );
}

export async function selectRecipe(channel, { preset, intent, paper, windowMs } = {}) {
  await channel.evaluate(`(() => {
    const form = document.querySelector('#recipe-form');
    if (${Boolean(preset)}) {
      form.elements.preset.value = ${JSON.stringify(preset ?? '')};
      form.elements.preset.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (${Boolean(intent)}) {
      form.elements.intent.value = ${JSON.stringify(intent ?? '')};
      form.elements.intent.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (${Boolean(paper)}) form.elements.paper.value = ${JSON.stringify(paper ?? '')};
    if (${Boolean(windowMs)}) form.elements.windowMs.value = ${JSON.stringify(windowMs ?? '')};
    return true;
  })()`);
}

export async function startRun(channel, trigger = '#start') {
  const prior = await channel.evaluate("document.querySelector('#frames iframe:last-child')?.dataset.token");
  await channel.click(trigger);
  return until(() => channel.evaluate(`(() => {
    const token = Array.from(document.querySelectorAll('#frames iframe')).at(-1)?.dataset.token;
    return token && token !== ${JSON.stringify(prior ?? '')} ? token : null;
  })()`), '收到新一轮排版');
}

export function iframe(channel, expression, role = '') {
  return channel.evaluate(`(() => {
    const frame = Array.from(document.querySelectorAll('#frames iframe')).find(f => !${JSON.stringify(role)} || f.dataset.role === ${JSON.stringify(role)});
    const doc = frame?.contentDocument;
    const win = frame?.contentWindow;
    if (!doc?.querySelector('#sheet')) return null;
    return (${expression});
  })()`);
}

export function inFrame(channel, expression, description, role = '') {
  return until(() => iframe(channel, expression, role), description);
}

export async function signCurrent(channel) {
  await until(() => channel.evaluate("!document.querySelector('#sign').disabled"), '出现可签样状态');
  await channel.click('#sign');
  return until(
    () => channel.evaluate("document.querySelector('#sign-note').textContent.startsWith('已存签') && document.querySelector('#archive .record-link')?.getAttribute('href')"),
    '出现签样记录链接'
  );
}

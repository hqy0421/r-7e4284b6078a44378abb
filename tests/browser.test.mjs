import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listenPress } from '../server/app.mjs';
import { launchChromium, until } from './chromium.mjs';
import { iframe, inFrame, openDesk, selectRecipe, signCurrent, startRun } from './desk-driver.mjs';

test('Chromium 实际排版、资源竞争、签样与复跑入口', async t => {
  const press = await listenPress();
  t.after(press.close);
  const browser = await launchChromium();
  t.after(browser.close);
  const { channel } = browser;
  t.diagnostic(browser.browser.product);

  await openDesk(channel, press.url);
  const token = await startRun(channel);
  const hero = await inFrame(channel, "doc.querySelector('#cover-art').naturalWidth", '真实图稿到达');
  assert.equal(hero, 960);
  const resource = await inFrame(channel, `(() => {
    const roles = ['hero', 'draft', 'style'];
    const rows = win.performance.getEntriesByType('resource')
      .filter(row => roles.some(role => new URL(row.name).pathname.endsWith('/' + role)));
    if (!roles.every(role => rows.some(row => new URL(row.name).pathname.endsWith('/' + role)))) return null;
    return rows.map(row => ({ name: row.name, end: row.responseEnd, transfer: row.transferSize, protocol: row.nextHopProtocol }));
  })()`, '三项浏览器资源记录');
  for (const role of ['hero', 'draft', 'style']) {
    const row = resource.find(item => new URL(item.name).pathname.endsWith('/' + role));
    assert.ok(row.transfer > 0 && row.end > 0, role);
    assert.equal(row.protocol, 'http/1.1');
  }
  assert.ok(resource.every(row => new URL(row.name).pathname.includes(token)));
  const proofPath = await signCurrent(channel);
  await channel.go(press.url + proofPath);
  const read = await until(() => channel.evaluate("document.querySelector('.proof-sheet h1')?.textContent"), '已签交付页');
  assert.match(read, /河岸/);
  const replay = await channel.evaluate("document.querySelector('#replay-link').href");
  await openDesk(channel, replay);
  assert.ok(await startRun(channel));
});

function heroRows(expression = 'row => new URL(row.name).pathname.includes("/hero")') {
  return `win.performance.getEntriesByType('resource').filter(${expression})`;
}

test('图稿中断时同轮自动补送一次，等待中手点补送不重复发稿', async t => {
  const press = await listenPress();
  t.after(press.close);
  const browser = await launchChromium();
  t.after(browser.close);
  const { channel } = browser;

  await openDesk(channel, press.url);
  await selectRecipe(channel, { preset: 'retry' });
  await startRun(channel);

  const state = await until(async () => {
    const snapshot = await iframe(channel, `(() => {
      const rows = ${heroRows()};
      return {
        ready: win.document.querySelector('#cover-art').naturalWidth === 960,
        retries: rows.filter(row => new URL(row.name).searchParams.get('variant') === 'retry')
          .map(row => row.responseStatus ?? 0),
        failures: rows.filter(row => (row.responseStatus ?? 0) >= 400).length
      };
    })()`);
    return snapshot?.ready && snapshot.retries.includes(200) ? snapshot : null;
  }, '自动补送后原位落图且时序记为成功');
  assert.equal(state.ready, true);
  assert.deepEqual(state.retries, [200]);
  assert.ok(state.failures >= 1);

  await channel.click('#retry');
  await new Promise(resolve => setTimeout(resolve, 400));
  const afterClick = await inFrame(
    channel,
    `${heroRows()}.filter(row => new URL(row.name).searchParams.get('variant') === 'retry').length`,
    '手点后补送请求数不增加'
  );
  assert.equal(afterClick, 1);

  const proofPath = await signCurrent(channel);
  const saved = await fetch(`${press.url}/api/proofs/sheet-river-news`).then(response => response.json());
  assert.equal(saved.kind ?? 'formal', 'formal');
  assert.equal(saved.placements.every(item => !item.missing), true);
  await channel.go(press.url + proofPath);
  await until(() => channel.evaluate("document.querySelector('.proof-art img')"), '正式签样交付页含图');
});

test('补送再断时仅可存缺图试样，交付页保留原图位图注与正文', async t => {
  const press = await listenPress();
  t.after(press.close);
  const browser = await launchChromium();
  t.after(browser.close);
  const { channel } = browser;

  await openDesk(channel, press.url);
  await selectRecipe(channel, { preset: 'retry-lost' });
  await startRun(channel);

  await inFrame(channel, `(() => {
    const rows = ${heroRows()};
    return rows.some(row => new URL(row.name).searchParams.get('variant') === 'retry')
      && win.document.querySelector('#cover-art').naturalWidth === 0;
  })()`, '首送与自动补送均失败');

  await channel.click('#retry');
  await new Promise(resolve => setTimeout(resolve, 400));
  const requestCount = await inFrame(channel, `${heroRows()}.filter(row => new URL(row.name).searchParams.get('variant') === 'retry').length`, '无第二次补送请求');
  assert.equal(requestCount, 1);

  await until(() => channel.evaluate("!document.querySelector('#sign-trial').disabled"), '缺图试样按钮可用');
  assert.equal(await channel.evaluate("document.querySelector('#sign').disabled"), true);
  await channel.click('#sign-trial');
  const link = await until(
    () => channel.evaluate("document.querySelector('#sign-note').textContent.startsWith('已存缺图试样') && document.querySelector('#archive .record-link')?.getAttribute('href')"),
    '出现缺图试样记录'
  );
  assert.match(await channel.evaluate("document.querySelector('#archive .trial-kind')?.textContent"), /缺图试样/);

  await channel.go(press.url + link);
  await until(() => channel.evaluate("document.querySelector('.missing-slot')"), '交付页渲染缺图图位');
  const page = await channel.evaluate(`(() => ({
    banner: document.querySelector('.trial-banner strong')?.textContent,
    caption: document.querySelector('.proof-art figcaption')?.textContent,
    body: document.querySelector('.proof-body p')?.textContent,
    image: document.querySelector('.proof-art img'),
    printButton: document.querySelector('#print')?.textContent
  }))()`);
  assert.match(page.banner, /仅供试印/);
  assert.match(page.caption, /图位待补/);
  assert.ok(page.body.length > 0);
  assert.equal(page.image, null);
  assert.match(page.printButton, /缺图试样/);
});

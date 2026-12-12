import assert from 'node:assert/strict';
import { test } from 'node:test';
import { materialFor } from '../delivery/materials.mjs';
import { profile, declaredPriority, placementPlan } from '../profiles/plans.mjs';
import { Archive } from '../press/archive.mjs';
import { eligibility, createProof, createTrialProof } from '../press/record.mjs';
import { Runs } from '../server/runs.mjs';
import { listenPress } from '../server/app.mjs';

test('刊物配方给出带边界的本机交付条件', () => {
  const narrow = profile({ preset: 'narrow', intent: 'artwork' });
  assert.equal(narrow.paper, 'narrow');
  assert.equal(narrow.heroDelay, 850);
  assert.equal(declaredPriority(narrow.intent, 'hero'), 'high');
  assert.throws(() => profile({ slots: 0 }), RangeError);
  assert.equal(placementPlan(profile({ preset: 'shared' })).length, 2);
});

test('自有图稿提供实际尺寸和指定样式类型', () => {
  const recipe = profile({ preset: 'narrow' });
  const image = materialFor(recipe, 'hero', 'hero-narrow');
  assert.equal(image.contentType, 'image/svg+xml; charset=utf-8');
  assert.match(image.parts[0].toString(), /width="360" height="480"/);
  assert.match(materialFor(recipe, 'style', '').parts[0].toString(), /--editorial-accent/);
});

test('存签归档按值持有证据并有正常查阅入口', () => {
  const archive = new Archive();
  const entry = {
    id: 'proof-native',
    token: 'native1',
    savedAt: new Date().toISOString(),
    composition: { masthead: '样刊', title: '本机签样' },
    selection: { plan: '试印', paperLabel: '宽版', mode: 'single' }
  };
  archive.save(entry);
  entry.composition.title = '另一条';
  assert.equal(archive.open('proof-native').composition.title, '本机签样');
  assert.equal(archive.list()[0].token, 'native1');
});

test('回环 HTTP 入口交付真实正文并记下服务器时序', async t => {
  const press = await listenPress();
  t.after(press.close);
  const page = await fetch(press.url);
  assert.match(await page.text(), /首屏印务室/);
  const created = await fetch(`${press.url}/api/runs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ draftDelay: 60 })
  });
  assert.equal(created.status, 201);
  const run = await created.json();
  const received = await fetch(`${press.url}/assets/${run.token}/draft`);
  assert.match(received.headers.get('server-timing'), /wait;dur=60/);
  assert.match(await received.text(), /press:draft/);
  const ledger = await fetch(`${press.url}/api/runs/${run.token}/ledger`).then(response => response.json());
  assert.equal(ledger.records[0].role, 'draft');
  assert.ok(ledger.records[0].completed >= ledger.records[0].dispatched + 55);
});

function sampleTrace(overrides = {}) {
  return {
    at: 1200,
    readableAt: 480,
    resourceTime: [],
    paint: {},
    shifts: [],
    geometry: {
      width: 980,
      height: 640,
      hero: { naturalWidth: 960, naturalHeight: 360, box: { width: 900, height: 337 } },
      inset: null
    },
    document: { headline: '周末河岸慢行线开放', deck: '副题', lead: '导语', body: ['正文一'] },
    artwork: { state: 'ready', attempts: 1, autoResend: false, resendInFlight: false, reason: '' },
    ...overrides
  };
}

const missingTrace = () => sampleTrace({
  geometry: {
    width: 980,
    height: 640,
    hero: { naturalWidth: 0, naturalHeight: 0, box: { width: 900, height: 337 } },
    inset: null
  },
  artwork: { state: 'missing', attempts: 2, autoResend: true, resendInFlight: false, reason: '缺图' }
});

test('补送再断配方的首送与补送均返回临时不可用', () => {
  const recipe = profile({ preset: 'retry-lost' });
  assert.equal(materialFor(recipe, 'hero', 'hero-wide').status, 503);
  assert.equal(materialFor(recipe, 'hero', 'retry').status, 503);
  const retryRecipe = profile({ preset: 'retry' });
  assert.equal(materialFor(retryRecipe, 'hero', 'hero-wide').status, 503);
  assert.equal(materialFor(retryRecipe, 'hero', 'retry').status, 200);
});

test('资格判定区分主图到齐与缺图，仅缺图时允许试样', () => {
  const runs = new Runs();
  const run = runs.create({ preset: 'retry-lost', windowMs: 2000 });
  assert.equal(eligibility(run, sampleTrace()).allow, true);
  const blocked = eligibility(run, missingTrace());
  assert.equal(blocked.allow, false);
  assert.equal(blocked.artwork, false);
  assert.ok(blocked.conditions.some(item => item.id === 'artwork' && !item.pass));
});

test('主图未到齐不能存正式签样，缺图试样保留图位与图注', () => {
  const runs = new Runs();
  const run = runs.create({ preset: 'retry-lost' });
  assert.throws(() => createProof({ run, trace: missingTrace() }), /正式签样/);
  const trial = createTrialProof({ run, trace: missingTrace() });
  assert.equal(trial.kind, 'trial');
  const cover = trial.placements.find(item => item.id === 'front-cover');
  assert.equal(cover.missing, true);
  assert.ok(cover.label.length > 0);
  assert.equal(trial.validation.artwork, false);
  assert.throws(() => createTrialProof({ run, trace: sampleTrace() }), /正式签样/);
});

test('普通补送成功后仍可存正式签样且图位不标记缺图', () => {
  const runs = new Runs();
  const run = runs.create({ preset: 'retry' });
  const trace = sampleTrace({
    artwork: { state: 'ready', attempts: 2, autoResend: true, resendInFlight: false, reason: '' }
  });
  const proof = createProof({ run, trace });
  assert.equal(proof.kind, 'formal');
  assert.equal(proof.placements.every(item => !item.missing), true);
});

test('回环 HTTP 支持缺图试样存签并渲染保留图位的交付页', async t => {
  const press = await listenPress();
  t.after(press.close);
  const created = await fetch(`${press.url}/api/runs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preset: 'retry-lost' })
  }).then(response => response.json());
  const rejected = await fetch(`${press.url}/api/proofs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: created.token, trace: missingTrace() })
  });
  assert.equal(rejected.status, 409);
  const saved = await fetch(`${press.url}/api/proofs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: created.token, trace: missingTrace(), kind: 'trial' })
  });
  assert.equal(saved.status, 201);
  const entry = await saved.json();
  assert.equal(entry.kind, 'trial');
  const page = await fetch(`${press.url}/proofs/${entry.id}`).then(response => response.text());
  assert.match(page, /缺图试样/);
  assert.match(page, /missing-slot/);
  assert.match(page, /图位待补/);
  assert.match(page, /沿河步道/);
  assert.match(page, /河岸公园路线示意（图位待补）/);
});

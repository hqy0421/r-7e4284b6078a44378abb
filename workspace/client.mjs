import { readJsonData } from '../layout/markup.mjs';
import { profile } from '../profiles/plans.mjs';
import { deskRequest, fillForm, formRecipe, referenceRecipe, RunView } from './session.mjs';
import { DeskView } from './views.mjs';

const config = readJsonData('desk-config');
const form = document.querySelector('#recipe-form');
const frames = document.querySelector('#frames');
const view = new DeskView();
let active;
let reference;
let launching = false;

function field(name) {
  return form.elements.namedItem(name);
}

function describe() {
  const preset = config.presets[field('preset').value];
  const intent = config.intents[field('intent').value];
  document.querySelector('#preset-hint').textContent = `${preset.hint} ${intent.caption}`;
}

function applyPreset() {
  const preset = field('preset').value;
  const selection = profile({ preset, intent: field('intent').value });
  fillForm(form, selection);
  describe();
}

function setup() {
  describe();
  view.update(undefined, undefined);
  void refreshArchive();
  void loadReplay();
}

function update() {
  view.update(active, reference);
}

async function loadReplay() {
  const id = new URLSearchParams(location.search).get('replay');
  if (!id) {
    return;
  }
  try {
    const proof = await deskRequest(`/api/proofs/${encodeURIComponent(id)}`);
    fillForm(form, proof.replay);
    describe();
    view.message('已载入这份签样的试跑配方');
  } catch (error) {
    view.message(error.message);
  }
}

async function refreshArchive() {
  try {
    view.showArchive(await deskRequest('/api/proofs'));
  } catch (error) {
    view.message(error.message);
  }
}

async function begin(kind) {
  if (launching || !form.reportValidity()) {
    return;
  }
  launching = true;
  view.message('');
  try {
    const selected = formRecipe(form);
    const bundle = kind === 'warm' && active ? { ...active.run.recipe } : selected;
    const current = deskRequest('/api/runs', {
      ...bundle,
      mode: kind === 'compare' ? 'variant' : kind
    });
    const comparison = kind === 'compare'
      ? deskRequest('/api/runs', referenceRecipe(selected))
      : undefined;
    const [candidate, baseline] = await Promise.all([current, comparison]);
    active?.dispose();
    reference?.dispose();
    frames.replaceChildren();
    frames.classList.toggle('compare-frames', Boolean(baseline));
    reference = baseline ? new RunView(frames, baseline, '参照轮', update) : undefined;
    active = new RunView(frames, candidate, reference ? '候选轮' : '当前轮', update);
    update();
  } catch (error) {
    view.message(error.message);
  } finally {
    launching = false;
  }
}

async function saveProof(kind) {
  const run = active;
  if (!run?.sample || view.isSaving) {
    return;
  }
  run.capture();
  view.isSaving = true;
  update();
  try {
    const proof = await deskRequest('/api/proofs', {
      token: run.run.token,
      trace: run.sample,
      kind
    });
    view.message(kind === 'trial'
      ? `已存缺图试样（仅供试印，非正式签样）：${proof.title}`
      : `已存签：${proof.title}`);
    await refreshArchive();
  } catch (error) {
    view.message(error.message);
  } finally {
    view.isSaving = false;
    update();
  }
}

const sign = () => void saveProof('formal');
const signTrial = () => void saveProof('trial');

function bind(id, action) {
  document.querySelector(`#${id}`).addEventListener('click', action);
}

window.addEventListener('message', event => {
  for (const run of [active, reference]) {
    if (run?.accepts(event)) {
      run.accept(event);
      return;
    }
  }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  void begin('single');
});
field('preset').addEventListener('change', applyPreset);
field('intent').addEventListener('change', describe);

bind('compare', () => void begin('compare'));
bind('warm', () => void begin('warm'));
bind('capture', () => active?.capture());
bind('promote', () => active?.promote().catch(error => view.message(error.message)));
bind('retry', () => {
  const artwork = active?.sample?.artwork;
  if (artwork?.resendInFlight) {
    view.message('补送已在途，不再重复发稿');
    return;
  }
  if (artwork?.state === 'missing') {
    view.message('本轮补送额度已用完，可存缺图试样后按配方重跑');
    return;
  }
  if (artwork?.state === 'ready') {
    view.message('主图已在原位落图，无需补送');
    return;
  }
  active?.command('retry');
});
bind('annex-action', () => active?.command('annex'));
bind('revise', () => active?.command('revise'));
bind('urgent', () => active?.command('urgent'));
bind('sign', sign);
bind('sign-trial', signTrial);
bind('refresh-archive', () => void refreshArchive());

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => view.select(button.dataset.view));
}
setup();

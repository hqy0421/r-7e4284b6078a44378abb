import { assetPath } from '../profiles/plans.mjs';
import { readJsonData } from './markup.mjs';
import { PreviewCollector } from '../tracing/collector.mjs';
import { inspectLayout } from '../tracing/measure.mjs';

const config = readJsonData('preview-recipe');
const byId = id => document.getElementById(id);
const sheet = byId('sheet');
const model = {
  revision: 'initial',
  annex: null,
  notes: [],
  styleReady: false,
  copyReady: byId('lead').dataset.copy === 'initial',
  hero: {
    state: 'loading',
    attempts: 0,
    autoResend: false,
    resendInFlight: false,
    reason: ''
  }
};

function heroReady() {
  return model.hero.state === 'ready';
}

let coverSequence = 0;

function setCopy(data, state) {
  if (data.title !== undefined) {
    byId('headline').textContent = data.title;
  }
  byId('lead').textContent = data.lead;
  byId('lead').dataset.copy = state;
  model.copyReady = true;
  if (Array.isArray(data.blocks)) {
    byId('body-copy').replaceChildren(...data.blocks.map(block => {
      const p = document.createElement('p');
      p.textContent = block;
      return p;
    }));
  }
}

function note(action, value) {
  model.notes.push({ action, value, at: Math.round(performance.now()) });
  if (model.notes.length > 30) {
    model.notes.shift();
  }
}

function deliver(data) {
  if (window.parent !== window) {
    window.parent.postMessage({ pressPreview: config.token, ...data }, location.origin);
  }
}

function reportError(message) {
  note('交付反馈', message);
  deliver({ type: 'feedback', message });
}

function trackDraft(event) {
  setCopy(event, 'delivered');
  note('稿件交付', '核定稿已排入');
}

function trackFoundation() {
  note('底版', '底版已收到');
}

function installDraftEvents() {
  for (const event of window.pressEvents ?? []) {
    if (event.name === 'draft') {
      trackDraft(event.detail);
    }
    if (event.name === 'foundation') {
      trackFoundation();
    }
  }
  document.addEventListener('press:draft', event => trackDraft(event.detail));
  document.addEventListener('press:foundation', trackFoundation);
}

function watchImage(image, role) {
  if (!image) {
    return;
  }
  const complete = () => note('图稿', `${role}：${image.naturalWidth} × ${image.naturalHeight}`);
  image.addEventListener('load', complete);
  image.addEventListener('error', () => reportError(`${role}暂未交付`));
  if (image.complete && image.naturalWidth) {
    complete();
  }
}

function noteHeroReady() {
  model.hero.state = 'ready';
  model.hero.resendInFlight = false;
  model.hero.reason = '';
  const cover = byId('cover-art');
  note('图稿', `主图：${cover.naturalWidth} × ${cover.naturalHeight}`);
}

function watchCover() {
  const cover = byId('cover-art');
  if (!cover) {
    return;
  }
  coverSequence += 1;
  model.hero.attempts = 1;
  bindCoverRequest(cover);
}

function bindCoverRequest(cover) {
  const sequence = coverSequence;
  const attempt = model.hero.attempts;
  cover.addEventListener('load', () => {
    if (sequence !== coverSequence) {
      return;
    }
    noteHeroReady();
  }, { once: true });
  cover.addEventListener('error', () => {
    if (sequence !== coverSequence) {
      return;
    }
    handleCoverFailure(attempt);
  }, { once: true });
  if (cover.complete) {
    if (cover.naturalWidth) {
      noteHeroReady();
    } else {
      handleCoverFailure(attempt);
    }
  }
}

function handleCoverFailure(attempt) {
  if (attempt !== model.hero.attempts) {
    return;
  }
  model.hero.resendInFlight = false;
  if (attempt === 1) {
    model.hero.state = 'resending';
    model.hero.autoResend = true;
    reportError('主图首次交付中断，正在自动补送');
    sendCoverResend();
    return;
  }
  model.hero.state = 'missing';
  model.hero.reason = '主图补送仍未交付，保留原图位';
  reportError('主图补送仍未交付，已保留原图位，可存缺图试样');
}

function sendCoverResend() {
  const cover = byId('cover-art');
  const candidate = byId('narrow-source');
  if (candidate) {
    candidate.remove();
  }
  coverSequence += 1;
  model.hero.attempts += 1;
  model.hero.resendInFlight = true;
  cover.src = assetPath(config.token, 'hero', 'retry');
  bindCoverRequest(cover);
}

function requestCoverResend(manual) {
  if (model.hero.state === 'ready' || model.hero.state === 'missing') {
    return false;
  }
  if (model.hero.resendInFlight) {
    if (manual) {
      deliver({ type: 'feedback', message: '补送已在途，不再重复发稿' });
    }
    return false;
  }
  note('图稿', '编辑发起补送');
  sendCoverResend();
  return true;
}

async function localData(role) {
  const response = await fetch(assetPath(config.token, role));
  if (!response.ok) {
    throw new Error(`${config.materialLabels[role] ?? '稿件'}暂未交付`);
  }
  return response.json();
}

function prepareAnnex() {
  const element = byId('annex');
  if (!element) {
    return;
  }
  localData('annex').then(data => {
    model.annex = data;
    byId('annex-lead').textContent = data.lead;
    note('附版素材', '已收到附版稿件');
  }).catch(error => reportError(error.message));
  element.addEventListener('toggle', () => {
    note('附版', element.open ? '已展开' : '已折叠');
  });
}

async function applyRevision(role) {
  try {
    const data = await localData(role);
    setCopy(data, 'delivered');
    model.revision = data.revision;
    const mark = data.revision === 'urgent' ? '临时调整' : '普通更订';
    byId('edition-revision').textContent = mark;
    note('更订排入', mark);
    deliver({ type: 'feedback', message: `已排入${mark}` });
  } catch (error) {
    reportError(error.message);
  }
}

function retryCover() {
  if (!requestCoverResend(true)) {
    note('图稿', '手动补送被拦下：补送在途或本轮已无补送额度');
  }
}

function summarize(at) {
  model.styleReady = document.documentElement.dataset.styleReady === 'yes';
  const geometry = inspectLayout(sheet);
  const body = [...byId('body-copy').querySelectorAll('p')].map(p => p.textContent);
  const annex = byId('annex');
  return {
    at,
    copyReady: model.copyReady,
    styleReady: model.styleReady,
    revision: model.revision,
    artwork: { ...model.hero },
    notes: model.notes.slice(),
    geometry,
    document: {
      headline: byId('headline').textContent,
      deck: byId('deck').textContent,
      lead: byId('lead').textContent,
      body,
      annex: annex?.open && model.annex ? { ...model.annex, open: true } : null
    }
  };
}

installDraftEvents();
watchCover();
watchImage(byId('inset-art'), '局部图');
prepareAnnex();

const collector = new PreviewCollector(config, summarize, deliver);
collector.start();

window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.parent
    || event.data?.pressWorkspace !== config.parentToken) {
    return;
  }
  switch (event.data.action) {
    case 'request-report':
      collector.report();
      break;
    case 'retry':
      retryCover();
      break;
    case 'annex':
      if (byId('annex')) {
        byId('annex').open = !byId('annex').open;
      }
      break;
    case 'revise':
    case 'urgent':
      void applyRevision(event.data.action);
      break;
  }
});

window.addEventListener('pagehide', () => collector.dispose(), { once: true });

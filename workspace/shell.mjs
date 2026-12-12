import { editions, intents, papers, presets } from '../profiles/catalog.mjs';
import { inputControls, profile } from '../profiles/plans.mjs';
import { documentShell, escapeHtml, jsonData } from '../layout/markup.mjs';

function options(collection, label) {
  return Object.entries(collection)
    .map(([id, item]) => `<option value="${id}">${escapeHtml(item[label])}</option>`)
    .join('');
}

function controls() {
  const recipe = profile();
  return inputControls().map(({ key, min, max, label, unit }) => `
  <label class="numeric-field">
    <span>${escapeHtml(label)}</span>
    <span class="number">
      <input type="number" name="${key}" min="${min}" max="${max}" value="${recipe[key]}" required>
      <small>${unit}</small>
    </span>
  </label>
`).join('');
}

function recipeForm() {
  return `
<section class="panel settings" aria-labelledby="recipe-title">
  <div class="panel-heading">
    <h2 id="recipe-title">试跑配方</h2>
    <p id="preset-hint"></p>
  </div>
  <form id="recipe-form">
    <div class="recipe-grid">
      <label>样本<select name="preset">${options(presets, 'label')}</select></label>
      <label>刊物<select name="edition">${options(editions, 'name')}</select></label>
      <label>纸幅<select name="paper">${options(papers, 'label')}</select></label>
      <label>交付优先<select name="intent">${options(intents, 'label')}</select></label>
    </div>
    <details class="conditions">
      <summary>交付条件</summary>
      <div class="condition-grid">${controls()}</div>
    </details>
    <div class="actions">
      <button type="submit" class="primary" id="start">开始试跑</button>
      <button type="button" id="compare">开两轮对照</button>
      <button type="button" id="warm">热复跑</button>
    </div>
  </form>
</section>`;
}

function receivingPanel() {
  return `
<section class="panel receiving" aria-labelledby="receive-title">
  <div class="panel-heading">
    <h2 id="receive-title">试跑排版</h2>
    <p id="status" role="status">打开配方后可在印务台收样。</p>
  </div>
  <div class="control-strip" aria-label="当前轮操作">
    <button id="capture" type="button" data-requires-run>提前收样</button>
    <button id="promote" type="button" data-requires-run>提高图稿优先</button>
    <button id="retry" type="button" data-requires-run>补送图稿</button>
    <button id="annex-action" type="button" data-requires-run>展开附版</button>
    <button id="revise" type="button" data-requires-run>普通更订</button>
    <button id="urgent" type="button" data-requires-run>临时调整</button>
  </div>
  <div id="frames" class="frames">
    <p class="placeholder">等待首轮排版</p>
  </div>
</section>`;
}

function evidencePanel() {
  return `
<section class="panel reception" aria-labelledby="evidence-title">
  <div class="panel-heading">
    <h2 id="evidence-title">收样与证据</h2>
    <p>浏览器记录和印务交付使用各自的时间起点。</p>
  </div>
  <div class="summarybar" id="metrics"><p>暂无本轮样本</p></div>
  <div id="comparison"></div>
  <div class="tab-switch" aria-label="本轮取证">
    <button type="button" data-view="resource" aria-pressed="true">Chromium 时序</button>
    <button type="button" data-view="ledger" aria-pressed="false">交付台账</button>
    <button type="button" data-view="layout" aria-pressed="false">版面与收样</button>
  </div>
  <div id="evidence" class="table-scroll">
    <p class="placeholder">尚无时序记录</p>
  </div>
  <div class="actions signing">
    <button id="sign" type="button" class="primary" disabled>存签当前轮</button>
    <button id="sign-trial" type="button" disabled>存缺图试样</button>
    <span id="sign-note" role="status"></span>
  </div>
</section>`;
}

function archivePanel() {
  return `
<section class="panel archive" aria-labelledby="archive-title">
  <div class="panel-heading">
    <h2 id="archive-title">存签记录</h2>
    <button id="refresh-archive" type="button">刷新</button>
  </div>
  <div id="archive" aria-live="polite">
    <p class="placeholder">尚无存签</p>
  </div>
</section>`;
}

export function renderDesk() {
  return documentShell({
    title: 'ResourcePriorityPress · 首屏印务室',
    styles: ['/app/workspace/desk.css'],
    module: '/app/workspace/client.mjs',
    bodyClass: 'desk',
    body: `
<header class="desk-header">
  <div>
    <div class="brand">ResourcePriorityPress</div>
    <h1>首屏印务室</h1>
  </div>
  <div class="desk-caption">本机 Chromium 校样与 HTTP 交付</div>
</header>
<main class="desk-main">
  ${recipeForm()}
  ${receivingPanel()}
  ${evidencePanel()}
  ${archivePanel()}
</main>
${jsonData('desk-config', { presets, intents, papers })}
`
  });
}

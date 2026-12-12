import { documentShell, escapeHtml, jsonData } from '../layout/markup.mjs';
import { roleLabel } from '../profiles/catalog.mjs';

function renderAssets(proof) {
  return proof.placements.map(placement => {
    const label = `${escapeHtml(placement.label)}${placement.missing ? '（图位待补）' : ''}`;
    const art = placement.missing
      ? `<div class="missing-slot" role="img" aria-label="${escapeHtml(placement.label)}图位待补">
      <span>原图位 · 图稿未到齐</span>
    </div>`
      : `<img src="${escapeHtml(`/paper-material/${proof.edition}/${placement.source}`)}" alt="${escapeHtml(placement.label)}">`;
    return `
  <figure class="proof-art${placement.missing ? ' is-missing' : ''}" data-placement="${escapeHtml(placement.id)}" data-crop="${escapeHtml(placement.crop)}">
    ${art}
    <figcaption>${label}</figcaption>
  </figure>`;
  }).join('');
}

function trialBanner(proof) {
  if (proof.kind !== 'trial') {
    return '';
  }
  return `
  <div class="trial-banner" role="note">
    <strong>缺图试样 · 仅供试印</strong>
    <span>本页保留原图位、图注与正文，图稿尚未到齐，不能作为正式签样；补送成功后请重新存正式签样。</span>
  </div>`;
}

function renderLine(line) {
  return `
    <li>
      <span>${escapeHtml(roleLabel(line.role))}</span>
      <span>${escapeHtml(line.initiator)}</span>
      <span>${escapeHtml(line.completion)} ms</span>
      <span>${escapeHtml(line.transfer)} B</span>
    </li>`;
}

function renderSummary(proof) {
  const rows = proof.resources.browser.map(renderLine).join('');
  const local = proof.resources.local.map(record => `
    <li>
      <span>${escapeHtml(roleLabel(record.role))} · 第 ${escapeHtml(record.requestId)} 次入线</span>
      <span>${escapeHtml(record.status)} · 线路 ${escapeHtml(record.lane)}</span>
      <span>${escapeHtml(record.completed ?? record.cancelled ?? '未结束')} ms</span>
    </li>`
  ).join('');
  return `
  <section class="evidence-summary" aria-label="签样证据">
    <h2>签样证据</h2>
    <dl class="proof-meta">
      <div><dt>轮次</dt><dd>${escapeHtml(proof.token)}</dd></div>
      <div><dt>存签</dt><dd><time datetime="${escapeHtml(proof.savedAt)}">${escapeHtml(proof.savedAt)}</time></dd></div>
      <div><dt>配方</dt><dd>${escapeHtml(proof.selection.plan)}</dd></div>
      <div><dt>采样截止</dt><dd>${escapeHtml(proof.selection.cutoffAt)} ms</dd></div>
      <div><dt>实际纸幅</dt><dd>${escapeHtml(proof.geometry.width)} × ${escapeHtml(proof.geometry.height)}</dd></div>
    </dl>
    <details>
      <summary>浏览器已收到的素材</summary>
      <ul class="proof-materials">${rows || '<li>本窗无已完成记录</li>'}</ul>
    </details>
    <details>
      <summary>配套印务交付记录</summary>
      <ul class="proof-materials">${local || '<li>本窗无交付记录</li>'}</ul>
    </details>
  </section>`;
}

export function renderPrint(proof) {
  const { composition, edition, recipe } = proof;
  const kind = proof.kind ?? 'formal';
  const body = composition.blocks.map(line => `<p>${escapeHtml(line)}</p>`).join('');
  const replay = new URLSearchParams({ replay: proof.id });
  return documentShell({
    title: `${composition.masthead} — ${kind === 'trial' ? '缺图试样' : '签样交付页'}`,
    styles: ['/app/press/print.css'],
    bodyClass: 'proof',
    module: '/app/press/print-page.mjs',
    body: `
<nav class="proof-actions" aria-label="签样操作">
  <a href="/">返回印务室</a>
  <a id="replay-link" href="/?${escapeHtml(replay.toString())}">按配方试跑</a>
  <a href="/api/proofs/${escapeHtml(proof.id)}" download="${escapeHtml(proof.id)}.json">保存签样凭据</a>
  <button type="button" id="print">${kind === 'trial' ? '打印缺图试样' : '打印校样'}</button>
</nav>
${trialBanner(proof)}
<main class="proof-sheet" data-edition="${escapeHtml(edition)}" data-preset="${escapeHtml(recipe.preset)}" data-kind="${escapeHtml(kind)}">
  <header>
    <p class="proof-masthead">${escapeHtml(composition.masthead)}</p>
    <h1>${escapeHtml(composition.title)}</h1>
    <p class="proof-deck">${escapeHtml(composition.deck)}</p>
    <p id="signed-lead" class="proof-lead">${escapeHtml(composition.lead)}</p>
  </header>
  ${renderAssets(proof)}
  <section class="proof-body" aria-label="正文">${body}</section>
  ${renderSummary(proof)}
</main>
${jsonData('proof-reference', { id: proof.id, edition: proof.edition, kind })}
`
  });
}

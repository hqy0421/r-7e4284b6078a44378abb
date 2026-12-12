import { browserTable, layoutTable, ledgerTable, metrics, sideBySide } from '../tracing/presentation.mjs';
import { ms } from '../tracing/presentation.mjs';

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) {
    element.textContent = text;
  }
  if (className) {
    element.className = className;
  }
  return element;
}

function table(model) {
  if (!model?.rows.length) {
    return node('p', '暂无对应记录', 'placeholder');
  }
  const element = node('table', undefined, 'observe-table');
  element.setAttribute('aria-label', model.label);
  const headings = node('tr');
  for (const column of model.columns) {
    const cell = node('th', column);
    cell.scope = 'col';
    headings.append(cell);
  }
  const header = node('thead');
  header.append(headings);
  const body = node('tbody');
  for (const row of model.rows) {
    const tr = node('tr');
    for (const text of row) {
      tr.append(node('td', text));
    }
    body.append(tr);
  }
  element.append(header, body);
  return element;
}

function mark(target, sample, delivery) {
  const description = node('dl', undefined, 'metric-grid');
  for (const [label, answer] of metrics(sample, delivery)) {
    const group = node('div');
    group.append(node('dt', label), node('dd', answer));
    description.append(group);
  }
  target.replaceChildren(description);
}

function pill(text, message) {
  const link = node('a', text, 'record-link');
  link.href = message;
  return link;
}

export class DeskView {
  constructor() {
    this.status = document.querySelector('#status');
    this.metrics = document.querySelector('#metrics');
    this.evidence = document.querySelector('#evidence');
    this.comparison = document.querySelector('#comparison');
    this.sign = document.querySelector('#sign');
    this.signNote = document.querySelector('#sign-note');
    this.archive = document.querySelector('#archive');
    this.selected = 'resource';
    this.shouldPaint = 0;
    this.active = null;
    this.background = null;
    this.isSaving = false;
  }

  update(active, background) {
    this.active = active;
    this.background = background;
    if (!this.shouldPaint) {
      this.shouldPaint = requestAnimationFrame(() => {
        this.shouldPaint = 0;
        this.render();
      });
    }
  }

  select(type) {
    this.selected = type;
    for (const button of document.querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === type));
    }
    this.update(this.active, this.background);
  }

  message(text) {
    this.signNote.textContent = text;
  }

  render() {
    const current = this.active;
    const sample = current?.sample;
    const delivery = current?.delivery;
    mark(this.metrics, sample, delivery);
    const info = [
      current ? `轮次 ${current.run.token}` : '等待样本',
      sample ? `观测 ${ms(sample.at)}` : '',
      current?.snapshot ? '收样已冻结' : '采样中',
      current?.feedback
    ].filter(Boolean).join(' · ');
    this.status.textContent = info;
    const contrast = sideBySide(this.background, current);
    this.comparison.replaceChildren(...(contrast ? [table(contrast)] : []));
    const expected = {
      resource: () => browserTable(sample),
      ledger: () => ledgerTable(delivery),
      layout: () => layoutTable(sample)
    };
    this.evidence.replaceChildren(table(expected[this.selected]()));
    for (const button of document.querySelectorAll('[data-requires-run]')) {
      button.disabled = !current;
    }
    const artwork = sample?.artwork;
    const heroMissing = artwork ? artwork.state !== 'ready' : !sample?.geometry?.hero?.naturalWidth;
    const withinWindow = sample && (sample.readableAt === null || sample.readableAt <= current.run.recipe.windowMs);
    this.sign.disabled = this.isSaving || !sample || !withinWindow || heroMissing;
    document.querySelector('#sign-trial').disabled = this.isSaving || !sample || !withinWindow || !heroMissing;
  }

  showArchive(entries) {
    if (!entries.length) {
      this.archive.replaceChildren(node('p', '尚无存签', 'placeholder'));
      return;
    }
    const list = node('ul', undefined, 'record-list');
    for (const entry of entries) {
      const li = node('li');
      const link = pill(`${entry.name} · ${entry.title}`, `/proofs/${entry.id}`);
      if (entry.kind === 'trial') {
        const tag = node('em', '缺图试样', 'record-kind trial-kind');
        link.append(' ', tag);
      }
      const meta = node('span', `${entry.paper} · ${entry.savedAt.slice(0, 16).replace('T', ' ')} UTC`);
      const summary = node('small', entry.plan);
      li.append(link, meta, summary);
      list.append(li);
    }
    this.archive.replaceChildren(list);
  }
}

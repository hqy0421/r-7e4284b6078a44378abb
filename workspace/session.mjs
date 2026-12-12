import { papers } from '../profiles/catalog.mjs';

export async function deskRequest(path, payload = undefined) {
  const options = payload === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  };
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error ?? '本机操作未成功');
  }
  return data;
}

function paperFrame(container, run, label) {
  const card = document.createElement('section');
  const heading = document.createElement('div');
  heading.className = 'frame-heading';
  const title = document.createElement('strong');
  title.textContent = label;
  const line = document.createElement('span');
  line.textContent = `${papers[run.recipe.paper].label} · ${run.token}`;
  heading.append(title, line);
  const scroller = document.createElement('div');
  scroller.className = 'paper-scroll';
  const frame = document.createElement('iframe');
  frame.title = `排版预览 · ${label}`;
  frame.dataset.role = run.mode;
  frame.dataset.token = run.token;
  frame.width = papers[run.recipe.paper].width;
  frame.height = papers[run.recipe.paper].height;
  frame.src = run.preview;
  scroller.append(frame);
  card.className = 'frame-card';
  card.append(heading, scroller);
  container.append(card);
  return frame;
}

export class RunView {
  constructor(container, run, label, change) {
    this.run = run;
    this.label = label;
    this.onChange = change;
    this.frame = paperFrame(container, run, label);
    this.snapshot = null;
    this.current = null;
    this.ledger = null;
    this.deadline = false;
    this.disposed = false;
    this.ledgerPending = false;
    this.lastRead = 0;
    this.feedback = '';
    this.pauseTimer = setTimeout(() => {
      this.deadline = true;
      if (!this.current) {
        this.send('request-report');
        return;
      }
      this.capture();
    }, run.recipe.windowMs + 45);
  }

  command(action) {
    if (!this.disposed) {
      this.send(action);
    }
  }

  send(action) {
    this.frame.contentWindow?.postMessage({
      pressWorkspace: this.run.parentToken,
      action
    }, location.origin);
  }

  accepts(event) {
    return event.origin === location.origin && event.source === this.frame.contentWindow
      && event.data?.pressPreview === this.run.token;
  }

  accept(event) {
    if (event.data.type === 'feedback') {
      this.feedback = event.data.message;
      this.onChange();
    } else if (event.data.type === 'sample') {
      this.current = event.data.value;
      if (this.deadline && !this.snapshot) {
        this.capture();
      }
      if (Math.abs(performance.now() - this.lastRead) > 150 && !this.snapshot) {
        void this.fetchLedger();
      }
      if (!this.snapshot) {
        this.onChange();
      }
    }
  }

  get sample() {
    return this.snapshot?.trace ?? this.current;
  }

  get delivery() {
    return this.snapshot?.ledger ?? this.ledger;
  }

  async fetchLedger() {
    if (this.ledgerPending || this.disposed) {
      return this.ledger;
    }
    this.ledgerPending = true;
    this.lastRead = performance.now();
    try {
      const ledger = await deskRequest(`/api/runs/${this.run.token}/ledger`);
      if (!this.disposed) {
        this.ledger = ledger;
        this.onChange();
      }
      return ledger;
    } catch (error) {
      this.feedback = error.message;
      this.onChange();
      return this.ledger;
    } finally {
      this.ledgerPending = false;
    }
  }

  capture() {
    if (!this.current || this.snapshot || this.disposed) {
      return;
    }
    clearTimeout(this.pauseTimer);
    this.snapshot = {
      trace: this.current,
      ledger: this.ledger
    };
    this.onChange();
  }

  async promote() {
    const ledger = await deskRequest(`/api/runs/${this.run.token}/intent`, { intent: 'artwork' });
    if (!this.disposed) {
      this.ledger = ledger;
      this.feedback = '当前交付计划改为图稿优先';
      this.onChange();
    }
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.pauseTimer);
    this.frame.remove();
  }
}

export function referenceRecipe(candidate) {
  return {
    ...candidate,
    paper: 'wide',
    intent: 'balanced',
    mode: 'ref'
  };
}

export function formRecipe(form) {
  return Object.fromEntries(new FormData(form));
}

export function fillForm(form, recipe) {
  for (const [key, value] of Object.entries(recipe)) {
    const element = form.elements.namedItem(key);
    if (element) {
      element.value = value;
    }
  }
}

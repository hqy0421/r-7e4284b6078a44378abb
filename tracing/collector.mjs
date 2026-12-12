import { resourceRow } from './measure.mjs';

function observe(type, listener) {
  if (!PerformanceObserver.supportedEntryTypes.includes(type)) {
    return null;
  }
  const observer = new PerformanceObserver(list => listener(list.getEntries()));
  observer.observe({ type, buffered: true });
  return observer;
}

export class PreviewCollector {
  constructor(config, sample, deliver) {
    this.config = config;
    this.sample = sample;
    this.deliver = deliver;
    this.rows = new Map();
    this.samples = [];
    this.paint = {};
    this.shifts = [];
    this.observers = [];
    this.interval = 0;
    this.initialFrame = 0;
    this.closed = false;
    this.lastSignature = '';
    this.readableAt = null;
  }

  recordResources(entries) {
    for (const entry of entries) {
      const row = resourceRow(entry);
      if (row) {
        this.rows.set(`${row.name}|${row.start}|${row.initiator}`, row);
      }
    }
  }

  start() {
    performance.setResourceTimingBufferSize(250);
    this.recordResources(performance.getEntriesByType('resource'));
    this.observers.push(
      observe('resource', entries => this.recordResources(entries)),
      observe('paint', entries => this.recordPaint(entries)),
      observe('layout-shift', entries => this.recordShifts(entries))
    );
    this.initialFrame = requestAnimationFrame(() => this.report());
    this.interval = setInterval(() => this.report(), 90);
  }

  recordPaint(entries) {
    for (const entry of entries) {
      this.paint[entry.name] = Math.round(entry.startTime);
    }
  }

  recordShifts(entries) {
    for (const entry of entries) {
      if (!entry.hadRecentInput) {
        this.shifts.push({
          at: Math.round(entry.startTime),
          value: Number(entry.value.toFixed(5))
        });
      }
    }
    this.shifts = this.shifts.slice(-30);
  }

  report() {
    if (this.closed) {
      return;
    }
    this.recordResources(performance.getEntriesByType('resource'));
    const at = Math.round(performance.now());
    const sample = this.sample(at);
    if (sample.geometry.readable && this.readableAt === null) {
      this.readableAt = at;
    }
    const signature = JSON.stringify([
      sample.styleReady,
      sample.copyReady,
      sample.revision,
      sample.document,
      sample.geometry
    ]);
    if (this.lastSignature !== signature) {
      this.samples.push({ at, geometry: sample.geometry, styleReady: sample.styleReady, copyReady: sample.copyReady });
      this.samples = this.samples.slice(-45);
      this.lastSignature = signature;
    }
    this.deliver({
      type: 'sample',
      value: {
        at,
        timeOrigin: performance.timeOrigin,
        resourceTime: [...this.rows.values()].sort((a, b) => a.start - b.start),
        paint: { ...this.paint },
        shifts: this.shifts.slice(),
        samples: this.samples.slice(),
        readableAt: this.readableAt,
        ...sample
      }
    });
  }

  dispose() {
    this.closed = true;
    clearInterval(this.interval);
    cancelAnimationFrame(this.initialFrame);
    for (const observer of this.observers) {
      observer?.disconnect();
    }
  }
}

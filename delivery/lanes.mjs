import { performance } from 'node:perf_hooks';
import { localRank } from '../profiles/plans.mjs';

const millis = value => Math.round(value * 10) / 10;

function timelineMark(warehouse, record, stage, details = {}) {
  const at = millis(performance.now() - warehouse.origin);
  record[stage] = at;
  warehouse.events.push({
    at,
    sequence: warehouse.events.length + 1,
    requestId: record.requestId,
    role: record.role,
    stage,
    ...details
  });
}

function connectionClosed(response) {
  return response.destroyed || response.writableEnded;
}

export class Lanes {
  constructor(slots, intent) {
    this.slots = slots;
    this.intent = intent;
    this.origin = performance.now();
    this.events = [];
    this.records = [];
    this.waiting = [];
    this.openLanes = new Map();
    this.intentHistory = [{ intent, at: 0 }];
  }

  setIntent(intent) {
    this.intent = intent;
    this.intentHistory.push({ intent, at: millis(performance.now() - this.origin) });
  }

  add(response, material, details) {
    const requestId = this.records.length + 1;
    const record = {
      requestId,
      role: material.role,
      kind: material.kind,
      bundle: material.bundle,
      status: material.status,
      plannedPriority: details.priority,
      variant: details.variant,
      path: details.path,
      lane: null,
      bytes: 0
    };
    const job = {
      response,
      material,
      record,
      delayTimer: null,
      tailTimer: null
    };
    this.records.push(record);
    timelineMark(this, record, 'queued', { priority: record.plannedPriority });
    this.waiting.push(job);
    response.once('close', () => this.disconnect(job));
    this.dispatch();
  }

  disconnect(job) {
    const { record } = job;
    if (record.completed !== undefined || record.cancelled !== undefined) {
      return;
    }
    clearTimeout(job.delayTimer);
    clearTimeout(job.tailTimer);
    const position = this.waiting.indexOf(job);
    if (position !== -1) {
      this.waiting.splice(position, 1);
    }
    timelineMark(this, record, 'cancelled', { bytes: record.bytes });
    this.release(job);
  }

  choose() {
    let result = 0;
    for (let i = 1; i < this.waiting.length; i++) {
      const candidate = localRank(this.waiting[i].record.plannedPriority);
      const previous = localRank(this.waiting[result].record.plannedPriority);
      if (candidate > previous) {
        result = i;
      }
    }
    return this.waiting.splice(result, 1)[0];
  }

  dispatch() {
    for (let laneNumber = 1; laneNumber <= this.slots && this.waiting.length; laneNumber++) {
      if (this.openLanes.has(laneNumber)) {
        continue;
      }
      const job = this.choose();
      if (connectionClosed(job.response)) {
        this.disconnect(job);
        continue;
      }
      this.openLanes.set(laneNumber, job);
      job.record.lane = laneNumber;
      timelineMark(this, job.record, 'dispatched', {
        lane: laneNumber,
        priority: job.record.plannedPriority
      });
      job.delayTimer = setTimeout(() => this.sendHeaders(job), job.material.delay);
    }
  }

  sendHeaders(job) {
    const { material, response, record } = job;
    if (connectionClosed(response)) {
      this.disconnect(job);
      return;
    }
    const queueDuration = Math.max(0, record.dispatched - record.queued);
    response.writeHead(material.status, {
      'Content-Type': material.contentType,
      'Cache-Control': material.cacheControl,
      'Server-Timing': `queue;dur=${queueDuration.toFixed(1)}, wait;dur=${material.delay}`,
      'X-Press-Queue-Id': String(record.requestId)
    });
    timelineMark(this, record, 'headers', { status: material.status });
    const [first, ...tail] = material.parts;
    if (!material.stream) {
      this.finish(job, material.parts);
      return;
    }
    response.write(first);
    record.bytes += first.length;
    timelineMark(this, record, 'firstPart', { bytes: first.length });
    job.tailTimer = setTimeout(() => this.finish(job, tail), material.tail);
    this.release(job);
  }

  finish(job, parts) {
    const { response, record } = job;
    if (connectionClosed(response)) {
      this.disconnect(job);
      return;
    }
    const body = Buffer.concat(parts);
    record.bytes += body.length;
    timelineMark(this, record, 'completed', { bytes: record.bytes, status: record.status });
    response.end(body);
    this.release(job);
  }

  release(job) {
    const { lane } = job.record;
    if (this.openLanes.get(lane) === job) {
      this.openLanes.delete(lane);
      this.dispatch();
    }
  }

  latestRecords() {
    const byRole = new Map();
    for (const record of this.records) {
      byRole.set(record.role, { ...record });
    }
    return [...byRole.values()];
  }

  snapshot() {
    return {
      slots: this.slots,
      intent: this.intent,
      elapsed: millis(performance.now() - this.origin),
      occupied: this.openLanes.size,
      queued: this.waiting.length,
      records: this.latestRecords(),
      intentHistory: this.intentHistory.map(move => ({ ...move })),
      events: this.events.filter(event => {
        const current = this.records.findLast(record => record.role === event.role);
        return current?.requestId === event.requestId;
      })
    };
  }
}

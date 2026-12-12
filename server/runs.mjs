import { randomBytes } from 'node:crypto';
import { intents } from '../profiles/catalog.mjs';
import { profile } from '../profiles/plans.mjs';
import { Lanes } from '../delivery/lanes.mjs';
import { problem, verifyToken } from '../press/validation.mjs';

const cap = 120;

function identifier() {
  return randomBytes(9).toString('hex');
}

export class Runs {
  constructor() {
    this.entries = new Map();
  }

  create(input) {
    let recipe;
    try {
      recipe = profile(input);
    } catch (error) {
      throw problem(error.message);
    }
    const parentToken = typeof input.parentToken === 'string'
      ? verifyToken(input.parentToken)
      : identifier();
    const token = identifier();
    const mode = ['single', 'ref', 'variant', 'warm'].includes(input.mode)
      ? input.mode
      : 'single';
    const run = {
      token,
      parentToken,
      recipe,
      mode,
      createdAt: new Date().toISOString(),
      lanes: new Lanes(recipe.slots, recipe.intent)
    };
    this.entries.set(token, run);
    this.trim();
    return run;
  }

  trim() {
    if (this.entries.size <= cap) {
      return;
    }
    for (const [token, run] of this.entries) {
      if (run.lanes.waiting.length === 0 && run.lanes.openLanes.size === 0) {
        this.entries.delete(token);
      }
      if (this.entries.size <= cap) {
        break;
      }
    }
  }

  get(token) {
    const run = this.entries.get(verifyToken(token));
    if (!run) {
      throw problem('此轮排版已不可用，请重新试跑', 404);
    }
    return run;
  }

  move(token, intent) {
    if (!Object.hasOwn(intents, intent)) {
      throw problem('未知优先意图');
    }
    const run = this.get(token);
    run.lanes.setIntent(intent);
    return run.lanes.snapshot();
  }
}

export function publicRun(run) {
  return {
    token: run.token,
    parentToken: run.parentToken,
    mode: run.mode,
    createdAt: run.createdAt,
    recipe: run.recipe,
    preview: `/preview/${run.token}`
  };
}

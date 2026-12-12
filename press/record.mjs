import { clonePlain, proofId } from './validation.mjs';
import { editionCopy, editions, papers } from '../profiles/catalog.mjs';
import { placementPlan, profile, recipeLabel } from '../profiles/plans.mjs';

function labeledTime(milliseconds) {
  return Number.isFinite(milliseconds) ? Math.max(0, Math.round(milliseconds)) : null;
}

export function eligibility(run, trace) {
  const due = run.recipe.windowMs;
  const elapsed = labeledTime(trace?.at);
  const readable = labeledTime(trace?.readableAt);
  const conditions = [
    {
      id: 'capture',
      pass: elapsed !== null,
      detail: elapsed !== null ? '已收到排版观测' : '等待排版观测'
    },
    {
      id: 'first-read',
      pass: readable !== null && readable <= due,
      detail: readable === null ? '未见标题' : `首读 ${readable} ms / 窗口 ${due} ms`
    }
  ];
  return {
    allow: conditions.every(condition => condition.pass),
    conditions,
    elapsed,
    readable
  };
}

function archiveResources(trace, server) {
  const completed = (trace.resourceTime ?? []).slice(0, 80);
  const recordedNames = new Set(completed.map(row => row.name));
  return {
    browser: completed,
    local: server.records.filter(record => recordedNames.has(record.path)),
    shifts: (trace.shifts ?? []).slice(0, 40),
    paint: trace.paint,
    recorded: completed.length
  };
}

function archivePlacements(recipe) {
  const byAsset = new Map();
  for (const position of placementPlan(recipe)) {
    if (!byAsset.has(position.asset)) {
      byAsset.set(position.asset, position);
    }
  }
  return [...byAsset.values()];
}

function archiveCopy(run, sample) {
  const { recipe } = run;
  const edition = editions[recipe.edition];
  const revision = sample.revision;
  const saved = editionCopy(recipe.edition, revision);
  return {
    masthead: edition.name,
    title: saved.title,
    deck: edition.deck,
    lead: saved.lead,
    blocks: edition.blocks,
    revision,
    stock: edition.paper,
    accent: edition.accent
  };
}

function replayRecipe(recipe) {
  const { intent, ...selection } = recipe;
  return profile(selection);
}

export function createProof({ run, trace, savedAt = new Date().toISOString() }) {
  const validation = eligibility(run, trace);
  if (!validation.allow) {
    const error = new Error('当前收样未达签样条件');
    error.status = 409;
    throw error;
  }
  if (!trace.document || !trace.geometry) {
    const error = new Error('收样缺少版面或稿件');
    error.status = 400;
    throw error;
  }
  const recipe = run.recipe;
  const delivery = run.lanes.snapshot();
  return clonePlain({
    id: proofId(recipe.edition),
    savedAt,
    token: run.token,
    edition: recipe.edition,
    recipe,
    selection: {
      paperLabel: papers[recipe.paper].label,
      plan: recipeLabel(recipe),
      mode: run.mode,
      cutoffAt: validation.elapsed
    },
    validation,
    replay: replayRecipe(recipe),
    composition: archiveCopy(run, trace),
    placements: archivePlacements(recipe),
    resources: archiveResources(trace, delivery),
    geometry: trace.geometry
  });
}

export function compactProof(proof) {
  return {
    id: proof.id,
    token: proof.token,
    savedAt: proof.savedAt,
    name: proof.composition.masthead,
    title: proof.composition.title,
    paper: proof.selection.paperLabel,
    mode: proof.selection.mode,
    plan: proof.selection.plan
  };
}

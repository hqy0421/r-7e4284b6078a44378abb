import { editions, intents, papers, presets } from './catalog.mjs';

const controls = Object.freeze({
  styleDelay: { min: 30, max: 2000, label: '样式延迟' },
  draftDelay: { min: 30, max: 2500, label: '正文延迟' },
  heroDelay: { min: 30, max: 3000, label: '主图延迟' },
  ornamentDelay: { min: 30, max: 3000, label: '装饰延迟' },
  windowMs: { min: 250, max: 6500, label: '收样窗口' },
  slots: { min: 1, max: 4, label: '交付线路' }
});

const defaults = Object.freeze({
  styleDelay: 155,
  draftDelay: 230,
  heroDelay: 455,
  ornamentDelay: 520,
  windowMs: 2000,
  slots: 3
});

const lab = Object.freeze({
  narrow: { heroDelay: 850 },
  slowstyle: { styleDelay: 850, draftDelay: 140, heroDelay: 520 },
  retry: { heroDelay: 270 },
  'retry-lost': { heroDelay: 270 },
  compare: { heroDelay: 320, windowMs: 1800 },
  queue: { styleDelay: 155, heroDelay: 180, ornamentDelay: 785, slots: 1, windowMs: 3200 },
  excerpt: { draftDelay: 1050, heroDelay: 380 },
  shared: { heroDelay: 420 },
  stop: { styleDelay: 80, draftDelay: 270, heroDelay: 1800, ornamentDelay: 2400, windowMs: 3000 },
  annex: { heroDelay: 410 },
  revision: { styleDelay: 100, draftDelay: 125, heroDelay: 240 },
  tail: { styleDelay: 100, heroDelay: 130, slots: 1, windowMs: 535 },
  warm: { styleDelay: 180, draftDelay: 240, heroDelay: 390 }
});

const assetKinds = {
  style: 'style',
  draft: 'script',
  hero: 'image',
  inset: 'image',
  ornaments: 'image',
  foundation: 'script',
  annex: 'data',
  'annex-image': 'image',
  revise: 'data',
  urgent: 'data'
};

const bundleNames = {
  style: 'edition-css',
  draft: 'edition-copy',
  hero: 'cover-art',
  inset: 'cover-art',
  ornaments: 'page-ruler',
  foundation: 'paper-base',
  annex: 'annex-copy',
  'annex-image': 'annex-map',
  revise: 'copy-revision',
  urgent: 'copy-urgent'
};

function pick(collection, candidate, fallback) {
  return Object.hasOwn(collection, candidate) ? candidate : fallback;
}

function parseControl(input, key, fallback) {
  const provided = input[key];
  if (provided === undefined || provided === '' || provided === null) {
    return fallback;
  }
  const number = Number(provided);
  const { min, max, label } = controls[key];
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new RangeError(`${label}必须在 ${min} 至 ${max} 之间`);
  }
  return number;
}

export function profile(input = {}) {
  const preset = pick(presets, input.preset, 'regular');
  const recipe = presets[preset];
  const selection = {
    preset,
    edition: pick(editions, input.edition, recipe.edition),
    paper: pick(papers, input.paper, recipe.paper ?? 'wide'),
    intent: pick(intents, input.intent, 'balanced')
  };
  return Object.fromEntries([
    ...Object.entries(selection),
    ...Object.keys(controls).map(key => [key, parseControl(input, key, lab[preset]?.[key] ?? defaults[key])])
  ]);
}

export function inputControls() {
  return Object.entries(controls).map(([key, control]) => ({
    key,
    ...control,
    unit: key === 'slots' ? '条' : 'ms'
  }));
}

export function placementPlan(recipe) {
  const paper = papers[recipe.paper];
  const placements = [
    {
      id: 'front-cover',
      role: 'hero',
      asset: 'cover-art',
      crop: 'full-width',
      label: editions[recipe.edition].imageLabel,
      source: paper.image
    }
  ];
  if (recipe.preset === 'shared') {
    placements.push({
      id: 'route-inset',
      role: 'inset',
      asset: 'cover-art',
      crop: 'detail-east',
      label: editions[recipe.edition].insetLabel,
      source: paper.image
    });
  }
  return placements;
}

export function declaredPriority(intent, role) {
  if (intent === 'artwork' && role === 'hero') {
    return 'high';
  }
  if (intent === 'copy' && role === 'draft') {
    return 'high';
  }
  if (intent === 'copy' && role === 'hero' || intent === 'quiet' && role === 'ornaments') {
    return 'low';
  }
  return 'auto';
}

export function localRank(priority) {
  switch (priority) {
    case 'high':
      return 2;
    case 'low':
      return 0;
    default:
      return 1;
  }
}

export function assetRecipe(recipe, role) {
  let delay;
  let tail = 0;
  let stream = false;
  switch (role) {
    case 'style':
      delay = recipe.styleDelay;
      stream = recipe.preset === 'tail';
      tail = stream ? 730 : 0;
      break;
    case 'draft':
      delay = recipe.draftDelay;
      break;
    case 'hero':
    case 'inset':
      delay = recipe.heroDelay;
      break;
    case 'ornaments':
      delay = recipe.ornamentDelay;
      break;
    case 'foundation':
      delay = 1100;
      break;
    case 'annex':
      delay = 370;
      break;
    case 'annex-image':
      delay = 440;
      break;
    case 'revise':
      delay = 720;
      break;
    case 'urgent':
      delay = 95;
      break;
    default:
      return null;
  }
  return {
    role,
    bundle: bundleNames[role],
    kind: assetKinds[role],
    delay,
    tail,
    stream,
    cachable: recipe.preset === 'warm' && ['style', 'draft', 'hero', 'ornaments'].includes(role)
  };
}

export function assetPath(token, role, variant = '') {
  const suffix = variant ? `?variant=${encodeURIComponent(variant)}` : '';
  return `/assets/${token}/${role}${suffix}`;
}

export function recipeLabel(recipe) {
  return [presets[recipe.preset].label, editions[recipe.edition].name, papers[recipe.paper].label, intents[recipe.intent].label].join(' / ');
}

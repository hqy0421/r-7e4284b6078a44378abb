import { editions } from '../profiles/catalog.mjs';
import { declaredPriority, profile } from '../profiles/plans.mjs';
import { materialFor } from '../delivery/materials.mjs';
import { renderPreview } from '../layout/preview.mjs';
import { renderDesk } from '../workspace/shell.mjs';
import { renderPrint } from '../press/print.mjs';
import { createProof, createTrialProof, eligibility } from '../press/record.mjs';
import { problem, validateTrace } from '../press/validation.mjs';
import { html, inputJson, json, send, serveModule } from './http.mjs';
import { publicRun } from './runs.mjs';

const paperMaterials = new Set(['hero-wide', 'hero-narrow']);

function showMaterial(response, edition, variant) {
  if (!Object.hasOwn(editions, edition) || !paperMaterials.has(variant)) {
    throw problem('未找到可打印素材', 404);
  }
  const material = materialFor(profile({ edition }), 'hero', variant);
  send(response, 200, material.contentType, Buffer.concat(material.parts));
}

function deliverAsset(response, runs, url, token, role) {
  const run = runs.get(token);
  const variant = url.searchParams.get('variant') ?? '';
  const material = materialFor(run.recipe, role, variant);
  if (!material) {
    throw problem('此轮没有该印务素材', 404);
  }
  run.lanes.add(response, material, {
    priority: declaredPriority(run.recipe.intent, role),
    variant,
    path: url.pathname + url.search
  });
}

async function handleRuns(request, response, path, runs) {
  const [token, action] = path;
  const method = request.method;
  if (!token && method === 'POST') {
    const run = runs.create(await inputJson(request));
    json(response, 201, publicRun(run));
    return;
  }
  if (action === 'ledger' && method === 'GET') {
    json(response, 200, runs.get(token).lanes.snapshot());
    return;
  }
  if (action === 'intent' && method === 'POST') {
    const { intent } = await inputJson(request);
    json(response, 200, runs.move(token, intent));
    return;
  }
  if (action === 'eligibility' && method === 'POST') {
    const { trace } = await inputJson(request);
    json(response, 200, eligibility(runs.get(token), validateTrace(trace)));
    return;
  }
  throw problem('未知试跑操作', 404);
}

async function handleProofs(request, response, id, { archive, runs }) {
  const method = request.method;
  if (!id && method === 'GET') {
    json(response, 200, archive.list());
    return;
  }
  if (!id && method === 'POST') {
    const { token, trace, kind } = await inputJson(request);
    const run = runs.get(token);
    const checked = validateTrace(trace);
    const proof = kind === 'trial'
      ? createTrialProof({ run, trace: checked })
      : createProof({ run, trace: checked });
    json(response, 201, archive.save(proof));
    return;
  }
  if (id && method === 'GET') {
    json(response, 200, archive.open(id));
    return;
  }
  throw problem('未知签样操作', 404);
}

export async function route(request, response, services) {
  const { runs, archive, dist } = services;
  const url = new URL(request.url, 'http://127.0.0.1');
  const parts = url.pathname.split('/').filter(Boolean);
  const [area, id, action] = parts;
  if (area === 'api' && id === 'runs') {
    return handleRuns(request, response, parts.slice(2), runs);
  }
  if (area === 'api' && id === 'proofs') {
    return handleProofs(request, response, action, services);
  }
  if (request.method !== 'GET') {
    throw problem('此入口仅供查看', 405);
  }
  switch (area) {
    case undefined:
      html(response, renderDesk());
      return;
    case 'preview':
      html(response, renderPreview(runs.get(id)));
      return;
    case 'proofs':
      html(response, renderPrint(archive.open(id)));
      return;
    case 'paper-material':
      showMaterial(response, id, action);
      return;
    case 'assets':
      deliverAsset(response, runs, url, id, action);
      return;
    case 'app':
      await serveModule(dist, parts.slice(1), response);
      return;
    case 'favicon.ico':
      send(response, 204, 'text/plain', '');
      return;
    default:
      throw problem('印务室没有这个入口', 404);
  }
}

import { editionCopy, editions } from '../profiles/catalog.mjs';
import { assetRecipe } from '../profiles/plans.mjs';
import { escapeHtml } from '../layout/markup.mjs';

const revisionVariants = new Set(['revise', 'urgent']);
const imageVariants = new Set(['hero-wide', 'hero-narrow', 'retry', 'annex']);

const browserDispatch = (kind, data) => {
  const encoded = JSON.stringify(data).replaceAll('<', '\\u003c');
  return `document.dispatchEvent(new CustomEvent('press:${kind}', { detail: ${encoded} }));`;
};

function styleParts(recipe) {
  const { accent, paper } = editions[recipe.edition];
  const front = `
:root {
  --ink: #142b28;
  --editorial-accent: ${accent};
  --stock: ${paper};
  --thin-rule: color-mix(in srgb, var(--ink), transparent 74%);
  --sheet-font: Georgia, "Songti SC", "SimSun", serif;
}
.sheet {
  background: var(--stock);
  color: var(--ink);
  border-top: 8px solid var(--editorial-accent);
}
.cover figcaption {
  letter-spacing: .065em;
  color: var(--editorial-accent);
}
`;
  const finishing = `
.masthead {
  border-color: var(--thin-rule);
}
.reading h1 {
  font-family: var(--sheet-font);
  line-height: 1.12;
  letter-spacing: -.04em;
}
.reading .deck {
  color: var(--editorial-accent);
  font-weight: 680;
}
.body-copy p {
  font-family: var(--sheet-font);
  line-height: 1.57;
}
.annex-sheet {
  border-color: var(--editorial-accent);
}
`;
  return [front, finishing];
}

function landscape(edition, narrow) {
  const { accent, imageLabel } = editions[edition];
  const width = narrow ? 360 : 960;
  const height = narrow ? 480 : 360;
  const x = Math.floor(width / 7);
  const band = narrow ? 80 : 48;
  const waypoints = [
    [x, height - band + 3, '南门'],
    [Math.floor(width * .43), Math.floor(height * .65), '缓坡'],
    [Math.floor(width * .63), Math.floor(height * .38), '转角'],
    [width - x, band + 5, '广场']
  ];
  const route = waypoints.map(([left, top]) => `${left},${top}`).join(' ');
  const paths = Array.from({ length: narrow ? 9 : 16 }, (_, index) => {
    const sx = x * index / 3;
    return `<path d="M ${sx - 100} ${height} Q ${sx + 130} ${height * .51} ${sx + 75} 0"/>`;
  }).join('');
  const markers = waypoints.map(([left, top, label], index) => `
    <circle cx="${left}" cy="${top}" r="11" fill="#f8f4e6" stroke="${accent}" stroke-width="4"/>
    <text x="${left + (index % 2 === 0 ? 15 : -15)}" y="${top - 14}" text-anchor="${index % 2 === 0 ? 'start' : 'end'}" fill="#12342c" font-size="17">${label}</text>
  `).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <title>${escapeHtml(imageLabel)}</title>
    <rect width="100%" height="100%" fill="#e4ecdf"/>
    <g fill="none" stroke="#b8cabb" stroke-width="2">${paths}</g>
    <path d="M 0 ${height * .15} C ${width * .22} ${height * .37} ${width * .15} ${height * .76} 0 ${height * .88}" fill="#c4dada"/>
    <path d="M ${width} ${height * .15} C ${width * .76} ${height * .31} ${width * .87} ${height * .71} ${width} ${height * .87}" fill="#c8ddcd"/>
    <polyline points="${route}" fill="none" stroke="#f7f0d6" stroke-width="15" stroke-linecap="round"/>
    <polyline points="${route}" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-dasharray="12 5"/>
    ${markers}
  </svg>`;
}

function ornament(edition) {
  const accent = editions[edition].accent;
  const rules = Array.from({ length: 28 }, (_, index) => {
    const x = 10 + index * 16;
    const height = index % 4 === 0 ? 12 : 6;
    return `<path d="M${x} 15 v-${height}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="18" viewBox="0 0 460 18">
    <title>排版刻尺</title>
    <g stroke="${accent}" fill="none" stroke-width="1.3"><path d="M3 15 H457"/>${rules}</g>
  </svg>`;
}

function annexImage(edition) {
  const { accent, annexTitle } = editions[edition];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120">
    <title>${escapeHtml(annexTitle)}</title>
    <rect width="480" height="120" rx="8" fill="#eaf1e5"/>
    <path d="M 40,80 H 148 V 42 H 327 V 78 H 437" fill="none" stroke="${accent}" stroke-width="4" stroke-linejoin="round"/>
    <g stroke="${accent}" fill="#fffdf6" stroke-width="3">
      <circle cx="40" cy="80" r="8"/>
      <circle cx="148" cy="42" r="8"/>
      <circle cx="327" cy="42" r="8"/>
      <circle cx="437" cy="78" r="8"/>
    </g>
  </svg>`;
}

export function materialFor(recipe, role, variant) {
  const config = assetRecipe(recipe, role);
  const edition = editions[recipe.edition];
  if (!config) {
    return null;
  }
  let parts;
  let contentType;
  let status = 200;
  switch (role) {
    case 'style':
      contentType = 'text/css; charset=utf-8';
      parts = styleParts(recipe);
      break;
    case 'draft':
      contentType = 'text/javascript; charset=utf-8';
      parts = [browserDispatch('draft', {
        title: edition.heading,
        lead: recipe.preset === 'excerpt'
          ? '经编辑核定：东岸步道九点开放，推车在南侧坡道进入。'
          : edition.lead,
        blocks: edition.blocks
      })];
      break;
    case 'hero':
    case 'inset': {
      if (variant && !imageVariants.has(variant)) {
        return null;
      }
      contentType = 'image/svg+xml; charset=utf-8';
      const narrow = variant === 'hero-narrow' || (variant === 'retry' && recipe.paper === 'narrow');
      const firstDeliveryFails = recipe.preset === 'retry' && variant !== 'retry';
      const everyDeliveryFails = recipe.preset === 'retry-lost';
      if (firstDeliveryFails || everyDeliveryFails) {
        status = 503;
        parts = ['图稿暂未交付'];
        contentType = 'text/plain; charset=utf-8';
      } else {
        parts = [landscape(recipe.edition, narrow)];
      }
      break;
    }
    case 'ornaments':
      contentType = 'image/svg+xml; charset=utf-8';
      parts = [ornament(recipe.edition)];
      break;
    case 'foundation':
      contentType = 'text/javascript; charset=utf-8';
      parts = [browserDispatch('foundation', { available: true })];
      break;
    case 'annex':
      contentType = 'application/json; charset=utf-8';
      parts = [JSON.stringify({ title: edition.annexTitle, lead: edition.annexLead })];
      break;
    case 'annex-image':
      contentType = 'image/svg+xml; charset=utf-8';
      parts = [annexImage(recipe.edition)];
      break;
    default:
      if (!revisionVariants.has(role)) {
        return null;
      }
      contentType = 'application/json; charset=utf-8';
      parts = [JSON.stringify({ ...editionCopy(recipe.edition, role), revision: role })];
      break;
  }
  return {
    ...config,
    status,
    contentType,
    parts: parts.map(part => Buffer.from(part, 'utf8')),
    cacheControl: config.cachable && status === 200 ? 'private, max-age=120' : 'no-store'
  };
}

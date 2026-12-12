function tenth(value) {
  return Math.round(value * 10) / 10;
}

function rectOf(element) {
  if (!element) {
    return null;
  }
  const { x, y, width, height, top, bottom } = element.getBoundingClientRect();
  return {
    x: tenth(x),
    y: tenth(y),
    width: tenth(width),
    height: tenth(height),
    top: tenth(top),
    bottom: tenth(bottom)
  };
}

function inViewport(rect, height) {
  return rect !== null && rect.height > 0 && rect.bottom > 0 && rect.top < height;
}

function asElementState(selector, height) {
  const element = document.querySelector(selector);
  const box = rectOf(element);
  const style = element ? getComputedStyle(element) : null;
  const visible = Boolean(style && style.visibility === 'visible'
    && style.display !== 'none' && Number(style.opacity) !== 0
    && inViewport(box, height));
  return {
    box,
    visible,
    text: element?.textContent?.trim() ?? ''
  };
}

function imageState(selector, viewportHeight) {
  const element = document.querySelector(selector);
  if (!element) {
    return null;
  }
  const box = rectOf(element);
  return {
    box,
    visible: inViewport(box, viewportHeight),
    complete: element.complete,
    naturalWidth: element.naturalWidth,
    naturalHeight: element.naturalHeight,
    source: element.currentSrc ? new URL(element.currentSrc).pathname + new URL(element.currentSrc).search : '',
    appliedCrop: getComputedStyle(element).objectPosition
  };
}

export function inspectLayout(sheet) {
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const headline = asElementState('#headline', height);
  const deck = asElementState('#deck', height);
  const lead = asElementState('#lead', height);
  const hero = imageState('#cover-art', height);
  const inset = imageState('#inset-art', height);
  const copy = asElementState('#body-copy', height);
  return {
    width,
    height,
    paper: sheet.dataset.paper,
    headline,
    deck,
    lead: { ...lead, state: document.querySelector('#lead').dataset.copy },
    hero,
    inset,
    body: copy,
    readable: headline.visible
  };
}

export function resourceRow(entry) {
  const path = new URL(entry.name);
  const [kind, runToken, role] = path.pathname.split('/').filter(Boolean);
  if (path.origin !== location.origin || kind !== 'assets' || !role) {
    return null;
  }
  return {
    role,
    runToken,
    name: path.pathname + path.search,
    variant: path.searchParams.get('variant') ?? '',
    initiator: entry.initiatorType,
    start: tenth(entry.startTime),
    request: tenth(entry.requestStart),
    firstByte: tenth(entry.responseStart),
    completion: tenth(entry.responseEnd),
    duration: tenth(entry.duration),
    transfer: entry.transferSize,
    encoded: entry.encodedBodySize,
    protocol: entry.nextHopProtocol,
    status: entry.responseStatus ?? 0,
    deliveryType: entry.deliveryType ?? '',
    serverTiming: (entry.serverTiming ?? []).map(timing => ({
      name: timing.name,
      duration: tenth(timing.duration)
    }))
  };
}

export function clonePlain(value) {
  return JSON.parse(JSON.stringify(value));
}

export function proofId(edition) {
  return `sheet-${edition}`;
}

export function problem(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function boundedNumber(value, name, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw problem(`收样的${name}无效`);
  }
  return value;
}

export function validateTrace(trace) {
  if (!trace || typeof trace !== 'object') {
    throw problem('缺少排版收样');
  }
  boundedNumber(trace.at, '记录时间', 900000);
  if (trace.readableAt !== null) {
    boundedNumber(trace.readableAt, '首读时间', 900000);
  }
  if (!trace.geometry || typeof trace.geometry !== 'object'
    || typeof trace.geometry.width !== 'number') {
    throw problem('缺少浏览器纸幅');
  }
  if (!trace.document || typeof trace.document.headline !== 'string') {
    throw problem('缺少排版稿件');
  }
  if (!Array.isArray(trace.resourceTime)) {
    throw problem('缺少浏览器资源记录');
  }
  return trace;
}

export function verifyToken(token) {
  if (typeof token !== 'string' || !/^[a-z0-9]{6,32}$/.test(token)) {
    throw problem('无效的轮次路径', 404);
  }
  return token;
}

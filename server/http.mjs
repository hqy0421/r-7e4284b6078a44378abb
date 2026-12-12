import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { problem } from '../press/validation.mjs';

const contentTypes = new Map([
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8']
]);

export function send(response, status, contentType, body, extra = {}) {
  response.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra
  });
  response.end(body);
}

export function json(response, status, data) {
  send(response, status, 'application/json; charset=utf-8', JSON.stringify(data));
}

export function html(response, body) {
  send(response, 200, 'text/html; charset=utf-8', body);
}

export async function inputJson(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw problem('操作需要 JSON 表单', 415);
  }
  const parts = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 256 * 1024) {
      throw problem('收样表单超过本机上限', 413);
    }
    parts.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('invalid input');
    }
    return parsed;
  } catch {
    throw problem('无法读取操作表单');
  }
}

export async function serveModule(base, segments, response) {
  const file = resolve(base, ...segments);
  const type = contentTypes.get(extname(file));
  if (!file.startsWith(base + sep) || !type) {
    throw problem('未找到工作台资源', 404);
  }
  let contents;
  try {
    contents = await readFile(file);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw problem('未找到工作台资源，请先执行本机构建', 404);
    }
    throw error;
  }
  send(response, 200, type, contents);
}

export function sendError(response, error, onError) {
  if (response.headersSent) {
    response.destroy();
    onError(error);
    return;
  }
  if (!error.status || error.status >= 500) {
    onError(error);
  }
  const status = error.status ?? 500;
  json(response, status, { error: status >= 500 ? '印务工作台操作未完成' : error.message });
}

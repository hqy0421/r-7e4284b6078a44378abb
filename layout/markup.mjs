export function escapeHtml(input) {
  return String(input ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function documentShell({ title, styles = [], head = '', body, module = '', bodyClass = '' }) {
  const links = styles.map(path => `<link rel="stylesheet" href="${escapeHtml(path)}">`).join('\n');
  const script = module ? `<script type="module" src="${escapeHtml(module)}"></script>` : '';
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  ${links}
  ${head}
  ${script}
</head>
<body class="${escapeHtml(bodyClass)}">
  ${body}
</body>
</html>`;
}

export function jsonData(name, value) {
  const json = JSON.stringify(value).replaceAll('<', '\\u003c');
  return `<script type="application/json" id="${escapeHtml(name)}">${json}</script>`;
}

export function readJsonData(name) {
  const node = document.getElementById(name);
  if (!node) {
    throw new Error(`缺少页面数据 ${name}`);
  }
  return JSON.parse(node.textContent);
}

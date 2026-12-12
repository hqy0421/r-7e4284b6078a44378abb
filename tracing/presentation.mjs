import { roleLabel } from '../profiles/catalog.mjs';

export function ms(value) {
  return Number.isFinite(value) ? `${Math.round(value)} ms` : '—';
}

function integer(value) {
  return Number.isFinite(value) ? Math.round(value).toLocaleString('zh-CN') : '—';
}

function prettyPriority(value) {
  return { auto: '自动', high: '高', low: '低' }[value] ?? '—';
}

function bytes(value) {
  return Number.isFinite(value) ? `${integer(value)} B` : '—';
}

function roleName(record) {
  const suffix = { 'hero-wide': '宽图', 'hero-narrow': '窄图', retry: '补送' }[record.variant];
  return [roleLabel(record.role), suffix].filter(Boolean).join(' / ');
}

function layoutText(state) {
  if (!state) {
    return '未排入';
  }
  return state.visible ? '在首屏' : '首屏外或隐藏';
}

function boxSize(box) {
  return box ? `${Math.round(box.width)} × ${Math.round(box.height)}` : '—';
}

function transferName(row) {
  if (row.deliveryType === 'cache' || row.transfer === 0 && row.encoded > 0) {
    return '浏览器缓存';
  }
  return row.protocol || '本机请求';
}

function queueValue(row) {
  return row.serverTiming?.find(entry => entry.name === 'queue')?.duration;
}

export function browserTable(sample) {
  const resources = sample?.resourceTime ?? [];
  return {
    label: 'Chromium 资源时序',
    columns: ['素材', '发起者', '开始', '首字节', '结束', '服务器排队', '传输', '来源', 'HTTP'],
    rows: resources.map(row => [
      roleName(row),
      row.initiator,
      ms(row.start),
      ms(row.firstByte || null),
      ms(row.completion),
      ms(queueValue(row)),
      bytes(row.transfer),
      transferName(row),
      row.status || '—'
    ])
  };
}

function recordState(record) {
  if (record.cancelled !== undefined) {
    return '连接关闭';
  }
  if (record.completed !== undefined) {
    return '已完成';
  }
  if (record.headers !== undefined) {
    return '已发首字节';
  }
  if (record.dispatched !== undefined) {
    return '线路已接单';
  }
  return '已入列';
}

export function ledgerTable(ledger) {
  return {
    label: '本机交付台账',
    columns: ['素材', '单号', '入队', '入线', '首字节', '结束', '声明优先', '线路', '状态', '正文长度'],
    rows: (ledger?.records ?? []).map(record => [
      roleName(record),
      record.requestId,
      ms(record.queued),
      ms(record.dispatched),
      ms(record.headers),
      ms(record.completed ?? record.cancelled),
      prettyPriority(record.plannedPriority),
      record.lane ?? '—',
      recordState(record),
      bytes(record.bytes)
    ])
  };
}

export function layoutTable(sample) {
  return {
    label: '预览版面记录',
    columns: ['观测', '纸幅', '正式样式', '标题', '导语', '主图占位', '主图原始尺寸', '核定稿'],
    rows: (sample?.samples ?? []).map(row => {
      const geometry = row.geometry;
      const image = geometry.hero;
      return [
        ms(row.at),
        `${geometry.width} × ${geometry.height}`,
        row.styleReady ? '已用' : '等待',
        layoutText(geometry.headline),
        layoutText(geometry.lead),
        boxSize(image?.box),
        image?.naturalWidth ? `${image.naturalWidth} × ${image.naturalHeight}` : '等待',
        row.copyReady ? '已排' : '等待'
      ];
    })
  };
}

export function metrics(sample, delivery) {
  const resources = sample?.resourceTime ?? [];
  const total = resources.reduce((result, row) => result + row.transfer, 0);
  const shift = sample?.shifts.reduce((sum, item) => sum + item.value, 0);
  const hero = resources.findLast(row => row.role === 'hero');
  return [
    ['首读', ms(sample?.readableAt)],
    ['首次内容绘制', ms(sample?.paint['first-contentful-paint'])],
    ['主图结束', ms(hero?.completion)],
    ['传输', resources.length ? bytes(total) : '—'],
    ['版面位移观测', Number.isFinite(shift) ? shift.toFixed(3) : '—'],
    ['占用线路', delivery ? `${delivery.occupied} / ${delivery.slots}` : '—']
  ];
}

export function sideBySide(reference, candidate) {
  if (!reference?.sample || !candidate?.sample) {
    return null;
  }
  const view = run => [
    `${run.sample.geometry.width} × ${run.sample.geometry.height}`,
    ms(run.sample.readableAt),
    ms(run.sample.resourceTime.findLast(row => row.role === 'hero')?.completion),
    run.sample.styleReady ? '已用' : '等待',
    run.sample.geometry.lead.state
  ];
  return {
    label: '两轮校样对照',
    columns: ['观察项', reference.label, candidate.label],
    rows: ['实测纸幅', '首读', '主图结束', '正式样式', '导语状态']
      .map((label, index) => [label, view(reference)[index], view(candidate)[index]])
  };
}

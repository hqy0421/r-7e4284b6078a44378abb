export const editions = Object.freeze({
  'river-news': {
    name: '河岸早报',
    line: '地方资讯 · 样张 048',
    heading: '周末河岸慢行线开放',
    deck: '社区试走记录与本周的分段开放安排。',
    lead: '东岸入口周六九点开放，沿线两处休息点同时启用。西岸引道下周完成铺设。',
    blocks: [
      '沿河步道连接旧码头和新广场。入口处提供简明路线图，志愿者在第一处转弯指引。',
      '现场维护人员将在中午进行一次巡查。无障碍入口设在南侧，沿坡道可以直达第一个平台。'
    ],
    annexTitle: '附版 · 试走路线',
    annexLead: '从旧码头出发，经白杨坡抵达新广场，全程约二十分钟。',
    revisionLabel: '开放时间更订',
    revisionText: '东岸入口调整为周六十一点开放，开放范围维持原定安排。',
    urgentLabel: '入口临时调整',
    urgentText: '东岸入口改由栈桥进入，周六九点照常开放。',
    imageLabel: '河岸公园路线示意',
    insetLabel: '白杨坡局部示意',
    caption: '编辑台合成图稿 · 东岸慢行路线',
    accent: '#1a695a',
    paper: '#fbf8ee'
  },
  'market-bulletin': {
    name: '市集简讯',
    line: '公共服务 · 样张 019',
    heading: '北门日市换季布展',
    deck: '新摊位分布、排队入口与布展当日通行。',
    lead: '北门入口周日七点开放。鲜花区移至东巷，公共饮水点位于出口附近。',
    blocks: [
      '布展期间保留中间直行通道。摊主从西侧进入，参观者在北门查看摊位表。',
      '午后活动由市集服务台协调。暂存柜位于西门室内区，闭市前半小时停止登记。'
    ],
    annexTitle: '附版 · 摊位分区',
    annexLead: '鲜花区从东巷入口进入，路口设有临时指引。',
    revisionLabel: '摊位分区更订',
    revisionText: '鲜花区临时移至中庭，东巷饮水点维持原位置。',
    urgentLabel: '日市开门调整',
    urgentText: '北门入口调整为八点开放，其他入口开放时间照旧。',
    imageLabel: '北门日市摊位示意',
    insetLabel: '东巷局部示意',
    caption: '编辑台合成图稿 · 北门日市',
    accent: '#8a4e27',
    paper: '#fff9ed'
  }
});

export const papers = Object.freeze({
  wide: { label: '宽版', width: 980, height: 640, image: 'hero-wide', imageWidth: 960, imageHeight: 360 },
  narrow: { label: '窄版', width: 390, height: 650, image: 'hero-narrow', imageWidth: 360, imageHeight: 480 }
});

export const presets = Object.freeze({
  regular: { label: '日常布样', hint: '同一首屏同时交付样式、正文、图稿和装饰。', edition: 'river-news' },
  narrow: { label: '窄版图稿', hint: '首屏采用竖幅路线图，可观察图片到达前后的占位。', edition: 'river-news', paper: 'narrow' },
  slowstyle: { label: '慢样式', hint: '正文先到，正式样式稍后到达。', edition: 'market-bulletin' },
  retry: { label: '图稿中断', hint: '首次图稿交付返回临时不可用，台面可以补送。', edition: 'river-news' },
  'retry-lost': { label: '补送再断', hint: '首次图稿与自动补送均中断，仅可存缺图试样试印。', edition: 'river-news' },
  compare: { label: '并排校样', hint: '在对照入口比较两种优先意图，用同一刊物配方。', edition: 'market-bulletin', paper: 'narrow' },
  queue: { label: '交付积压', hint: '单线路且已有占用，可在等待时提高图稿优先。', edition: 'river-news' },
  excerpt: { label: '摘要迟到', hint: '刊头随初稿出现，后送稿件脚本提供核定导语。', edition: 'river-news' },
  shared: { label: '两版位共图', hint: '主图与局部图取同一付印素材的不同裁切。', edition: 'market-bulletin' },
  stop: { label: '提前收样', hint: '样式可用时，仍有本轮素材在途。', edition: 'river-news' },
  annex: { label: '折叠附版', hint: '附版从预览页展开，供编辑补进本轮交付。', edition: 'market-bulletin' },
  revision: { label: '接连换稿', hint: '普通更订较慢，临时调整较快，均来自本地。', edition: 'river-news' },
  tail: { label: '分段样式', hint: '样式首段很快到达，末段延后，可观察线路占用。', edition: 'market-bulletin' },
  warm: { label: '热复跑', hint: '同一浏览器复跑由多类可缓存资源组成的样例。', edition: 'river-news' }
});

export const intents = Object.freeze({
  balanced: { label: '均衡交付', caption: '沿用浏览器的资源默认优先级。' },
  artwork: { label: '图稿优先', caption: '主图进入高优先意图，其余素材照常。' },
  copy: { label: '读稿优先', caption: '稿件脚本进入高优先意图，主图使用低优先意图。' },
  quiet: { label: '减轻装饰', caption: '降低装饰素材的声明优先级。' }
});

export const roleLabels = Object.freeze({
  style: '正式样式',
  draft: '稿件脚本',
  hero: '主图',
  inset: '局部图',
  ornaments: '装饰',
  foundation: '底版占线',
  annex: '附版数据',
  'annex-image': '附版图',
  revise: '普通更订',
  urgent: '临时调整'
});

export function editionCopy(edition, revision = 'initial') {
  const source = editions[edition];
  if (revision === 'revise') {
    return { title: source.revisionLabel, lead: source.revisionText };
  }
  if (revision === 'urgent') {
    return { title: source.urgentLabel, lead: source.urgentText };
  }
  return { title: source.heading, lead: source.lead };
}

export function roleLabel(role) {
  return roleLabels[role] ?? role;
}

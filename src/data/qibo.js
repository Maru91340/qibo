export const QIBO_NOTICE = '';

export const qiboFilters = {
  kinds: ['全部', '收藏型', '实用派', '图鉴收录', '实机补充', '特殊个体'],
  usages: ['全部', '战斗', '家园生产', '家园耕作', '探索'],
  rarities: ['全部', '普通', '稀有', '闪光', '星彩', '未知']
};

// 变体筛选（2026-11-24）：BWIKI 奇波一览 data-param5/6/7 采集的结构化布尔字段。
// 注意与 rarities 里的「闪光/星彩」稀有度词区分：variants 指「该奇波是否存在该形态」。
export const qiboVariantFilters = [
  { key: 'altColor', label: '异色' },
  { key: 'shiny', label: '闪光' },
  { key: 'starColor', label: '星彩' }
];

export const qibos = [
  {
    id: 'sencai-lingdie',
    name: '森彩灵蝶',
    element: 'grove',
    kind: '收藏型',
    usage: ['探索', '战斗'],
    rarity: '稀有',
    habitat: '森系区域',
    stages: ['一阶', '二阶', '三阶', '四阶'],
    verified: true,
    desc: '前瞻中明确演示了四阶段进化与星彩/闪光/异色稀有形态，是收藏向奇波的代表。',
    skills: ['骑乘解谜', '合击触发']
  },
  {
    id: 'yanbeishou',
    name: '岩背兽',
    element: 'flame',
    kind: '实用派',
    usage: ['家园生产'],
    rarity: '普通',
    habitat: '岩地丘陵',
    stages: ['一阶', '二阶', '三阶'],
    verified: false,
    desc: '示例条目：偏家园自动劳作的负重型奇波，用于占位演示筛选与详情结构。',
    skills: ['搬运', '耕作']
  },
  {
    id: 'chaomingyao',
    name: '潮鸣鳐',
    element: 'flow',
    kind: '实用派',
    usage: ['探索'],
    rarity: '稀有',
    habitat: '椰香海岸',
    stages: ['一阶', '二阶', '三阶'],
    verified: false,
    desc: '示例条目：海岸水域滑翔型奇波，演示按栖息地与元素筛选。',
    skills: ['水域滑翔']
  },
  {
    id: 'leiwenyun',
    name: '雷纹隼',
    element: 'bolt',
    kind: '收藏型',
    usage: ['战斗'],
    rarity: '闪光',
    habitat: '高崖风口',
    stages: ['一阶', '二阶', '三阶', '四阶'],
    verified: false,
    desc: '示例条目：奇波对决中的速攻位，演示闪光形态标签。',
    skills: ['先手突进', '破架势']
  },
  {
    id: 'shuangtilu',
    name: '霜蹄鹿',
    element: 'frost',
    kind: '收藏型',
    usage: ['探索', '家园生产'],
    rarity: '稀有',
    habitat: '雪线林缘',
    stages: ['一阶', '二阶', '三阶'],
    verified: false,
    desc: '示例条目：雪原骑乘型奇波，演示多用途叠加展示。',
    skills: ['雪原骑乘', '采集']
  },
  {
    id: 'fengrongyang',
    name: '风绒羊',
    element: 'grove',
    kind: '实用派',
    usage: ['家园生产'],
    rarity: '普通',
    habitat: '草原牧场',
    stages: ['一阶', '二阶'],
    verified: false,
    desc: '示例条目：产出绒毛类材料的家园型奇波，演示低阶进化链。',
    skills: ['剪毛', '放牧']
  },
  {
    id: 'huiguangdie',
    name: '辉光蝶',
    element: 'astral',
    kind: '收藏型',
    usage: ['战斗', '探索'],
    rarity: '星彩',
    habitat: '星辉裂隙',
    stages: ['一阶', '二阶', '三阶', '四阶'],
    verified: false,
    desc: '示例条目：星辉系奇波，演示与角色合击时的元素覆盖计算。',
    skills: ['合击增幅', '共鸣']
  }
];

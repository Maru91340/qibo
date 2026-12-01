import { META_NOTICE, sections, banners } from './meta.js';

// 首页速查展示对象（涂山小玉/源千代/枫糖/姬瑟贝露 + 萝冠灵狐/岚音花/目绒兔/电灵偶）。
// 云端 seed 发布时可通过 meta.featured 覆盖（normalizeMeta 白名单），无需客户端发版。
export const FEATURED_CHARACTERS = ['ch-8db7bf35e4', 'ch-68ec2c8003', 'ch-bdd96f1dfe', 'ch-8fa0024ae7'];
export const FEATURED_QIBO = ['qi-80614efc75', 'qi-0ae9bb6162', 'qi-ccfacbc32b', 'qi-366c59a9cd'];
import { ELEMENT_NOTICE, elements, counters } from './element.js';
import { QIBO_NOTICE, qibos, qiboFilters, qiboVariantFilters } from './qibo.js';
import { CHARACTER_NOTICE, characters, characterFilters } from './character.js';
import { regionCatalog, affixCatalog, fishingCatalog, characterSupplement, qiboSupplement, spiritSupplement } from './manual-catalogs.js';
// promilia.wiki 公测奇波兜底条目（collect_promilia.py 自动生成，2026-11-29）：
// BWIKI 未收录的公测新奇波（蒜绒/蒜鸟/小火球等 12 条），BWIKI 收录同名条目后按名称去重自动让位
import { promiliaQiboSupplement } from './generated/promilia-qibo-supplement.js';
// promilia.wiki 公测 P1 补齐（2026-11-29，collect_promilia.py 自动生成）：装备 4 + 料理 32；
// 物品（item）段并入范围待定（两站口径差异大，见 docs/数据核对/promilia-items-*.md）
import { promiliaP1Supplement } from './generated/promilia-p1-supplement.js';
// promilia.wiki 公测 P3 补齐（2026-11-29，collect_promilia.py 自动生成）：阅读物 58 + 游戏教程 65
import { promiliaP3Supplement } from './generated/promilia-p3-supplement.js';
// 奇波蛋孵化查询数据（2026-11-30，collect_promilia.py --board egg 自动生成）：
// 94 枚蛋的分档池/候选奇波概率/获取途径，独立 egg schema（normalizeEgg）；
// MP 构建经 promiliaSupplementSwapPlugin 换空模块，数据走云端 getCatalog('egg') 下发
import { promiliaEggData } from './generated/promilia-egg-data.js';
// P1-0：源码引用全量图鉴；小程序/H5 构建时由 vite 插件替换为离线回退子集
// （catalogs-bundled.json，见 vite.config.js），云端种子导出走 esbuild 携带全量。
import generated from './generated/catalogs.json';
import station2 from './generated/station2-qibo-character.json';
import enemyCbt3 from './generated/enemy-cbt3.json';
import equipmentBwiki from './generated/equipment-bwiki.json';
import achievementCbt3 from './generated/achievement-cbt3.json';
import dungeonCbt3 from './generated/dungeon-cbt3.json';
import buildingCbt3 from './generated/building-cbt3.json';
// 副本封面走 detail-assets 云目录口径（MP→cloud:// fileID，H5→CSXYLIC 热链），与敌人列表同源；
// 建筑图标在 wiki 图库（images/wiki/家园），cloudWikiAsset 按路径分流。
import { cloudDetailAsset, cloudWikiAsset } from './site-images.js';

// 分类逻辑版本：映射表/归一规则变更时递增。客户端 getCatalog 用它判定云缓存新旧——
// 只跟数据文件时间戳走的话，catalog.js 逻辑升级（如 R3-10、分类映射）不会被旧缓存感知。
const CATALOG_LOGIC_VERSION = 'v3-20261130';
export const CATALOG_VERSION = `builtin-${CATALOG_LOGIC_VERSION}-${generated.generatedAt || '1'}`;

// —— P2：物品两级分类（对齐 BWIKI 物品导航与竞品种类筛选）——
// 大组（kind）= BWIKI 四大组；子类（category，归一首段）→ 大组的映射表。
// BWIKI 原始 category 本是多标签语义（「材料、食用作物」），归一后保留 categories 数组供任一命中筛选。
const ITEM_KIND_ORDER = ['探索', '养成', '家园', '其他'];
const ITEM_KIND_COLORS = { 探索: '#2f9bff', 养成: '#ff8a3d', 家园: '#28b37a', 其他: '#8a93a8' };
const ITEM_KIND_MAP = {
  // 探索：工具 / 消耗 / 钓鱼 / 道具 / 货币礼包
  料理: '探索', 药剂: '探索', 体力药水: '探索', 星结卡: '探索', 抽卡券: '探索', 绿票: '探索',
  探索工具: '探索', 建造工具: '探索', 采集工具: '探索', 斧头: '探索',
  鱼竿: '探索', 鱼饵: '探索',
  鞍具: '探索', 贝壳: '探索',
  货币: '探索', 礼包: '探索',
  // 养成：角色 / 奇波 / 灵子 / 装备
  角色经验: '养成', 星赐: '养成', 牵绊礼物: '养成', 心愿家具: '养成', 睡衣: '养成', 纪念品: '养成', 临阶材料: '养成',
  奇波回响: '养成', 奇波成长道具: '养成', 奇波果实: '养成', 奇波源脉果: '养成', 奇波经验书: '养成',
  灵子经验: '养成', 定弦: '养成', 随机灵子道具: '养成',
  装备材料: '养成',
  // 家园：作物 / 材料
  种子: '家园', 家园作物: '家园', 作物: '家园', 料理材料: '家园', 工艺品: '家园',
  // 其他
  任务: '其他', 材料: '其他', 其他: '其他'
};
// 类别 → 大组；未入映射表的新类别自动落「其他」
function itemKindOf(category) {
  return ITEM_KIND_MAP[String(category || '').trim()] || '其他';
}

const EMPTY = { notice: '该图鉴暂无条目，等待采集任务补充。', items: [] };
const BWIKI_IMG_BASE = 'https://patchwiki.biligame.com/images/ap/';

function collected(type) {
  const payload = generated.types && generated.types[type];
  if (!payload || !payload.items || !payload.items.length) return null;
  // R3-3：内置子集的 icon 为紧凑相对路径（slimBundled 剥离域名省包体），此处统一还原为完整热链；
  // 全量/云端数据的 icon 本就是完整 URL，前缀判断保证幂等。
  const items = payload.items.map((item) =>
    typeof item.icon === 'string' && item.icon && !item.icon.startsWith('http')
      ? { ...item, icon: BWIKI_IMG_BASE + item.icon }
      : item
  );
  return { notice: payload.notice, items };
}

// BWIKI 战斗定位 → 现有筛选词（战斗职业 爆发/猛攻/破坏→输出、增幅/赋予→辅助；未匹配返回空串，前端不渲染定位 chip）
function mapRole(raw) {
  const r = String(raw || '');
  if (!r || r === '待核实' || r === '待补充') return '';
  if (/输出|爆发|猛攻|破坏/.test(r)) return '输出';
  if (/副C/i.test(r)) return '副C';
  if (/减益|增益|辅助|治疗|护盾|调谐|增幅|赋予/.test(r)) return '辅助';
  if (/控制/.test(r)) return '控制';
  if (/坦克|防御|生存/.test(r)) return '坦克';
  return '';
}

// 从 BWIKI 描述尾段「获取：xxx,yyy」解析获取途径（竞品材料详情有对应区块）
function parseObtain(desc) {
  const text = String(desc || '');
  const parts = text.split('；');
  for (let i = parts.length - 1; i >= 0; i--) {
    const seg = parts[i].trim();
    if (/^获取[:：]/.test(seg)) {
      return seg.replace(/^获取[:：]/, '').split(/[，,]/).map((x) => x.trim()).filter(Boolean);
    }
  }
  return [];
}

function withLinks(payload) {
  if (!payload || !payload.items) return payload;
  return {
    notice: payload.notice,
    items: payload.items.map((item) => {
      const obtainedFrom = parseObtain(item.desc);
      // 用途角标（对齐竞品：养成=养成类材料；可刷=获取途径含可重复场景）
      const usage = [];
      if (/星赐|材料|定弦|突破/.test(item.category || '') || /星赐|突破|印突/.test(item.desc || '')) usage.push('养成');
      if (obtainedFrom.some((way) => /副本|委托|家园|商店|采集|劳务|合成/.test(way))) usage.push('可刷');
      return { ...item, obtainedFrom, usage };
    })
  };
}

// BWIKI 真实条目（中文元素名 → 元素 key）
const ELE_KEY = { 火: 'flame', 焰: 'flame', 水: 'flow', 流: 'flow', 冰: 'frost', 霜: 'frost', 雷: 'bolt', 电: 'bolt', 木: 'grove', 草: 'grove', 地: 'earth', 林: 'grove', 光: 'astral', 星: 'astral', 辉: 'astral', 风: 'wind', 暗: 'dark' };
function wikiEle(tags) {
  for (const tag of tags || []) {
    if (ELE_KEY[tag]) return ELE_KEY[tag];
    for (const ch of tag) if (ELE_KEY[ch]) return ELE_KEY[ch];
  }
  return 'unknown';
}

// 真实奇波追加到示例数据后：206+ 条 BWIKI 收录
// R2-6 分级描述解压：{tpl:'…{}…', nums:[[级1数字…],…]} → levels:[{lv,desc}]
function decompressSkillLevels(skill) {
  if (!skill || !skill.lvls || !Array.isArray(skill.lvls.nums)) return skill;
  const { tpl, nums } = skill.lvls;
  const levels = nums.map((list, idx) => {
    let i = 0;
    const text = tpl.replace(/\{\}/g, () => (list && list[i] != null ? String(list[i++]) : ''));
    return { lv: idx + 1, desc: text };
  });
  const out = { name: skill.name, type: skill.type, desc: skill.desc };
  if (levels.length > 1) out.levels = levels;
  return out;
}

const station2Qibo = new Map((station2.qibo || []).map((item) => [item.name, item.fields || {}]));
const station2Character = new Map((station2.character || []).map((item) => [item.name.replace(/\s/g, ''), item.fields || {}]));
const STATION2_SOURCE = station2.source || '公开资料整理（2026-11-17）';
function fieldRows(fields, skip = []) {
  const omitted = new Set(skip);
  return Object.entries(fields || {}).filter(([label, value]) => !omitted.has(label) && value !== '' && value != null && !Array.isArray(value)).map(([label, value]) => ({ label, value }));
}
export function applyStation2Overlay(type, payload) {
  if (!payload || !Array.isArray(payload.items) || (type !== 'qibo' && type !== 'character')) return payload;
  if (type === 'qibo') {
    return { ...payload, notice: `${payload.notice || ''} · 字段补齐自 ${STATION2_SOURCE}`, items: payload.items.map((item) => {
      const raw = station2Qibo.get(item.name) || {};
      const hasRaw = Object.keys(raw).length > 0;
      const rawSkills = Array.isArray(raw['技能']) ? raw['技能'] : [];
      const tags = String(raw['元素'] || '').split(/[、,，]/).filter(Boolean);
      return { ...item,
        desc: raw['描述'] || item.desc,
        element: tags.length ? wikiEle(tags) : item.element,
        elements: tags.length ? [...new Set(tags.map((tag) => wikiEle([tag])).filter((key) => key !== 'unknown'))] : item.elements,
        fields: fieldRows(raw, ['元素', '描述', '技能', '特性']).length ? fieldRows(raw, ['元素', '描述', '技能', '特性']) : item.fields,
        skills: rawSkills.length ? rawSkills : item.skills,
        sections: raw['特性'] ? [{ title: '特性', text: raw['特性'] }] : item.sections,
        ...(hasRaw ? { dataSource: STATION2_SOURCE } : {}) };
    }) };
  }
  // 角色分支不追加来源说明（notice 由 content.js 置空，页面不显示脚注）；仅合并字段数据
  return { ...payload, items: payload.items.map((item) => {
    const raw = station2Character.get(item.name.replace(/\s/g, '')) || {};
    const hasRaw = Object.keys(raw).length > 0;
    const tags = String(raw['元素'] || '').split(/[、,，]/).filter(Boolean);
    return { ...item,
      rarity: (raw['稀有度'] || item.rarity || '').replace('5星', 'SSR').replace('4星', 'SR').replace('3星', 'R'),
      desc: raw['描述'] || raw['简介'] || item.desc,
      role: mapRole(raw['战斗定位'] || item.role),
      element: tags.length ? wikiEle(tags) : item.element,
      elements: tags.length ? [...new Set(tags.map((tag) => wikiEle([tag])).filter((key) => key !== 'unknown'))] : item.elements,
      weapon: raw['武器'] || item.weapon || '', camp: raw['阵营'] || item.camp || '', race: raw['种族'] || item.race || '',
      ...(hasRaw ? { station2Fields: raw, dataSource: STATION2_SOURCE } : {}) };
  }) };
}

function mapWikiQibo(payload) {
  if (!payload) return [];
  return payload.items.map((item) => ({
    id: item.id,
    name: item.name,
    element: wikiEle(item.tags),
    elements: [...new Set((item.tags || []).map((tag) => wikiEle([tag])).filter((key) => key !== 'unknown'))],
    kind: '图鉴收录',
    usage: ['战斗'],
    rarity: (item.rarity || '未知').replace('5星', '五星').replace('4星', '四星').replace('3星', '三星') || '未知',
    habitat: '资料整理中',
    stages: ['一阶', '二阶', '三阶'],
    // 2026-11-24：异色/闪光/星彩结构化标志（BWIKI 奇波一览 data-param5/6/7），
    // 供客户端 variants 筛选与详情页四形态切换；CBT3 时期的 forms 标签已清洗。
    altColor: item.altColor === true,
    shiny: item.shiny === true,
    starColor: item.starColor === true,
    verified: true,
    desc: item.desc || item.summary || '',
    skills: (item.skills || []).map(decompressSkillLevels),
    icon: item.icon || '',
    fields: item.fields || [],
    sections: item.sections || []
  }));
}

function mapWikiChar(payload) {
  if (!payload) return [];
  return payload.items.map((item) => ({
    id: item.id,
    name: item.name,
    title: item.title || '',
    element: wikiEle(item.tags),
    elements: [...new Set((item.tags || []).map((tag) => wikiEle([tag])).filter((key) => key !== 'unknown'))],
    role: mapRole(item.role),
    rarity: (item.rarity || '未知').replace('5星', 'SSR').replace('4星', 'SR').replace('3星', 'R') || '未知',
    desc: item.desc || item.summary || '',
    skills: item.skills || [],
    teams: [],
    verified: true,
    icon: item.icon || '',
    weapon: item['武器'] || '',
    camp: item['阵营'] || '',
    race: item['种族'] || ''
  }));
}

function mergeByName(primary, secondary) {
  const seen = new Set(primary.items.map((item) => item.name));
  const extra = secondary.items.filter((item) => !seen.has(item.name));
  return { notice: primary.notice, items: primary.items.concat(extra) };
}

// R3-10：物品「种类」主类别归一（对齐竞品种类筛选）：BWIKI 类别为「A、B」组合值导致 facet 碎片化，
// 取首段为主类别；原始组合信息保留在 fields/desc。运行时派生，不改 generated 原始数据。
// P2 升级：组合值拆进 categories 数组（筛选任一命中），并派生大组 kind（探索/养成/家园/其他）。
function normalizeItemKind(payload) {
  if (!payload || !payload.items) return payload;
  return {
    ...payload,
    items: payload.items.map((item) => {
      const category = String(item.category || '').split('、')[0] || item.category;
      const categories = String(item.category || '').split('、').map((part) => part.trim()).filter(Boolean);
      return {
        ...item,
        category,
        categories: categories.length ? categories : [category],
        kind: itemKindOf(category)
      };
    })
  };
}

const itemPayload = normalizeItemKind(collected('item'));
const materialPayload = collected('material') ||
  (itemPayload
    ? { notice: itemPayload.notice, items: itemPayload.items.filter((item) => /材料|素材/.test(item.category)) }
    : EMPTY);

// R3-9：钓鱼类别归并对齐竞品口径（鱼类 30 / 鱼竿 11 / 其他 20=钓点+事件+鱼饵）
// BWIKI 原始类别混杂（材料、鱼类/鱼类/鱼竿/鱼饵/钓点/钓鱼事件），归并后 facet 与图示分布一致
function normalizeFishing(payload) {
  if (!payload || !payload.items) return payload;
  const mapCategory = (raw) => {
    const cat = String(raw || '');
    if (cat === '鱼竿') return '鱼竿';
    if (cat === '鱼类' || cat === '材料、鱼类') return '鱼类';
    return '其他';
  };
  return {
    ...payload,
    items: payload.items.map((item) => ({ ...item, category: mapCategory(item.category) }))
  };
}

const fishingPayload = normalizeFishing(
  collected('fishing') ? mergeByName(collected('fishing'), fishingCatalog) : fishingCatalog
);
const wikiQiboItems = mapWikiQibo(collected('qiboWiki'));
const wikiCharItems = mapWikiChar(collected('charWiki'));

export const bundledCatalog = {
  meta: { notice: META_NOTICE, sections, banners, featured: { character: FEATURED_CHARACTERS, qibo: FEATURED_QIBO } },
  element: { notice: ELEMENT_NOTICE, elements, counters },
  qibo: {
    notice: `已收录 ${wikiQiboItems.length + qibos.length + qiboSupplement.items.length + promiliaQiboSupplement.items.length} 条奇波条目，持续更新。`,
    // variants：异色/闪光/星彩形态筛选（normalizeQibo 校验白名单与条目标志一致性）
    filters: { ...qiboFilters, variants: qiboVariantFilters },
    // R2-5：按名称去重（wiki 优先，supplement 为 BWIKI 索引未收录的特殊个体等手工条目兜底；
    // promiliaQiboSupplement 为公测新奇波自动兜底，2026-11-29）
    items: (() => {
      const seen = new Set();
      return wikiQiboItems
        .concat(qibos, qiboSupplement.items, promiliaQiboSupplement.items)
        .filter((item) => {
          const name = item.name || '';
          if (!name || seen.has(name)) return false;
          seen.add(name);
          return true;
        });
    })()
  },
  character: {
    notice: `已收录 ${wikiCharItems.length + characters.length + characterSupplement.items.length} 名角色，持续更新。`,
    filters: characterFilters,
    items: wikiCharItems.concat(characters, characterSupplement.items)
  },
  guide: (() => {
    const payload = collected('guideWiki');
    // promiliaP3Supplement.guide：游戏内教程 65 条（promilia 教程分类，2026-11-29 P3）
    const extra = promiliaP3Supplement.guide.items || [];
    if (!payload) return extra.length ? promiliaP3Supplement.guide : { notice: '攻略一图流待采集。', items: [] };
    const seen = new Set(payload.items.map((item) => item.name));
    return { ...payload, items: payload.items.concat(extra.filter((item) => !seen.has(item.name))) };
  })(),
  // 灵子：BWIKI 未收录的公测新灵子由 spiritSupplement 兜底（按名称去重，wiki 收录后自动让位）
  spirit: (() => {
    const payload = collected('spirit');
    if (!payload) return spiritSupplement;
    const seen = new Set(payload.items.map((item) => item.name));
    return { notice: payload.notice, items: payload.items.concat(spiritSupplement.items.filter((item) => !seen.has(item.name))) };
  })(),
  // 物品图鉴 + promiliaP1Supplement.item 精选兜底（道具/奇波蛋/鞍具/货币 294 条，2026-11-29
  // 用户拍板范围；任务道具 278 条不并入），名称去重，BWIKI 收录后自动让位
  item: (() => {
    if (!itemPayload) return promiliaP1Supplement.item.items.length ? withLinks(promiliaP1Supplement.item) : EMPTY;
    const seen = new Set(itemPayload.items.map((entry) => entry.name));
    return withLinks({
      ...itemPayload,
      items: itemPayload.items.concat(promiliaP1Supplement.item.items.filter((entry) => !seen.has(entry.name)))
    });
  })(),
  // P2：装备图鉴接 BWIKI 富数据（部位/职业/套装效果/主属性品质点/升星词条），按名称 join；
  // join 不上的条目原样保留（equip 为空时详情页对应 Tab 显空态）。
  // promiliaP1Supplement：公测新装备兜底（2026-11-29，名称去重，BWIKI 收录后自动让位）。
  equipment: (() => {
    const payload = collected('equipment');
    if (!payload) return EMPTY;
    const enrichByName = new Map((equipmentBwiki.items || []).map((item) => [item.name, item]));
    const mapped = payload.items.map((item) => {
      const enrich = enrichByName.get(item.name);
      return enrich ? { ...item, slot: enrich.slot || item.category, profession: enrich.profession || '通用', suit: enrich.suit || '无套装', equip: enrich } : item;
    });
    const seen = new Set(mapped.map((item) => item.name));
    return {
      ...payload,
      items: mapped.concat(promiliaP1Supplement.equipment.items.filter((item) => !seen.has(item.name)))
    };
  })(),
  material: materialPayload ? withLinks(materialPayload) : EMPTY,
  // 公测新料理档位兜底（promiliaP1Supplement.food，名称去重）
  food: (() => {
    const payload = collected('food');
    if (!payload) return promiliaP1Supplement.food.items.length ? promiliaP1Supplement.food : EMPTY;
    const seen = new Set(payload.items.map((item) => item.name));
    return { ...payload, items: payload.items.concat(promiliaP1Supplement.food.items.filter((item) => !seen.has(item.name))) };
  })(),
  fishing: fishingPayload,
  // P2：敌人图鉴切换 CBT3 全量实装数据（321 名，含 类型/元素/机制特性 筛选字段与图标）；
  // 采集产物为空时回退手工示例目录。元素中文名归一为元素 key（供图标/配色渲染）。
  enemy: (() => {
    if (!enemyCbt3.items || !enemyCbt3.items.length) return EMPTY;
    const nameKey = new Map(elements.map((row) => [row.name, row.key]));
    const items = enemyCbt3.items.map((item) => ({ ...item, element: nameKey.get(item.element) || item.element || 'unknown' }));
    const typeCount = items.reduce((acc, item) => { acc[item.category] = (acc[item.category] || 0) + 1; return acc; }, {});
    return {
      notice: `敌人图鉴：共 ${items.length} 名（Boss ${typeCount.BOSS || 0} / 精英 ${typeCount['精英'] || 0} / 普通 ${typeCount['普通'] || 0}）。`,
      items
    };
  })(),
  // P2：副本图鉴切换 CBT3 全量实装数据（170 个：委托/危机战役/材料本）。
  // 通用契约映射：category=副本类型、rarity=推荐等级、area=地区（筛选维度）、
  // icon=主要敌人封面（cloudDetailAsset 双端口径）、sections=敌人阵容/三档奖励。
  // 19 个编号在危机战役/材料本间复用（站点自身缺陷），id 加后缀消歧。
  dungeon: (() => {
    if (!dungeonCbt3.items || !dungeonCbt3.items.length) return EMPTY;
    const KIND_SUFFIX = { 委托: 'e', 危机战役: 'c', 材料本: 'm' };
    const dupNos = dungeonCbt3.items.reduce((acc, item) => { acc[item.no] = (acc[item.no] || 0) + 1; return acc; }, {});
    const dupKeys = new Set(Object.keys(dupNos).filter((no) => dupNos[no] > 1));
    const rewardText = (rows) => rows.map((row) => `${row.name}${row.count ? ` ×${row.count}` : ''}`).join('、');
    const items = dungeonCbt3.items.map((raw) => {
      const suffix = dupKeys.has(raw.no) ? (KIND_SUFFIX[raw.kind] || 'x') : '';
      const detail = !raw.detailMissing;
      const enemyCount = (raw.waves || []).reduce((sum, wave) => sum + wave.length, 0);
      const fields = [];
      const pushField = (label, value) => { if (value) fields.push({ label, value: String(value) }); };
      if (detail) {
        pushField('编号', raw.code);
        pushField('类型', raw.kind);
        pushField('地区', raw.areaText || raw.area);
        pushField('推荐等级', raw.levelText);
        pushField('体力', raw.stamina);
        pushField('解锁条件', raw.unlock);
        pushField('难度调整', raw.difficulty);
      } else {
        pushField('类型', raw.kind);
        pushField('地区', raw.areaText || raw.area);
        pushField('推荐等级', `Lv.${raw.level}`);
        pushField('体力', raw.stamina);
      }
      const sections = [];
      if (detail) {
        const enemyLines = (raw.waves || []).flatMap((wave, waveIndex) => wave.map((enemy) => {
          const stats = enemy.stats || {};
          const bits = [];
          if (stats.atk) bits.push(`攻击 ${stats.atk.value}`);
          if (stats.def) bits.push(`防御 ${stats.def.value}`);
          if (stats.hp) bits.push(`生命 ${stats.hp.value}`);
          if (stats.stance) bits.push(`架势 ${stats.stance.value}`);
          const waveHead = (raw.waves || []).length > 1 ? `第 ${waveIndex + 1}波 · ` : '';
          return `${waveHead}${enemy.name}（${enemy.type || '敌人'}${enemy.element ? '·' + enemy.element : ''}）${bits.join(' / ')}`;
        }));
        if (enemyLines.length) sections.push({ title: '敌人阵容', text: enemyLines.join('\n') });
      }
      const rewards = (detail && raw.rewards && raw.rewards.length ? raw.rewards : raw.listRewards) || [];
      if (rewards.length) sections.push({ title: '通关奖励', text: rewardText(rewards) });
      if (detail && raw.starRewards && raw.starRewards.length) {
        sections.push({
          title: '星级奖励',
          text: raw.starRewards.map((tier) => `${'★'.repeat(tier.stars)} ${rewardText(tier.rewards)}`).join('\n')
        });
      }
      if (detail && raw.challengeRewards && raw.challengeRewards.length) {
        sections.push({ title: '挑战奖励', text: rewardText(raw.challengeRewards) });
      }
      return {
        id: `dungeon-${raw.no}${suffix}`,
        name: raw.name,
        category: raw.kind,
        rarity: `Lv.${raw.level}`,
        area: raw.areaText || raw.area || '',
        icon: cloudDetailAsset(raw.cover && raw.cover.icon || ''),
        no: raw.code || '',
        kind: raw.kind,
        tags: [...(raw.tags || []), raw.areaText || raw.area].filter(Boolean),
        summary: `${raw.kind}副本 · 消耗 ${raw.stamina}${detail && enemyCount ? ` · 敌人 ${enemyCount} 名` : ''}。`,
        desc: detail && raw.target ? `通关目标：${raw.target}` : '',
        fields,
        sections,
        verified: true
      };
    });
    const kindCount = items.reduce((acc, item) => { acc[item.kind] = (acc[item.kind] || 0) + 1; return acc; }, {});
    return {
      notice: `副本图鉴：共 ${items.length} 个条目（委托 ${kindCount['委托'] || 0} / 危机战役 ${kindCount['危机战役'] || 0} / 材料本 ${kindCount['材料本'] || 0}）。`,
      items
    };
  })(),
  // P2：家园建筑切换 CBT3 全量实装数据（46 个：等级信息/建造材料/可制作 406 条关联）。
  // 通用契约映射：category=建筑类型、icon=cloudWikiAsset（images/wiki/家园 口径，JSON 只存
  // 文件名，此处拼回站点 URL）、建造上限/解锁/耗时/材料→fields、可制品→products 嵌套
  // （{name,tag,time,itemId}，itemType 运行时按 itemId 前缀推导；详情页按 itemId 解析图标
  // 并跳对应图鉴详情；未命中的渲染首字徽章不可跳）。
  building: (() => {
    if (!buildingCbt3.items || !buildingCbt3.items.length) return collected('building') || EMPTY;
    const items = buildingCbt3.items.map((raw) => {
      const level = raw.level || {};
      const products = (raw.products || []).map((product) => ({
        name: product.name,
        tag: product.tag || '',
        time: product.time || '',
        itemId: product.itemId || '',
        itemType: product.itemId ? `${product.itemId.split('-')[0]}` : '',
        // icon 为 '<目录>:<文件名>' 压缩 key，详情页 wikiProductAsset 运行时转云端 fileID/热链
        icon: product.icon || ''
      }));
      const materials = (level.materials || []).map((mat) => `${mat.name} ×${mat.count}`).join('、');
      const fields = [];
      const pushField = (label, value) => { if (value) fields.push({ label, value: String(value) }); };
      pushField('编号', raw.no);
      pushField('类型', raw.type);
      pushField('工种', raw.labor);
      pushField('可建造数量', raw.buildLimit || '');
      pushField('解锁条件', level.unlock);
      pushField('建造时间', level.buildTime);
      pushField('建造材料', materials);
      const tags = [raw.type, raw.labor ? `工种:${raw.labor}` : '', raw.storable ? '可收纳' : '',
        raw.upgradable ? '可升级' : '', level.unlock].filter(Boolean);
      const summary = [
        raw.type,
        raw.labor || '',
        raw.buildLimit ? `可建造 ${raw.buildLimit} 座` : '',
        products.length ? `可制作 ${products.length} 种` : ''
      ].filter(Boolean).join(' · ');
      return {
        id: `building-${raw.no}`,
        name: raw.name,
        category: raw.type,
        // promilia 公测新建筑（2026-11-29）icon 为 promilia 直链：微信端落 detail-assets/家园建筑/
        icon: /^https?:\/\//.test(String(raw.icon || ''))
          ? cloudDetailAsset(raw.icon, '家园建筑')
          : cloudWikiAsset(`https://ap-cbt3.csxylic.com/icons/home/${raw.icon}`),
        no: raw.no,
        tags,
        summary: summary ? `${summary}。` : '',
        desc: raw.levelDesc || '',
        fields,
        products,
        verified: true
      };
    });
    const productTotal = items.reduce((sum, item) => sum + item.products.length, 0);
    return {
      notice: `家园建筑图鉴：共 ${items.length} 个条目，可制作关联 ${productTotal} 项。`,
      items
    };
  })(),
  // P2：成就图鉴切换 CBT3 全量实装数据（355 名，5 分类组，含档位/点数/分类图标）；
  // 采集产物为空时回退 BWIKI 144 条旧目录。
  achievement: (() => {
    if (!achievementCbt3.items || !achievementCbt3.items.length) return collected('achievement') || EMPTY;
    return {
      notice: `成就图鉴：共 ${achievementCbt3.count} 项（彼方天地/闪耀群星/巡星旅谣/历战荣光/星临之刻 5 分类）。`,
      categories: achievementCbt3.categories,
      items: achievementCbt3.items.map((item) => ({
        ...item,
        summary: item.desc,
        fields: [
          { label: '分类', value: item.category },
          { label: '档位', value: item.tier },
          { label: '点数', value: '+' + item.points }
        ]
      }))
    };
  })(),
  // 公测新阅读物兜底（promiliaP3Supplement.book，2026-11-29 P3，名称去重）
  book: (() => {
    const payload = collected('book');
    if (!payload) return promiliaP3Supplement.book.items.length ? promiliaP3Supplement.book : EMPTY;
    const seen = new Set(payload.items.map((item) => item.name));
    return { ...payload, items: payload.items.concat(promiliaP3Supplement.book.items.filter((item) => !seen.has(item.name))) };
  })(),
  region: regionCatalog,
  affix: affixCatalog,
  // 孵化查询：奇波蛋分档池/候选概率/获取途径（promilia-egg-data，MP 离线为空回退、云端下发）
  egg: promiliaEggData.items && promiliaEggData.items.length ? promiliaEggData : EMPTY
};

// P2：供 catalog-list 两级类别弹层使用（大组顺序/配色 + 子类→大组判定）
export const ITEM_KIND_META = { order: ITEM_KIND_ORDER, colors: ITEM_KIND_COLORS };
export { itemKindOf };

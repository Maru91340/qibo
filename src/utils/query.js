const includesKeyword = (item, fields, kw) =>
  fields
    .map((field) => {
      const value = item[field];
      if (Array.isArray(value)) {
        // 对象数组（技能等）：展开 name/type/desc 文本
        return value
          .map((v) => (typeof v === 'string' ? v : [v.name, v.type, v.desc].filter(Boolean).join(' ')))
          .join(' ');
      }
      return value;
    })
    .join(' ')
    .toLowerCase()
    .indexOf(kw) >= 0;

export function decorateWithElement(item, elementMap) {
  if (!item) return null;
  const element = elementMap[item.element] || {};
  return Object.assign({}, item, {
    elementName: element.name || '—',
    elementColor: element.color || '#5a6480',
    elementTint: element.tint || '#f2f4f9',
    elementLabel: element.label || '未知'
  });
}

// 同组筛选匹配任一选项，不同组之间同时生效；兼容原有单选调用。
export function filterQibos(items, options = {}) {
  const rawKeyword = String(options.keyword || '').trim();
  const kw = rawKeyword.toLowerCase();
  const exactCodeQuery = !!rawKeyword && /^[0-9a-z]+$/i.test(rawKeyword);
  const numberQuery = /^\d+$/.test(rawKeyword) ? String(Number(rawKeyword)) : '';
  const selected = (value) => (Array.isArray(value) ? value : [value]).filter((entry) => entry && entry !== '全部' && entry !== 'all');
  const matches = (selection, values) => !selection.length || selection.some((value) => values.includes(value));
  const elements = selected(options.element);
  const stages = selected(options.stage);
  const races = selected(options.race);
  const sizes = selected(options.size);
  const jobs = selected(options.job);
  // 形态布尔筛选（2026-11-24，异色/闪光/星彩）：多选取交集。独立「是否有 X」特征叠加取 AND，
  // 与其他组「取值互斥、组内任一命中」的 OR 语义不同（异色基本 ⊆ 闪光，取 OR 勾两项等于只勾闪光）
  const variants = selected(options.variants);
  return (items || []).filter((item) => {
    const fields = item.fields || [];
    const valuesOf = (label) => fields.filter((field) => field.label === label).flatMap((field) => String(field.value || '').split(/[、,，]/).map((value) => value.trim()).filter(Boolean));
    if (options.kind && options.kind !== '全部' && item.kind !== options.kind) return false;
    if (!matches(elements, item.elements && item.elements.length ? item.elements : [item.element])) return false;
    if (!matches(stages, valuesOf('阶段'))) return false;
    if (!matches(races, valuesOf('种族'))) return false;
    if (!matches(sizes, valuesOf('体型'))) return false;
    if (!matches(jobs, valuesOf('家园工种'))) return false;
    if (variants.length && !variants.every((flag) => item[flag] === true)) return false;
    if (options.rarity && options.rarity !== '全部' && item.rarity !== options.rarity) return false;
    if (options.usage && options.usage !== '全部' && (item.usage || []).indexOf(options.usage) < 0) return false;
    if (exactCodeQuery) {
      const itemNumber = String(Number(item.number));
      const itemCode = String(item.code || `${item.number || ''}${item.suffix || ''}`).toLowerCase();
      if (numberQuery ? itemNumber !== numberQuery : itemCode !== kw) return false;
    } else if (kw && !includesKeyword(item, ['name', 'desc', 'habitat', 'kind', 'rarity', 'usage', 'skills'], kw)) return false;
    return true;
  });
}

export function filterCharacters(items, options = {}) {
  const kw = String(options.keyword || '').trim().toLowerCase();
  return (items || []).filter((item) => {
    if (options.role && options.role !== '全部' && item.role !== options.role) return false;
    if (options.element && options.element !== 'all' && !(item.elements && item.elements.length ? item.elements : [item.element]).includes(options.element)) return false;
    if (options.rarity && options.rarity !== '全部' && item.rarity !== options.rarity) return false;
    if (kw && !includesKeyword(item, ['name', 'title', 'desc', 'role', 'rarity', 'teams'], kw)) return false;
    return true;
  });
}

export function findById(items, id) {
  return (items || []).filter((item) => item.id === id)[0] || null;
}

// 通用图鉴在全局搜索中的注册表：label 用于结果分组，detailPath 为详情路由。
export const SEARCHABLE_CATALOGS = [
  { type: 'spirit', label: '灵子', detailPath: '/pages/spirit/detail' },
  { type: 'item', label: '物品', detailPath: '/pages/item/detail' },
  { type: 'equipment', label: '装备', detailPath: '/pages/equipment/detail' },
  { type: 'material', label: '材料', detailPath: '/pages/material/detail' },
  { type: 'food', label: '美食', detailPath: '/pages/food/detail' },
  { type: 'fishing', label: '钓鱼', detailPath: '/pages/fishing/detail' },
  { type: 'enemy', label: '敌人', detailPath: '/pages/enemy/detail' },
  { type: 'dungeon', label: '副本', detailPath: '/pages/dungeon/detail' },
  { type: 'building', label: '建筑', detailPath: '/pages/building/detail' },
  { type: 'achievement', label: '成就', detailPath: '' },
  { type: 'region', label: '地区', detailPath: '/pages/region/detail' },
  { type: 'affix', label: '战斗词条', detailPath: '' },
  // 孵化查询（2026-11-30）：奇波蛋按名称/孵化结论可搜
  { type: 'egg', label: '奇波蛋', detailPath: '/pages/hatch/detail' }
];

function searchGeneric(items, kw) {
  return (items || []).filter((item) => includesKeyword(item, ['name', 'summary', 'desc', 'category', 'rarity', 'skills'], kw)
    || (item.tags || []).join(' ').toLowerCase().indexOf(kw) >= 0);
}

export function searchAll(source, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return { groups: [], total: 0 };
  const characters = filterCharacters(source.characters, { keyword: kw });
  const qibos = filterQibos(source.qibos, { keyword: kw });
  const sections = (source.sections || []).filter((item) => includesKeyword(item, ['title', 'desc'], kw));
  const groups = [];
  if (characters.length) {
    groups.push({
      title: '角色',
      items: characters.map((item) => ({
        id: item.id,
        name: item.name,
        desc: [item.title, item.role].filter(Boolean).join(' · ') || '角色',
        icon: 'usergroup',
        path: `/pkg-character/detail?id=${item.id}`
      }))
    });
  }
  if (qibos.length) {
    groups.push({
      title: '奇波',
      items: qibos.map((item) => ({
        id: item.id,
        name: item.name,
        desc: `${item.kind} · ${item.habitat}`,
        icon: 'smile',
        path: `/pkg-qibo/detail?id=${item.id}`
      }))
    });
  }
  // 跨图鉴去重：材料/钓鱼等派生类型与物品原始条目同 id，只保留首次出现的分组
  const seenIds = new Set();
  (source.catalogs || []).forEach((catalog) => {
    const hits = searchGeneric(catalog.items, kw)
      .filter((item) => {
        if (seenIds.has(item.id)) return false;
        seenIds.add(item.id);
        return true;
      })
      .slice(0, 20);
    if (!hits.length) return;
    // 无详情路由的类型（成就/词条）过滤后可能为空，此时不渲染空分组标题
    const items = hits
      .map((item) => ({
        id: item.id,
        name: item.name,
        desc: item.summary || item.category || '图鉴条目',
        icon: 'bookmark',
        path: catalog.detailPath ? `${catalog.detailPath}?id=${item.id}` : ''
      }))
      .filter((entry) => entry.path);
    if (!items.length) return;
    groups.push({ title: catalog.label, items });
  });
  if (sections.length) {
    groups.push({
      title: '板块',
      items: sections.map((item) => ({ id: item.key, name: item.title, desc: item.desc, icon: item.icon, path: item.path }))
    });
  }
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  return { groups, total };
}

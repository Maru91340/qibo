'use strict';

const crypto = require('crypto');
const { CATALOG_TYPES, LIMITS, SCHEMA_VERSION, SNAPSHOT_SCHEMA_VERSION } = require('./constants');

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,39}$/;
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
// 主包 /pages/ 与分包 /pages-<name>/（2026-11-04：地图探索迁入 pages-explore 分包）
const PATH_PATTERN = /^\/pages(?:-[a-z0-9-]+)?\/[^\s]+$/;

function invalid(message, field) {
  const error = new Error(message);
  error.code = 'INVALID_CONTENT';
  error.details = field ? [field] : [];
  throw error;
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function text(value, max, field, { required = true } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) invalid(`${field} is required`, field);
    return '';
  }
  if (typeof value !== 'string') invalid(`${field} must be a string`, field);
  const trimmed = value.trim();
  if (trimmed.length > max) invalid(`${field} exceeds ${max} characters`, field);
  return trimmed;
}

function color(value, field) {
  const raw = text(value, 9, field);
  if (!COLOR_PATTERN.test(raw)) invalid(`${field} must be a #rrggbb hex color`, field);
  return raw.toLowerCase();
}

function listOf(value, field) {
  if (!Array.isArray(value)) invalid(`${field} must be an array`, field);
  if (value.length > LIMITS.items) invalid(`${field} exceeds ${LIMITS.items} entries`, field);
  return value;
}

function stringList(value, field, { max = 12, itemMax = 20 } = {}) {
  const items = listOf(value, field);
  if (items.length > max) invalid(`${field} exceeds ${max} entries`, field);
  return items.map((item, index) => text(item, itemMax, `${field}[${index}]`));
}

// P2：BWIKI 装备富数据透传（详情页套装效果/主属性品质表/升星词条全靠它）。
// 白名单曾漏掉 equip 嵌套对象，云端快照入库时整块被剥掉：
// 列表读顶层 suit 正常、详情读 item.equip.suit 为空 →「暂无套装」假空态。
function normalizeEquip(raw, field) {
  if (raw === undefined || raw === null) return null;
  if (!isObject(raw)) invalid(`${field} must be an object`, field);
  const stats = listOf(raw.stats || [], `${field}.stats`).map((stat, index) => {
    const statField = `${field}.stats[${index}]`;
    if (!isObject(stat)) invalid(`${statField} must be an object`, statField);
    return {
      name: text(stat.name || '', 20, `${statField}.name`, { required: false }),
      percent: stat.percent === true,
      base0: text(stat.base0 || '', 20, `${statField}.base0`, { required: false }),
      baseMax: text(stat.baseMax || '', 20, `${statField}.baseMax`, { required: false }),
      init: text(stat.init || '', 20, `${statField}.init`, { required: false }),
      max: text(stat.max || '', 20, `${statField}.max`, { required: false })
    };
  });
  if (stats.length > 6) invalid(`${field}.stats exceeds 6 entries`, field);
  const affixes = listOf(raw.affixes || [], `${field}.affixes`).map((affix, index) => {
    const affixField = `${field}.affixes[${index}]`;
    if (!isObject(affix)) invalid(`${affixField} must be an object`, affixField);
    return {
      index: Number.isInteger(affix.index) ? affix.index : 0,
      name: text(affix.name || '', 20, `${affixField}.name`, { required: false }),
      lv: Number.isInteger(affix.lv) ? affix.lv : 0,
      desc: text(affix.desc || '', LIMITS.longText, `${affixField}.desc`, { required: false })
    };
  });
  if (affixes.length > 12) invalid(`${field}.affixes exceeds 12 entries`, field);
  return {
    slot: text(raw.slot || '', 20, `${field}.slot`, { required: false }),
    profession: text(raw.profession || '', 20, `${field}.profession`, { required: false }),
    suit: text(raw.suit || '', 24, `${field}.suit`, { required: false }),
    suitTwo: text(raw.suitTwo || '', LIMITS.text, `${field}.suitTwo`, { required: false }),
    suitFour: text(raw.suitFour || '', LIMITS.longText, `${field}.suitFour`, { required: false }),
    desc: text(raw.desc || '', LIMITS.longText, `${field}.desc`, { required: false }),
    obtain: text(raw.obtain || '', LIMITS.text, `${field}.obtain`, { required: false }),
    maxEnhance: Number.isInteger(raw.maxEnhance) ? raw.maxEnhance : 0,
    stats,
    affixes
  };
}

// P2：家园建筑「该建筑可制作」关联（CBT3 站 /home/product/，2026-11-24 采集）。
// 只存 名称/类型/耗时/物品图鉴 id（377/406 按名称命中 item/material/food 等）；
// 客户端用 itemId 解析图标并跳物品详情，未命中的（家园设施等）渲染兜底徽章。
function normalizeProducts(raw, field) {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) invalid(`${field} must be an array`, field);
  if (raw.length > LIMITS.products) invalid(`${field} exceeds ${LIMITS.products} entries`, field);
  return raw.map((product, index) => {
    const productField = `${field}[${index}]`;
    if (!isObject(product)) invalid(`${productField} must be an object`, productField);
    return {
      name: text(product.name || '', 20, `${productField}.name`),
      tag: text(product.tag || '', 8, `${productField}.tag`, { required: false }),
      time: text(product.time || '', 8, `${productField}.time`, { required: false }),
      itemId: text(product.itemId || '', LIMITS.id, `${productField}.itemId`, { required: false }),
      // 图鉴类型（item/material/food/…）：详情页按类型路由跳转（item→item、food→food 等）
      itemType: text(product.itemType || '', 12, `${productField}.itemType`, { required: false }),
      // 可制品图标：'<目录>:<文件名>'（item 可省目录）→ 客户端 wikiProductAsset 转云端 fileID/热链
      icon: text(product.icon || '', 64, `${productField}.icon`, { required: false })
    };
  });
}

function uniqueIds(items, field, label = 'id') {
  const seen = new Set();
  items.forEach((item) => {
    const value = label === 'id' ? item.id : item[label];
    if (seen.has(value)) invalid(`${field} contains duplicate ${label} "${value}"`, `${field}.${label}`);
    seen.add(value);
  });
  return seen;
}

function checkElementKeys(referenced, elementKeys, field) {
  if (!elementKeys) return;
  referenced.forEach((key) => {
    if (!elementKeys.has(key)) invalid(`${field} references unknown element "${key}"`, `${field}.element`);
  });
}

function normalizeMeta(payload) {
  const sections = listOf(payload.sections, 'sections').map((item, index) => {
    const field = `sections[${index}]`;
    if (!isObject(item)) invalid(`${field} must be an object`, field);
    return {
      key: text(item.key, LIMITS.id, `${field}.key`).toLowerCase(),
      title: text(item.title, 20, `${field}.title`),
      desc: text(item.desc, LIMITS.text, `${field}.desc`),
      icon: text(item.icon, 40, `${field}.icon`),
      path: text(item.path, 120, `${field}.path`),
      accent: color(item.accent, `${field}.accent`)
    };
  });
  if (!sections.length) invalid('meta needs at least one section', 'sections');
  sections.forEach((section) => {
    if (!PATH_PATTERN.test(section.path)) invalid(`sections path "${section.path}" must start with /pages/`, 'sections.path');
  });
  const banners = listOf(payload.banners || [], 'banners').map((item, index) => {
    const field = `banners[${index}]`;
    if (!isObject(item)) invalid(`${field} must be an object`, field);
    return {
      id: text(item.id, LIMITS.id, `${field}.id`).toLowerCase(),
      tag: text(item.tag, 12, `${field}.tag`),
      title: text(item.title, 30, `${field}.title`),
      desc: text(item.desc, LIMITS.text, `${field}.desc`),
      path: text(item.path, 120, `${field}.path`)
    };
  });
  banners.forEach((banner) => {
    if (!PATH_PATTERN.test(banner.path)) invalid(`banners path "${banner.path}" must start with /pages/`, 'banners.path');
  });
  // 首页速查展示对象：云端 seed 发布时可更换（客户端 index.vue 按 id 匹配目录条目，缺失项自动跳过）；
  // featured 整体缺省时输出空数组（内置兜底在客户端）
  const featured = isObject(payload.featured) ? payload.featured : {};
  const featuredList = (value, field) => (value === undefined || value === null ? [] : stringList(value, field, { max: 4, itemMax: LIMITS.id }).map((id) => id.toLowerCase()));
  return {
    notice: text(payload.notice, LIMITS.notice, 'notice', { required: false }),
    sections,
    banners,
    featured: {
      character: featuredList(featured.character, 'featured.character'),
      qibo: featuredList(featured.qibo, 'featured.qibo')
    }
  };
}

function normalizeElement(payload) {
  const elements = listOf(payload.elements, 'elements').map((item, index) => {
    const field = `elements[${index}]`;
    if (!isObject(item)) invalid(`${field} must be an object`, field);
    return {
      key: text(item.key, LIMITS.id, `${field}.key`).toLowerCase(),
      name: text(item.name, 4, `${field}.name`),
      label: text(item.label, 12, `${field}.label`),
      color: color(item.color, `${field}.color`),
      tint: color(item.tint, `${field}.tint`)
    };
  });
  if (elements.length < 2) invalid('element needs at least two elements', 'elements');
  const keys = uniqueIds(elements, 'elements', 'key');
  const table = isObject(payload.counters) ? payload.counters : invalid('counters must be an object', 'counters');
  const counters = {};
  keys.forEach((key) => {
    counters[key] = stringList(table[key] || [], `counters.${key}`, { max: keys.size, itemMax: LIMITS.id }).map((item) => {
      if (!keys.has(item)) invalid(`counters.${key} targets unknown element "${item}"`, `counters.${key}`);
      return item;
    });
  });
  Object.keys(table).forEach((key) => {
    if (!keys.has(key)) invalid(`counters has unknown source element "${key}"`, `counters.${key}`);
  });
  return { notice: text(payload.notice, LIMITS.notice, 'notice', { required: false }), elements, counters };
}

function normalizeFilters(filters, shape, items) {
  const result = {};
  shape.forEach((entry) => {
    const values = stringList(filters[entry.key], `filters.${entry.key}`, { max: 24, itemMax: 20 });
    if (values[0] !== '全部') invalid(`filters.${entry.key} must start with 全部`, `filters.${entry.key}`);
    if (new Set(values).size !== values.length) invalid(`filters.${entry.key} has duplicate options`, `filters.${entry.key}`);
    const used = new Set();
    items.forEach((item) => {
      const raw = item[entry.field];
      // 空值=未归类（如角色定位缺失），不参与筛选统计，前端仅在选择具体选项时自然排除
      (Array.isArray(raw) ? raw : [raw]).forEach((value) => { if (value) used.add(value); });
    });
    values.slice(1).forEach((value) => {
      if (!used.has(value)) invalid(`filters.${entry.key} offers unused option "${value}"`, `filters.${entry.key}`);
    });
    used.forEach((value) => {
      if (values.indexOf(value) < 0) invalid(`items use "${value}" but filters.${entry.key} does not offer it`, `filters.${entry.key}`);
    });
    result[entry.key] = values;
  });
  return result;
}

// 奇波变体布尔字段（2026-11-24）：异色/闪光/星彩来自 BWIKI「奇波一览」data-param5/6/7
// 与页面 SMW |异色=1（采集脚本 scripts/collect-qibo-variants.mjs）。
// filters.variants 声明可筛选的变体集合，客户端按 key 渲染「全部/有/无」切换组。
const QIBO_VARIANT_KEYS = ['altColor', 'shiny', 'starColor'];

function normalizeQiboVariants(filters, items) {
  if (filters.variants === undefined || filters.variants === null) return [];
  const list = listOf(filters.variants, 'filters.variants');
  if (list.length > QIBO_VARIANT_KEYS.length) {
    invalid(`filters.variants exceeds ${QIBO_VARIANT_KEYS.length} entries`, 'filters.variants');
  }
  const seen = new Set();
  return list.map((variant, index) => {
    const field = `filters.variants[${index}]`;
    if (!isObject(variant)) invalid(`${field} must be an object`, field);
    const key = text(variant.key, 20, `${field}.key`);
    if (!QIBO_VARIANT_KEYS.includes(key)) invalid(`${field} references unsupported variant "${key}"`, field);
    if (seen.has(key)) invalid(`${field} contains duplicate key "${key}"`, field);
    seen.add(key);
    if (!items.some((item) => item[key] === true)) {
      invalid(`${field} offers "${key}" but no item flags it`, field);
    }
    return { key, label: text(variant.label, 8, `${field}.label`) };
  });
}

function normalizeQibo(payload, context) {
  const items = listOf(payload.items, 'items').map((item, index) => {
    const field = `items[${index}]`;
    if (!isObject(item)) invalid(`${field} must be an object`, field);
    return {
      id: text(item.id, LIMITS.id, `${field}.id`).toLowerCase(),
      name: text(item.name, LIMITS.name, `${field}.name`),
      element: text(item.element, LIMITS.id, `${field}.element`).toLowerCase(),
      kind: text(item.kind, 20, `${field}.kind`),
      rarity: text(item.rarity, 20, `${field}.rarity`),
      habitat: text(item.habitat, 30, `${field}.habitat`),
      desc: text(item.desc, LIMITS.text, `${field}.desc`),
      icon: text(item.icon || '', 200, `${field}.icon`, { required: false }),
      usage: stringList(item.usage, `${field}.usage`, { max: 8, itemMax: 20 }),
      stages: stringList(item.stages, `${field}.stages`, { max: 8, itemMax: 20 }),
      forms: stringList(item.forms || [], `${field}.forms`, { max: 8, itemMax: 20 }),
      altColor: item.altColor === true,
      shiny: item.shiny === true,
      starColor: item.starColor === true,
      // 技能兼容两种形态：字符串数组（示例）或 {name,type,desc} 对象数组（BWIKI 提取）
      skills: (Array.isArray(item.skills) ? item.skills : []).slice(0, 12).map((skill, skillIndex) => {
        const skillField = `${field}.skills[${skillIndex}]`;
        if (typeof skill === 'string') return { name: text(skill, 40, `${skillField}.name`), type: '', desc: '' };
        if (!isObject(skill)) invalid(`${skillField} must be a string or object`, skillField);
        return {
          name: text(skill.name, 40, `${skillField}.name`),
          type: text(skill.type || '', 20, `${skillField}.type`, { required: false }),
          desc: text(skill.desc || '', LIMITS.text, `${skillField}.desc`, { required: false })
        };
      }),
      verified: item.verified === true
    };
  });
  if (!items.length) invalid('qibo needs at least one item', 'items');
  uniqueIds(items, 'items');
  checkElementKeys(items.map((item) => item.element), context.elementKeys, 'items');
  items.forEach((item) => {
    if (!item.stages.length) invalid(`items[${item.id}].stages must not be empty`, 'items.stages');
  });
  return {
    notice: text(payload.notice, LIMITS.notice, 'notice', { required: false }),
    filters: (() => {
      const raw = isObject(payload.filters) ? payload.filters : {};
      const normalized = normalizeFilters(raw, [
        { key: 'kinds', field: 'kind' },
        { key: 'usages', field: 'usage' },
        { key: 'rarities', field: 'rarity' }
      ], items);
      const variants = normalizeQiboVariants(raw, items);
      return variants.length ? { ...normalized, variants } : normalized;
    })(),
    items
  };
}

// 保留角色 CBT3 详情页的来源、文本、图片和技能等级数据。
function normalizeCharacterDetails(value, field) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 4) invalid(`${field} must contain at most 4 variants`, field);
  return value.map((variant, index) => {
    const itemField = `${field}[${index}]`;
    if (!isObject(variant)) invalid(`${itemField} must be an object`, itemField);
    if (variant.encoding === 'gzip-base64') {
      const data = text(variant.data, 400000, `${itemField}.data`);
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) invalid(`${itemField}.data must be base64`, itemField);
      return { sourceId: text(variant.sourceId, 40, `${itemField}.sourceId`), encoding: variant.encoding, data };
    }
    if (!isObject(variant.pages)) invalid(`${itemField} must contain pages`, itemField);
    const pages = {};
    for (const key of ['battle', 'recommend', 'profile']) {
      const page = variant.pages[key];
      if (!page) continue;
      if (!isObject(page) || !Array.isArray(page.records) || page.records.length > 5000) invalid(`${itemField}.pages.${key} is invalid`, itemField);
      const records = page.records.map((record, recordIndex) => {
        const recordField = `${itemField}.pages.${key}.records[${recordIndex}]`;
        if (!isObject(record) || !['heading', 'text', 'image', 'link', 'data-levels', 'data-ast-rates', 'data-ast-values'].includes(record.type)) invalid(`${recordField} is invalid`, recordField);
        if (record.type === 'image') return { type: record.type, url: text(record.url, 500, `${recordField}.url`), alt: text(record.alt || '', 200, `${recordField}.alt`, { required: false }) };
        if (record.type === 'link') return { type: record.type, url: text(record.url, 500, `${recordField}.url`) };
        if (record.type.startsWith('data-')) {
          if (Buffer.byteLength(JSON.stringify(record.value ?? null)) > 50000) invalid(`${recordField}.value is too large`, recordField);
          return { type: record.type, value: record.value ?? null };
        }
        return { type: record.type, value: text(record.value, 10000, `${recordField}.value`) };
      });
      pages[key] = { url: text(page.url, 500, `${itemField}.pages.${key}.url`), records };
    }
    return { sourceId: text(variant.sourceId, 40, `${itemField}.sourceId`), pages };
  });
}

function normalizeCharacter(payload, context) {
  const items = listOf(payload.items, 'items').map((item, index) => {
    const field = `items[${index}]`;
    if (!isObject(item)) invalid(`${field} must be an object`, field);
    return {
      id: text(item.id, LIMITS.id, `${field}.id`).toLowerCase(),
      name: text(item.name, LIMITS.name, `${field}.name`),
      title: text(item.title, 20, `${field}.title`, { required: false }),
      element: text(item.element, LIMITS.id, `${field}.element`).toLowerCase(),
      role: text(item.role, 20, `${field}.role`, { required: false }),
      rarity: text(item.rarity, 20, `${field}.rarity`),
      desc: text(item.desc, LIMITS.text, `${field}.desc`),
      icon: text(item.icon || '', 200, `${field}.icon`, { required: false }),
      teams: stringList(item.teams || [], `${field}.teams`, { max: 8, itemMax: 20 }),
      skills: listOf(item.skills, `${field}.skills`).map((skill, skillIndex) => {
        const skillField = `${field}.skills[${skillIndex}]`;
        if (!isObject(skill)) invalid(`${skillField} must be an object`, skillField);
        return {
          name: text(skill.name, 20, `${skillField}.name`),
          type: text(skill.type, 20, `${skillField}.type`),
          desc: text(skill.desc, LIMITS.text, `${skillField}.desc`)
        };
      }),
      ...(item.details === undefined ? {} : { details: normalizeCharacterDetails(item.details, `${field}.details`) }),
      verified: item.verified === true
    };
  });
  if (!items.length) invalid('character needs at least one item', 'items');
  uniqueIds(items, 'items');
  checkElementKeys(items.map((item) => item.element), context.elementKeys, 'items');
  return {
    notice: text(payload.notice, LIMITS.notice, 'notice', { required: false }),
    filters: normalizeFilters(isObject(payload.filters) ? payload.filters : {}, [
      { key: 'roles', field: 'role' },
      { key: 'rarities', field: 'rarity' }
    ], items),
    items
  };
}

// 通用图鉴条目：P0 的 11 类图鉴 + 战斗词条共用一套字段，
// 让采集、校验、列表/详情组件只需维护一份结构。
function normalizeEntries(payload) {
  const items = listOf(payload.items, 'items').map((item, index) => {
    const field = `items[${index}]`;
    if (!isObject(item)) invalid(`${field} must be an object`, field);
    const fields = listOf(item.fields || [], `${field}.fields`).map((row, rowIndex) => {
      const rowField = `${field}.fields[${rowIndex}]`;
      if (!isObject(row)) invalid(`${rowField} must be an object`, rowField);
      return {
        label: text(row.label, 12, `${rowField}.label`),
        value: text(row.value, 120, `${rowField}.value`)
      };
    });
    if (fields.length > LIMITS.fields) invalid(`${field}.fields exceeds ${LIMITS.fields} entries`, `${field}.fields`);
    const sections = listOf(item.sections || [], `${field}.sections`).map((row, rowIndex) => {
      const rowField = `${field}.sections[${rowIndex}]`;
      if (!isObject(row)) invalid(`${rowField} must be an object`, rowField);
      return {
        title: text(row.title, 16, `${rowField}.title`),
        text: text(row.text, LIMITS.longText, `${rowField}.text`)
      };
    });
    if (sections.length > LIMITS.sections) invalid(`${field}.sections exceeds ${LIMITS.sections} entries`, `${field}.sections`);
    return {
      id: text(item.id, LIMITS.id, `${field}.id`).toLowerCase(),
      name: text(item.name, LIMITS.name, `${field}.name`),
      category: text(item.category, 20, `${field}.category`),
      rarity: text(item.rarity, 20, `${field}.rarity`, { required: false }),
      // icon 必须透传（BWIKI 热链）：曾经只保留文本字段导致云端同步后列表图全部丢失
      icon: text(item.icon || '', 200, `${field}.icon`, { required: false }),
      tags: stringList(item.tags || [], `${field}.tags`, { max: 10, itemMax: 20 }),
      // P2：敌人图鉴筛选字段（元素 key / 机制特性 / 编号）与其余图鉴的可选扩展字段必须透传
      element: text(item.element || '', 12, `${field}.element`, { required: false }),
      // P2：装备套装名（列表筛选/卡片 tag/详情套装 Tab）
      suit: text(item.suit || '', 24, `${field}.suit`, { required: false }),
      // P2：副本地区（列表筛选维度；来自 CBT3 采集 areaText）
      area: text(item.area || '', 20, `${field}.area`, { required: false }),
      slot: text(item.slot || '', 20, `${field}.slot`, { required: false }),
      profession: text(item.profession || '', 20, `${field}.profession`, { required: false }),
      // P2：装备富数据（equip 嵌套对象）必须透传，详情页套装区/主属性/升星词条依赖它
      equip: normalizeEquip(item.equip, `${field}.equip`),
      // P2：家园建筑「该建筑可制作」列表（烹饪锅 161 条为最大值）
      products: normalizeProducts(item.products, `${field}.products`),
      mechanics: stringList(item.mechanics || [], `${field}.mechanics`, { max: 8, itemMax: 12 }),
      no: text(item.no || '', 12, `${field}.no`, { required: false }),
      // P2：用途（养成/可刷）与两级分类（kind 大组 + categories 多标签）必须透传，
      // 曾被白名单剥掉导致 MP 端用途筛选无数据
      usage: stringList(item.usage || [], `${field}.usage`, { max: 6, itemMax: 10 }),
      kind: text(item.kind || '', 10, `${field}.kind`, { required: false }),
      categories: stringList(item.categories || [], `${field}.categories`, { max: 6, itemMax: 20 }),
      summary: text(item.summary, LIMITS.text, `${field}.summary`),
      desc: text(item.desc, LIMITS.longText, `${field}.desc`, { required: false }),
      fields,
      sections,
      verified: item.verified === true
    };
  });
  if (!items.length) invalid('catalog needs at least one item', 'items');
  uniqueIds(items, 'items');
  return {
    notice: text(payload.notice, LIMITS.notice, 'notice', { required: false }),
    items
  };
}

// 孵化查询（egg，2026-11-30）：奇波蛋孵化结构独立于通用 entries schema——
// 分档池 branches（候选奇波/概率）与获取途径 sources 是嵌套对象，通用白名单会整块剥掉。
// 概率口径（promilia notice 原文随数据顶层下发）：客户端配置基础概率 = 分档池概率 × 池内
// 比例，非实测。候选奇波不存图标/图鉴 id：页面按名称 join qibo 目录解析（零新增图片）。
function normalizeEggBranches(value, field) {
  const list = listOf(value, field);
  if (list.length > 3) invalid(`${field} exceeds 3 entries`, field);
  return list.map((branch, index) => {
    const branchField = `${field}[${index}]`;
    if (!isObject(branch)) invalid(`${branchField} must be an object`, branchField);
    const candidates = listOf(branch.candidates || [], `${branchField}.candidates`);
    if (candidates.length > 40) invalid(`${branchField}.candidates exceeds 40 entries`, branchField);
    return {
      key: text(branch.key || '', 20, `${branchField}.key`),
      label: text(branch.label || '', 12, `${branchField}.label`, { required: false }),
      poolId: text(branch.poolId || '', 12, `${branchField}.poolId`, { required: false }),
      percent: Number(branch.percent) || 0,
      candidates: candidates.map((cand, candIndex) => {
        const candField = `${branchField}.candidates[${candIndex}]`;
        if (!isObject(cand)) invalid(`${candField} must be an object`, candField);
        return {
          id: text(cand.id || '', 12, `${candField}.id`, { required: false }),
          name: text(cand.name, LIMITS.name, `${candField}.name`),
          percent: Number(cand.percent) || 0,
          within: Number(cand.within) || 0
        };
      })
    };
  });
}

function normalizeEggSources(value, field) {
  const list = listOf(value, field);
  if (list.length > 12) invalid(`${field} exceeds 12 entries`, field);
  return list.map((row, index) => {
    const rowField = `${field}[${index}]`;
    if (!isObject(row)) invalid(`${rowField} must be an object`, rowField);
    return {
      kind: text(row.kind || '', 12, `${rowField}.kind`, { required: false }),
      title: text(row.title || '', 30, `${rowField}.title`, { required: false }),
      desc: text(row.desc || '', 200, `${rowField}.desc`, { required: false })
    };
  });
}

function normalizeEgg(payload, context = {}) {
  const items = listOf(payload.items, 'items').map((item, index) => {
    const field = `items[${index}]`;
    if (!isObject(item)) invalid(`${field} must be an object`, field);
    return {
      id: text(item.id, LIMITS.id, `${field}.id`).toLowerCase(),
      name: text(item.name, LIMITS.name, `${field}.name`),
      category: text(item.category, 20, `${field}.category`),
      rarity: text(item.rarity || '', 20, `${field}.rarity`, { required: false }),
      // 数字星级（2026-11-30 补）：客户端排序/星标直接用，缺省回 0（页面另有 parseInt(rarity) 兜底）
      stars: Number(item.stars) || 0,
      element: text(item.element || '', 12, `${field}.element`, { required: false }),
      elementName: text(item.elementName || '', 12, `${field}.elementName`, { required: false }),
      icon: text(item.icon || '', 200, `${field}.icon`, { required: false }),
      summary: text(item.summary || '', LIMITS.text, `${field}.summary`, { required: false }),
      outcome: text(item.outcome || '', 40, `${field}.outcome`, { required: false }),
      desc: text(item.desc || '', LIMITS.longText, `${field}.desc`, { required: false }),
      tags: stringList(item.tags || [], `${field}.tags`, { max: 8, itemMax: 20 }),
      hatchTime: text(item.hatchTime || '', 20, `${field}.hatchTime`, { required: false }),
      hatchCost: text(item.hatchCost || '', 20, `${field}.hatchCost`, { required: false }),
      branches: normalizeEggBranches(item.branches || [], `${field}.branches`),
      sources: normalizeEggSources(item.sources || [], `${field}.sources`),
      verified: item.verified === true
    };
  });
  if (!items.length) invalid('catalog needs at least one item', 'items');
  uniqueIds(items, 'items');
  checkElementKeys(items.map((item) => item.element).filter(Boolean), context.elementKeys, 'items');
  return {
    notice: text(payload.notice, LIMITS.notice, 'notice', { required: false }),
    version: text(payload.version || '', 20, 'version', { required: false }),
    items
  };
}

const ENTRY_TYPES = ['spirit', 'item', 'equipment', 'material', 'food', 'fishing', 'enemy', 'dungeon', 'building', 'achievement', 'region', 'affix', 'guide', 'book'];

const NORMALIZERS = {
  meta: (payload) => normalizeMeta(payload),
  element: (payload) => normalizeElement(payload),
  qibo: (payload, context) => normalizeQibo(payload, context),
  character: (payload, context) => normalizeCharacter(payload, context),
  egg: (payload, context) => normalizeEgg(payload, context),
  ...Object.fromEntries(ENTRY_TYPES.map((type) => [type, (payload) => normalizeEntries(payload)]))
};

function countOf(type, payload) {
  if (type === 'meta') return payload.sections.length;
  if (type === 'element') return payload.elements.length;
  return payload.items.length;
}

function hashPayload(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function normalizeContent(type, raw, context = {}) {
  if (!CATALOG_TYPES.includes(type)) invalid(`unsupported catalog type "${type}"`, 'type');
  if (!isObject(raw)) invalid(`${type} payload must be an object`, type);
  if (Buffer.byteLength(JSON.stringify(raw)) > LIMITS.payloadBytes) invalid(`${type} payload exceeds ${LIMITS.payloadBytes} bytes`, type);
  const payload = NORMALIZERS[type](raw, { elementKeys: context.elementKeys || null });
  return { type, payload, count: countOf(type, payload), sha256: hashPayload(payload) };
}

function elementKeySet(elementPayload) {
  if (!elementPayload || !Array.isArray(elementPayload.elements)) return null;
  return new Set(elementPayload.elements.map((item) => item.key));
}

function snapshotId(type, sha256) {
  return `${type}-${sha256.slice(0, 16)}`;
}

function makeSnapshot(type, normalized, meta = {}) {
  return {
    _id: snapshotId(type, normalized.sha256),
    schema: SNAPSHOT_SCHEMA_VERSION,
    type,
    status: 'published',
    sha256: normalized.sha256,
    count: normalized.count,
    payload: normalized.payload,
    source: text(meta.source, 120, 'source', { required: false }) || 'manual',
    runId: text(meta.runId, 60, 'runId', { required: false }),
    updatedAt: meta.updatedAt || new Date().toISOString()
  };
}

// 大快照分片：TCB 文档型数据库单文档上限 512KB，2026-11-29 item 649KB / character 669KB
// 超限导致 seed 发布 SEED_FAILED。按 items 数组切分为 <380KB 的 chunk 文档
// （_id = 快照 id#序号），主文档 payload.items 置空并记 chunked 标记；
// getCatalog 读取时组装，hashPayload 仍按完整 payload 计算（sha256 不变）。
const SNAPSHOT_CHUNK_BYTES = 380 * 1024;

function splitSnapshotDocs(snapshot) {
  const payload = snapshot.payload || {};
  const items = Array.isArray(payload.items) ? payload.items : null;
  if (!items || JSON.stringify(payload).length <= SNAPSHOT_CHUNK_BYTES) {
    return { docs: [snapshot], chunked: null };
  }
  const chunks = [];
  let current = [];
  let currentBytes = 2;
  for (const item of items) {
    const bytes = JSON.stringify(item).length + 1;
    if (currentBytes + bytes > SNAPSHOT_CHUNK_BYTES && current.length) {
      chunks.push(current);
      current = [];
      currentBytes = 2;
    }
    current.push(item);
    currentBytes += bytes;
  }
  if (current.length) chunks.push(current);
  const payloadWithoutItems = Object.assign({}, payload, { items: [] });
  const main = Object.assign({}, snapshot, {
    payload: payloadWithoutItems,
    chunked: { count: chunks.length, itemTotal: items.length }
  });
  const chunkDocs = chunks.map((chunkItems, index) => ({
    _id: `${snapshot._id}#${index}`,
    schema: snapshot.schema,
    type: snapshot.type,
    status: 'chunk',
    chunkIndex: index,
    chunkOf: snapshot._id,
    items: chunkItems
  }));
  return { docs: chunkDocs.concat([main]), chunked: main.chunked };
}

// 类型集可传参：历史/回滚校验旧 manifest 时按其自身 keys 重算（2026-11-30 加 egg 后，
// 新旧 CATALOG_TYPES 长度不同，按当前常量重算旧 manifest 版本必然失配 → HISTORY_CONFLICT）。
// makeManifest 的 content 写入顺序 = CATALOG_TYPES 顺序，Object.keys 逐出同一顺序，哈希一致。
function versionOf(content, types) {
  const list = types || CATALOG_TYPES;
  const joined = list.map((type) => `${type}:${content[type].sha256}`).join('|');
  return hashPayload({ joined }).slice(0, 16);
}

function makeManifest(existing, snapshots, meta = {}) {
  const content = {};
  const base = existing && existing.content ? existing.content : {};
  CATALOG_TYPES.forEach((type) => {
    if (snapshots[type]) {
      content[type] = { sha256: snapshots[type].sha256, count: snapshots[type].count, snapshotId: snapshots[type]._id };
    } else if (base[type]) {
      content[type] = base[type];
    }
  });
  const missing = CATALOG_TYPES.filter((type) => !content[type]);
  if (missing.length) invalid(`catalog is incomplete, missing ${missing.join(', ')}`, 'content');
  const publishedAt = meta.publishedAt || new Date().toISOString();
  return {
    _id: meta.manifestId,
    schema: SCHEMA_VERSION,
    version: versionOf(content),
    previousVersion: existing && existing.version ? existing.version : null,
    publishedAt,
    runId: text(meta.runId, 60, 'runId', { required: false }),
    content
  };
}

function clientManifest(manifest) {
  const types = {};
  CATALOG_TYPES.forEach((type) => {
    const pointer = manifest.content[type];
    if (pointer) types[type] = { revision: pointer.sha256, count: pointer.count };
  });
  return { revision: manifest.version, publishedAt: manifest.publishedAt, types };
}

module.exports = {
  clientManifest,
  elementKeySet,
  hashPayload,
  splitSnapshotDocs,
  invalid,
  makeManifest,
  makeSnapshot,
  normalizeContent,
  snapshotId,
  versionOf
};

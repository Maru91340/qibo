// OCR 文本 → 抽卡记录字段的纯解析层（无 UI 依赖，可在 Node 里直接跑，供线上解析与历史数据清洗共用）。
// 之所以独立成模块：线上（analysis.vue）与「日志回放/存量清洗」必须用同一套解析规则，
// 否则修完线上、旧数据仍按旧规则统计，永远对不上。
import { CATALOG } from './rate.js';
import { NAME_ALIAS } from './name-alias.js';

// 卡池名 → 卡池 id（OCR 错字：缠影/绯影同指灵子限定池；灵子常驻旧版叫灵子常驻）
export const POOL_IDS = {
  '桃笺为契': 'limited-taojian',
  '绯影入怀': 'limited-chanying',
  '缠影入怀': 'limited-chanying', // OCR 错字兼容
  '始源观测': 'beginner-shiyuan',
  '恒常观测': 'standard-character',
  '恒序观测': 'standard-spirit',
  '灵子常驻': 'standard-spirit'
};

// 展示名以游戏内为准（与 pools.js 卡池名单一致）：灵子限定=绯影入怀，灵子常驻=恒序观测
export const POOL_NAMES = {
  'limited-taojian': '桃笺为契',
  'limited-chanying': '绯影入怀',
  'beginner-shiyuan': '始源观测',
  'standard-character': '恒常观测',
  'standard-spirit': '恒序观测'
};

export function matchPoolId(name) {
  if (POOL_IDS[name]) return POOL_IDS[name];
  if (/为契|笺|桃/.test(name)) return 'limited-taojian';
  if (/入怀|缠影|绯影/.test(name)) return 'limited-chanying';
  if (/始源|新手/.test(name)) return 'beginner-shiyuan';
  if (/恒常|常驻/.test(name)) return 'standard-character';
  if (/观测|常社|常目|恒序/.test(name)) return 'standard-spirit';
  return 'pool-' + name;
}

// 卡池名候选：能落到已知池 id 才算（避免把「角色」「灵子」这类列头当卡池名）
export function isPoolName(text) {
  const s = String(text || '').trim();
  return Boolean(s) && !matchPoolId(s).startsWith('pool-');
}

// 抽卡行的卡池列：候选片段按「名称→时间」之间的常规位置排序，逐个找已知池名；
// 列序错乱（时间插到卡池名前后、或时间在名称前）时由后面的候选兜住。
export function pickPoolHint(candidates) {
  const list = (Array.isArray(candidates) ? candidates : [candidates]).map((c) => String(c || ''));
  for (const c of list) {
    const tokens = c.replace(/^[\s,，、|:：]+/, '').trim().split(/\s+/).filter(Boolean);
    const hit = tokens.find(isPoolName);
    if (hit) return hit;
  }
  const first = list[0].replace(/^[\s,，、|:：]+/, '').trim().split(/\s+/).filter(Boolean);
  return first[0] || '';
}

// 稀有度纠偏：OCR 常把小字号的「(N星)」识错（三星灵子被读成五星，好运值随之虚高）。
// CATALOG（rate.js，源自 pools.js 官方名单）是权威：名字命中一律以库内稀有度为准，未命中才退回 OCR 数字。
export const CATALOG_RARITY = {};
CATALOG.forEach((item) => { CATALOG_RARITY[item.name] = item.rarity; });

// OCR 名字纠偏（丢字/误字）：未命中名单时，在同稀有度的官方名单里做保守相似度匹配——
// 最长公共子序列占比 ≥0.5 且显著优于第二名才纠，避免把无法确认的误读硬猜。
export function lcsRatio(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (!x || !y) return 0;
  let prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i += 1) {
    const cur = [0];
    for (let j = 1; j <= y.length; j += 1) {
      cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[y.length] / Math.max(x.length, y.length);
}

export function canonName(name, rarity) {
  const real = NAME_ALIAS[name] || name;
  if (CATALOG_RARITY[real] !== undefined) return real;
  const candidates = Object.keys(CATALOG_RARITY).filter((n) => CATALOG_RARITY[n] === Number(rarity));
  let best = '';
  let bestScore = 0;
  let second = 0;
  candidates.forEach((n) => {
    const score = lcsRatio(real, n);
    if (score > bestScore) {
      second = bestScore;
      best = n;
      bestScore = score;
    } else if (score > second) {
      second = score;
    }
  });
  return bestScore >= 0.5 && bestScore - second >= 0.1 ? best : real;
}

export function canonRarity(name, ocrRarity) {
  const real = NAME_ALIAS[name] || name;
  return CATALOG_RARITY[real] || Number(ocrRarity) || 0;
}

// 时间统一到时分秒：OCR 常见 '2026-11-26 20:29' → '2026-11-26 20:29:00'。
// 也兼容粘连写法 '2026-11-2614:46'（线上 71 处，旧版正则整行漏掉）与单数字小时。
export function normalizeTime(raw) {
  const t = String(raw || '').replace(/[Tt](?=\d{1,2}:)/, ' ').replace(/\s+/g, ' ').trim();
  const glued = /^(\d{4}-\d{2}-\d{2})(\d{1,2}:\d{2})$/.exec(t);
  const s = glued ? glued[1] + ' ' + glued[2] : t;
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return s;
  return m[1] + ' ' + String(m[2]).padStart(2, '0') + ':' + m[3] + ':00';
}

// 从 OCR 文字提取 UID：兼容 'UID 123456' / 'UID:123456' / 'UID：123456'
export function extractUid(lines) {
  const text = (lines || []).join(' ');
  const m = /UID\s*[:：]?\s*(\d{6,})/i.exec(text);
  return m ? m[1] : '';
}

// 页脚页码：'3/4 UID ...' → { footPage: 3, pageTotal: 4 }（页 1 最新，页 2 更早）
export function extractFoot(lines) {
  const text = (lines || []).join(' ');
  let m = /(\d{1,2})\s*\/\s*(\d{1,2})\s*UID/i.exec(text);
  if (!m) m = /(\d{1,2})\s*\/\s*(\d{1,2})/.exec(text);
  if (!m) return { footPage: 0, pageTotal: 0 };
  return { footPage: Number(m[1]), pageTotal: Number(m[2]) };
}

// 行解析锚点：名称(N星)。括号容忍全角（OCR 常把 () 识成 （））
const OCR_NAME_RE = /([\u4e00-\u9fa5A-Za-z0-9]{1,10})\s*[（(]\s*(\d)\s*星\s*[）)]/g;
// 日期与时间之间允许 0 个分隔符（OCR 常把两列粘成一个 token）
const OCR_DATE_RE = /(\d{4}-\d{2}-\d{2})\s*(\d{1,2}:\d{2})/;

// 行号（row）基准：用云函数回传的行中心纵坐标估算页内绝对行位——OCR 漏行时留空档而不整体前移，
// 同一张图重复识别才会落到同一个去重键上。旧版按「本次命中第几条」编号，漏一行后面全漂移。
export function rowBasesOf(lineCy, lineCount) {
  const cy = (lineCy || []).map(Number);
  if (!cy.length || cy.length !== lineCount) return null;
  if (cy.some((v) => !Number.isFinite(v) || v <= 0)) return null;
  const gaps = [];
  for (let i = 1; i < cy.length; i += 1) {
    const d = cy[i] - cy[i - 1];
    if (d > 4) gaps.push(d);
  }
  if (!gaps.length) return null;
  gaps.sort((a, b) => a - b);
  const pitch = gaps[Math.floor(gaps.length / 2)]; // 中位数：页头/分组造成的偶发大间隔不参与估算
  if (!pitch) return null;
  return cy.map((v) => Math.max(1, Math.round((v - cy[0]) / pitch) + 1));
}

// 单张截图 → 抽卡行。返回 { hits, poolId, poolName, footPage, pageTotal, uid, unmatched, duplicateLines }
// hits 每项：{ name, rarity, poolHint, time, row }
export function parseShot(lines, lineCy) {
  const unmatched = [];
  const duplicateLines = [];
  const list = (lines || []).map((s) => String(s || '').replace(/\s+/g, ' ').trim());
  const cys = (lineCy || []).map(Number);
  const hasCy = cys.length === list.length && cys.every((v) => Number.isFinite(v) && v > 0);
  const searched = new Map(); // 已出现的整行 → 首次出现的行号

  // 第一步：逐行解析成「行 → 若干条命中」
  const parsedLines = [];
  list.forEach((line, lineIdx) => {
    if (!line) return;
    // 整行文字重复不一定是重复识别：十连里同一张三星出三张，本来就是三条一模一样的行。
    // 真正的重复识别靠云函数按「同文本 + 纵向几乎重合」去重（ocr-lines.js）——只有拿到行坐标时，
    // 前端才能用同样的判据再兜一层；没有坐标时宁可重复也不能误删真抽卡。
    if (hasCy && searched.has(line)) {
      const prev = searched.get(line);
      const pitch = estimatePitch(cys);
      if (Math.abs(cys[lineIdx] - cys[prev]) <= Math.max(6, pitch * 0.4)) {
        duplicateLines.push({ lineIdx, line, dupOf: prev });
        return;
      }
    }
    if (!searched.has(line)) searched.set(line, lineIdx);

    const anchors = [];
    OCR_NAME_RE.lastIndex = 0;
    let m;
    while ((m = OCR_NAME_RE.exec(line)) !== null) {
      anchors.push({ name: m[1].trim(), ocrRarity: Number(m[2]), start: m.index, end: OCR_NAME_RE.lastIndex });
      if (m[0].length === 0) OCR_NAME_RE.lastIndex += 1;
    }
    if (!anchors.length) return;

    const lineHits = [];
    let missed = false;
    // 整页被聚成一行时列序会乱：时间可能落在名称之后（正常）、名称之前（时间列先读到）、甚至夹在卡池名前面。
    // 先按「锚点之后到下一个锚点」找时间；找不到再往锚点之前回看一小段（≤24 字）里的未占用时间。
    const dates = [];
    const dateRe = new RegExp(OCR_DATE_RE.source, 'g');
    let dm;
    while ((dm = dateRe.exec(line)) !== null) {
      dates.push({ start: dm.index, end: dateRe.lastIndex, date: dm[1], hm: dm[2], used: false });
      if (dm[0].length === 0) dateRe.lastIndex += 1;
    }
    const takeForward = (from, to) => {
      const d = dates.find((x) => !x.used && x.start >= from && x.start < to);
      if (d) d.used = true;
      return d || null;
    };
    const takeBackward = (before) => {
      let pick = null;
      dates.forEach((x) => {
        if (!x.used && x.end <= before && before - x.end <= 24) pick = x;
      });
      if (pick) pick.used = true;
      return pick;
    };

    anchors.forEach((a, i) => {
      const segEnd = i + 1 < anchors.length ? anchors[i + 1].start : line.length;
      const fwd = takeForward(a.end, segEnd);
      let time = '';
      let hints = [];
      if (fwd) {
        // 常规：名称 → 卡池名 → 时间；若时间跑到卡池名前面，时间之后的段落也要当候选
        hints = [line.slice(a.end, fwd.start), line.slice(fwd.end, segEnd)];
        time = fwd.date + ' ' + fwd.hm;
      } else {
        const back = takeBackward(a.start);
        if (!back) {
          missed = true;
          return;
        }
        hints = [line.slice(back.end, a.start), line.slice(a.end, segEnd)];
        time = back.date + ' ' + back.hm;
      }
      lineHits.push({
        name: canonName(a.name, a.ocrRarity),
        ocrName: a.name,
        ocrRarity: a.ocrRarity,
        rarity: canonRarity(a.name, a.ocrRarity),
        time: normalizeTime(time),
        poolHint: pickPoolHint(hints)
      });
    });
    if (missed) unmatched.push({ lineIdx, line });
    if (lineHits.length) parsedLines.push({ lineIdx, hits: lineHits });
  });

  // 第二步：行号。以「第一条有记录的行」为第 1 行，按行距估算绝对行位——
  // OCR 漏行时留空档而不是整体前移，同一张图重复识别才会落到同一个去重键上。
  const bases = hasCy && parsedLines.length
    ? rowBasesOf(parsedLines.map((p) => cys[p.lineIdx]), parsedLines.length)
    : null;

  const hits = [];
  parsedLines.forEach((p, idx) => {
    const base = bases ? bases[idx] : idx + 1;
    p.hits.forEach((h, k) => {
      hits.push({
        name: h.name,
        rarity: h.rarity,
        ocrRarity: h.ocrRarity,
        poolHint: h.poolHint,
        time: h.time,
        // 一行多条记录（整屏被聚成一行）时用 base*10+k 错开，避免同 base 互相吞
        row: p.hits.length > 1 ? base * 10 + k + 1 : base
      });
    });
  });

  const tally = {};
  hits.forEach((h) => {
    const id = matchPoolId(h.poolHint);
    tally[id] = (tally[id] || 0) + 1;
  });
  const poolId = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0] || 'pool-unknown';
  const foot = extractFoot(list);
  return {
    hits,
    poolId,
    poolName: POOL_NAMES[poolId] || (poolId ? poolId.replace(/^pool-/, '') : '未识别卡池'),
    footPage: foot.footPage,
    pageTotal: foot.pageTotal,
    uid: extractUid(list),
    unmatched,
    duplicateLines
  };
}

// 行距中位数（估算用，样本不足返回 0）
function estimatePitch(cys) {
  const gaps = [];
  for (let i = 1; i < cys.length; i += 1) {
    const d = cys[i] - cys[i - 1];
    if (d > 4) gaps.push(d);
  }
  if (!gaps.length) return 0;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)] || 0;
}

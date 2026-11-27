// 抽卡分享图（750×1000）绘制逻辑回归：node 直跑，不需要小程序环境。
// 用途：在没有开发者工具的本机，把「分享图能不能画出来」从"完全未验证"提到"绘制逻辑 + 坐标 + 文案已验证"。
//   - 用 mock CanvasContext 记录每一次绘制调用，检查不抛异常、坐标不越界、区块不重叠、关键文案都在。
//   - 真实 canvas 出图（像素、字体、云图下载耗时）仍需微信开发者工具，mock 不等于出图。
// 用法：node scripts/test-gacha-report.mjs
import { register } from 'node:module';

// report.js 依赖链里有 `@/data/*` 别名，node 不认，先挂一层解析钩子
register('./qa/gacha-alias-hooks.mjs', import.meta.url);

let passCount = 0;
let failCount = 0;

function check(name, condition, detail) {
  if (condition) {
    passCount += 1;
    console.log('  PASS  ' + name);
  } else {
    failCount += 1;
    console.log('  FAIL  ' + name + (detail ? '  →  ' + detail : ''));
  }
}

/** 记录式 mock：小程序 CanvasContext 的常用方法各记一条 op。 */
function createCtx() {
  const ops = [];
  const gradient = () => ({ addColorStop: (stop, color) => ops.push(['stop', stop, color]) });
  const noop = (name) => (...args) => ops.push([name, ...args]);
  return {
    ops,
    createLinearGradient: (...args) => {
      ops.push(['linearGradient', ...args]);
      return gradient();
    },
    createRadialGradient: (...args) => {
      ops.push(['radialGradient', ...args]);
      return gradient();
    },
    setFillStyle: (value) => ops.push(['fillStyle', value]),
    setStrokeStyle: (value) => ops.push(['strokeStyle', value]),
    setLineWidth: (value) => ops.push(['lineWidth', value]),
    setLineDash: (value) => ops.push(['lineDash', value]),
    setFontSize: (value) => ops.push(['fontSize', value]),
    fillRect: noop('fillRect'),
    fillText: (text, x, y) => ops.push(['text', String(text), x, y]),
    measureText: (text) => ({ width: String(text).replace(/[\u4e00-\u9fa5]/g, '  ').length * 10 }),
    drawImage: (path, x, y, width, height) => ops.push(['image', path, x, y, width, height]),
    beginPath: noop('beginPath'),
    closePath: noop('closePath'),
    moveTo: noop('moveTo'),
    lineTo: noop('lineTo'),
    arcTo: noop('arcTo'),
    fill: noop('fill'),
    stroke: noop('stroke'),
    clip: noop('clip'),
    save: noop('save'),
    restore: noop('restore'),
    draw: noop('draw'),
    textAlign: ''
  };
}

const texts = (ctx) => ctx.ops.filter((op) => op[0] === 'text').map((op) => op[1]);
const textAt = (ctx, needle) => ctx.ops.find((op) => op[0] === 'text' && String(op[1]).includes(needle));
const images = (ctx) => ctx.ops.filter((op) => op[0] === 'image');

globalThis.uni = { getStorageSync: () => '', setStorageSync: () => {}, removeStorageSync: () => {} };

const { hexAlpha, paintReport, REPORT_W, REPORT_H, roundRect } = await import('../src/pkg-gacha/lib/report.js');
const { buildReport } = await import('../src/pkg-gacha/lib/report-data.js');
const { POOLS } = await import('../src/pkg-gacha/lib/pools.js');

const pool = POOLS.find((item) => item.id === POOLS[0].id);

/** 造一条记录（字段与 rate.js rollOne 写入口径一致）。 */
function record(index, over) {
  return {
    poolId: pool.id,
    poolName: pool.name,
    rarity: 5,
    name: '涂山小玉',
    kind: '角色',
    fiveGap: 62,
    luck: '',
    isUp: false,
    at: Date.now() - index * 1000,
    ...over
  };
}

console.log('\n分享图绘制 · 坐标与文案');

// ---- 1. 有记录：4 张五星（含 UP、含缺图、含 4 字名） ----
const store = {
  history: [
    record(4, { name: '涂山小玉', isUp: true, luck: 'legend', fiveGap: 12 }),
    record(3, { name: '姬瑟贝露', luck: 'lucky', fiveGap: 34, kind: '角色' }),
    record(2, { name: '一点都不痛', isUp: false, fiveGap: 58 }),
    record(1, { name: '折纸寄情', fiveGap: 77 })
  ],
  pity: {},
  poolId: pool.id
};
store.history.forEach((item) => {
  item.rarity = 5;
});
const full = buildReport(store, pool.id);
const ctxFull = createCtx();
let thrown = null;
try {
  paintReport(ctxFull, full.scope, full.stat, [{ path: 'a.webp', width: 300, height: 400 }, null, null, null]);
} catch (error) {
  thrown = error;
}
check('四张五星 + 缺图：绘制不抛异常', !thrown, thrown && thrown.message);
check('背景铺满 750×1000', ctxFull.ops.some((op) => op[0] === 'fillRect' && op[3] === REPORT_W && op[4] === REPORT_H));

const fullTexts = texts(ctxFull);
check('标题取池名', fullTexts.includes(pool.name), fullTexts.join('|'));
check('英文题头在', fullTexts.includes('OBSERVATION REPORT'));
check('副标题为「类型 · 日期戳」', fullTexts.some((text) => text.startsWith(pool.type + ' · ')), fullTexts.join('|'));
check('三列数字：累计/五星/平均', ['累计观测', '五星相遇', '平均出货抽数'].every((key) => fullTexts.includes(key)));
check('五星卡片名字全部上屏', ['涂山小玉', '姬瑟贝露', '一点都不痛', '折纸寄情'].every((name) => fullTexts.includes(name)));
check('角标为同池间隔', fullTexts.includes('12 抽') && fullTexts.includes('77 抽'));
check('好运标签与 UP 角标绘制', fullTexts.includes('天选') && fullTexts.includes('欧皇') && fullTexts.includes('UP'), fullTexts.join('|'));
check('页脚品牌与免责', fullTexts.includes('奇波小助手') && fullTexts.includes('本地记录 · 不代表游戏真实概率'));
check('小程序码占位（待确认 #3）', fullTexts.includes('小程序') && fullTexts.includes('码位'));

const textOps = ctxFull.ops.filter((op) => op[0] === 'text');
check(
  '所有文字坐标在画布内',
  textOps.every((op) => op[2] >= 0 && op[2] <= REPORT_W && op[3] >= 0 && op[3] <= REPORT_H),
  textOps
    .filter((op) => !(op[2] >= 0 && op[2] <= REPORT_W && op[3] >= 0 && op[3] <= REPORT_H))
    .map((op) => op[1] + '@' + op[2] + ',' + op[3])
    .join('|')
);

const imageOps = images(ctxFull);
check('有图的卡画图、缺图不画图', imageOps.length === 1, 'drawImage=' + imageOps.length);
check(
  '卡面图不越出卡片外框',
  imageOps.every((op) => op[2] >= 0 && op[2] + op[4] <= REPORT_W && op[3] >= 0 && op[3] + op[5] <= REPORT_H),
  JSON.stringify(imageOps[0])
);

// 纵向区块次序：题头 < 标题 < 副标题 < 数字列标签 < 五星区块标题 < 卡片名 < 页脚品牌
// 同一文案可能出现两次（「五星相遇」既是数字列标签又是区块标题），因此按首次/末次分别取。
const yFirst = (needle) => {
  const op = ctxFull.ops.find((item) => item[0] === 'text' && item[1] === needle);
  return op ? op[3] : -1;
};
const yLast = (needle) => {
  const hits = ctxFull.ops.filter((item) => item[0] === 'text' && item[1] === needle);
  return hits.length ? hits[hits.length - 1][3] : -1;
};
const yMatch = (fn) => {
  const op = ctxFull.ops.find((item) => item[0] === 'text' && fn(String(item[1])));
  return op ? op[3] : -1;
};
const order = [
  ['题头', yMatch((text) => text === 'OBSERVATION REPORT')],
  ['池名标题', yFirst(pool.name)],
  ['副标题', yMatch((text) => text.startsWith(pool.type))],
  ['数字列标签', yFirst('累计观测')],
  ['五星区块标题', yLast('五星相遇')],
  ['卡片名', yFirst('涂山小玉')],
  ['页脚（码位与品牌同基线）', yFirst('奇波小助手')]
];
const asc = order.slice(0, -1).every(([, y], index) => y >= 0 && (index === 0 || y > order[index - 1][1]));
check('纵向区块单调不重叠', asc, order.map(([name, y]) => name + '=' + y).join(' '));
check('页脚两栏同基线', order[order.length - 1][1] === yFirst('小程序'), order[order.length - 1][1] + '/' + yFirst('小程序'));
check('五星区块标题在数字列之后', yLast('五星相遇') > yFirst('累计观测'), 'fig=' + yFirst('累计观测') + ' sec=' + yLast('五星相遇'));
check('卡片名与页脚题记之间留白', yFirst('涂山小玉') + 30 <= 748, 'nameY=' + yFirst('涂山小玉'));

// ---- 2. 空记录（无五星）→ 空态文案，不画图 ----
const emptyStore = { history: [record(1, { rarity: 3, name: '森壤之灵', fiveGap: 0 })], pity: {}, poolId: pool.id };
const empty = buildReport(emptyStore, pool.id);
const ctxEmpty = createCtx();
let emptyThrown = null;
try {
  paintReport(ctxEmpty, empty.scope, empty.stat, []);
} catch (error) {
  emptyThrown = error;
}
check('空记录：绘制不抛异常', !emptyThrown, emptyThrown && emptyThrown.message);
check('空记录走空态文案', texts(ctxEmpty).some((text) => text.includes('还没有五星记录')));
check('空记录不画卡面图', images(ctxEmpty).length === 0);
check('空记录仍画页脚品牌', texts(ctxEmpty).includes('奇波小助手'));

// ---- 3. 全部口径（不限池）+ 大数字 ----
const allStore = { history: Array.from({ length: 1234 }, (_, index) => record(index, { fiveGap: 20 + (index % 60) })), pity: {} };
const all = buildReport(allStore, '');
const ctxAll = createCtx();
let allThrown = null;
try {
  paintReport(ctxAll, all.scope, all.stat, []);
} catch (error) {
  allThrown = error;
}
check('全部口径：绘制不抛异常', !allThrown, allThrown && allThrown.message);
check('全部口径标题为「全部观测」', texts(ctxAll).includes('全部观测'));
check('四位数走千分位', texts(ctxAll).includes('1,234'), texts(ctxAll).join('|'));
check('五星最多取最近 4 张', all.stat.latest.length === 4);

// ---- 4. 纯函数 ----
check('hexAlpha 六位', hexAlpha('#a47727', 0.3) === 'rgba(164,119,39,0.3)', hexAlpha('#a47727', 0.3));
check('hexAlpha 三位展开', hexAlpha('#a77', 1) === 'rgba(170,119,119,1)', hexAlpha('#a77', 1));
check('hexAlpha 空值不崩', hexAlpha('', 0.5) === 'rgba(0,0,0,0.5)', hexAlpha('', 0.5));

const ctxRect = createCtx();
roundRect(ctxRect, 10, 10, 100, 40, 999);
check('roundRect 半径夹到半高', ctxRect.ops.filter((op) => op[0] === 'arcTo').every((op) => op[5] === 20), JSON.stringify(ctxRect.ops.find((op) => op[0] === 'arcTo')));

console.log('\n' + passCount + ' passed, ' + failCount + ' failed');
if (failCount) process.exit(1);

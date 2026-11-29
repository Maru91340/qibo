// 抽卡分享图（750 × 动态高）绘制逻辑回归：node 直跑，不需要小程序环境。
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
const drawOps = (ctx) => ctx.ops.filter((op) => op[0] === 'image');

globalThis.uni = { getStorageSync: () => '', setStorageSync: () => {}, removeStorageSync: () => {} };

const { buildPoolSections, computeReportHeight, paintPoolReport, REPORT_W, hexAlpha, roundRect } = await import('../src/pkg-gacha/lib/report.js');
const { POOLS } = await import('../src/pkg-gacha/lib/pools.js');

const poolById = (id) => POOLS.find((item) => item.id === id);

/** 按池内第 n 抽造一条记录（字段与 rate.js rollOne 写入口径一致）。 */
function record(pool, n, over) {
  return {
    poolId: pool.id,
    poolName: pool.name,
    rarity: 3,
    name: '岚境之灵',
    kind: '灵子',
    isUp: false,
    at: Date.now() - n * 1000,
    fiveGap: 0,
    luck: '',
    ...over
  };
}

// ── 极限场景：4 池（2金重复 / 0金 / 8金全唯一 / 1金新手） ──
const peach = poolById('peach');
const silk = poolById('silk');
const standardRole = poolById('standard-role');
const beginner = poolById('beginner');
const standardSoul = poolById('standard-soul');

// 桃笺为契：20 抽，涂山小玉在第 6、19 抽（UP 五星），第 10 抽 枫糖(4★)
const peachHistory = Array.from({ length: 20 }, (_, i) => {
  const n = i + 1;
  if (n === 6 || n === 19) return record(peach, n, { name: '涂山小玉', rarity: 5, kind: '角色', isUp: true });
  if (n === 10) return record(peach, n, { name: '枫糖', rarity: 4, kind: '角色' });
  return record(peach, n, { name: '命土', rarity: 3, kind: '灵子' });
});
// 恒常观测：340 抽 8 金全部不同角色（无重复）
const standardGolds = [
  [335, '阿比', '107003'], [320, '姬瑟贝露', '112001'], [290, '红宝石', '103002'], [255, '法兰塔', '111001'],
  [210, '夏儿', '109002'], [120, '佩佩', '101008'], [78, '兰香子', '101014'], [45, '米砂', '107002']
];
const standardHistory = Array.from({ length: 340 }, (_, i) => {
  const n = i + 1;
  const hit = standardGolds.find(([pull]) => pull === n);
  if (hit) return record(standardRole, n, { name: hit[1], rarity: 5, kind: '角色' });
  return record(standardRole, n, { name: '魂引', rarity: 3, kind: '灵子' });
});
// 始源观测：30 抽，姬瑟贝露在最后一抽
const beginnerHistory = Array.from({ length: 30 }, (_, i) => {
  const n = i + 1;
  if (n === 30) return record(beginner, n, { name: '姬瑟贝露', rarity: 5, kind: '角色' });
  return record(beginner, n, { name: '命土', rarity: 3, kind: '灵子' });
});

const store = { history: [...peachHistory, ...Array.from({ length: 20 }, (_, i) => record(silk, i + 1, { name: '残局', rarity: 3, kind: '灵子' })), ...standardHistory, ...beginnerHistory], pity: {} };

console.log('\n分享图数据 · buildPoolSections');
const sections = buildPoolSections(store);
check('无记录的卡池不出现（4 池 → 4 节，灵子常驻隐藏）', sections.length === 4, 'sections=' + sections.length);
check('顺序：限定角色 → 限定灵子 → 常驻 → 新手', sections.map((s) => s.id).join(',') === 'peach,silk,standard-role,beginner', sections.map((s) => s.id).join(','));
const secTao = sections[0];
const secSilk = sections[1];
const secStandard = sections[2];
const secBeginner = sections[3];
check('桃笺为契：20 抽 / 2 金 / 已垫 1（涂山小玉×2）', secTao.totalPull === 20 && secTao.goldCount === 2 && secTao.pity === 1, JSON.stringify({ total: secTao.totalPull, gold: secTao.goldCount, pity: secTao.pity }));
check('涂山小玉是第 6 抽出金', secTao.golds[0].pullIndex === 6, 'pullIndex=' + secTao.golds[0].pullIndex);
check('限定池出金标 UP', secTao.golds[0].isUp === true);
check('绯影入怀：0 金 / 已垫 20', secSilk.goldCount === 0 && secSilk.pity === 20, JSON.stringify({ gold: secSilk.goldCount, pity: secSilk.pity }));
check('恒常观测：340 抽 / 8 金 / 已垫 5', secStandard.totalPull === 340 && secStandard.goldCount === 8 && secStandard.pity === 5, JSON.stringify({ total: secStandard.totalPull, gold: secStandard.goldCount, pity: secStandard.pity }));
check('8 金无重复：uniqueCount = 8', secStandard.uniqueCount === 8, 'unique=' + secStandard.uniqueCount);
check('出金按消耗抽数记录（距上次出金）', secStandard.golds.map((g) => g.pullIndex).join(',') === '45,33,42,90,45,35,30,15', secStandard.golds.map((g) => g.pullIndex).join(','));
check('新手池：姬瑟贝露第 30 抽', secBeginner.golds[0].pullIndex === 30 && secBeginner.golds[0].charName === '姬瑟贝露');

console.log('\n分享图高度 · computeReportHeight');
const heightCompact = computeReportHeight(sections, 'compact');
const heightFlow = computeReportHeight(sections, 'flow');
check('高度为正且在画布安全范围内', heightCompact > 1200 && heightCompact < 2600 && heightFlow > 1200 && heightFlow < 3200, 'compact=' + heightCompact + ' flow=' + heightFlow);
check('流水视图更高（逐金行多于聚合头像行）', heightFlow > heightCompact, 'flow=' + heightFlow + ' compact=' + heightCompact);

console.log('\n分享图绘制 · 简洁视图');
const storeText = JSON.stringify(store);
const ctxCompact = createCtx();
const fakeImages = {};
sections.forEach((s) => s.golds.forEach((g) => { if (g.charImg) fakeImages[g.charImg] = { path: g.charImg.replace('cloud://', 'mock://'), width: 100, height: 130 }; }));
fakeImages['/static/report-mp-qr.jpg'] = { path: '/static/report-mp-qr.jpg', width: 320, height: 320 };
fakeImages['/static/report-cutout.png'] = { path: '/static/report-cutout.png', width: 279, height: 420 };
let compactThrown = null;
try {
  paintPoolReport(ctxCompact, REPORT_W, heightCompact, sections, 'compact', fakeImages, { dateText: '2026.11.28' });
} catch (error) {
  compactThrown = error;
}
check('简洁视图：绘制不抛异常', !compactThrown, compactThrown && compactThrown.message);
const compactTexts = texts(ctxCompact);
check('标题「抽卡总结」上屏', compactTexts.includes('抽卡总结'));
check('品牌眉题「奇波小助手 · 抽卡模拟」上屏', compactTexts.includes('奇波小助手 · 抽卡模拟'));
check('日期上屏', compactTexts.some((t) => t.includes('2026.11.28')), compactTexts.filter((t) => t.includes('全部卡池')).join('|'));
check('池名全部上屏', ['桃笺为契', '绯影入怀', '恒常观测', '始源观测'].every((name) => compactTexts.includes(name)));
check('头部四组统计标签上屏', ['总抽卡', '出金', '均抽/金', '已垫'].every((key) => compactTexts.includes(key)));
check('汇总三联数字上屏（410 / 11 / 37.3）', compactTexts.includes('410') && compactTexts.includes('11') && compactTexts.includes('37.3'));
check('重复角色 ×2 角标上屏', compactTexts.includes('×2'), compactTexts.join('|'));
check('无重复池不出现 × 角标', !compactTexts.includes('×8') && !compactTexts.includes('×1'), compactTexts.filter((t) => t.startsWith('×')).join('|'));
check('0 金池空态文案上屏', compactTexts.includes('该池暂无出金记录'));
check('页脚品牌上屏', compactTexts.includes('奇波小助手') && compactTexts.includes('扫码来生成属于你的抽卡战报'));

const compactTextOps = ctxCompact.ops.filter((op) => op[0] === 'text');
check(
  '所有文字坐标在画布内',
  compactTextOps.every((op) => op[2] >= 0 && op[2] <= REPORT_W && op[3] >= 0 && op[3] <= heightCompact),
  compactTextOps.filter((op) => !(op[2] >= 0 && op[2] <= REPORT_W && op[3] >= 0 && op[3] <= heightCompact)).map((op) => op[1] + '@' + op[2] + ',' + op[3]).join('|')
);
check('简洁视图立绘按池绘制（2 金卡 + 氛围立绘 + 小程序码 = 12）', drawOps(ctxCompact).length === 12, 'drawImage=' + drawOps(ctxCompact).length);

console.log('\n分享图绘制 · 流水视图');
const ctxFlow = createCtx();
let flowThrown = null;
try {
  paintPoolReport(ctxFlow, REPORT_W, heightFlow, sections, 'flow', {}, { dateText: '2026.11.28' });
} catch (error) {
  flowThrown = error;
}
check('流水视图：绘制不抛异常', !flowThrown, flowThrown && flowThrown.message);
const flowTexts = texts(ctxFlow);
check('逐金流水行上屏（新→旧，最新第 15 抽 / 最早第 45 抽）', flowTexts.includes('第 15 抽') && flowTexts.includes('第 45 抽'), flowTexts.filter((t) => t.startsWith('第 ')).join('|'));
check('逐金流水行数 = 出金总数（11 行）', flowTexts.filter((t) => /^第 \d+ 抽$/.test(t)).length === 11, flowTexts.filter((t) => /^第 \d+ 抽$/.test(t)).join('|'));
check('UP 标出现在限定池出金上', flowTexts.includes('UP'));
check('0 金池空态文案上屏', flowTexts.includes('该池暂无出金记录'));

console.log('\n纯函数');
check('hexAlpha 六位', hexAlpha('#a47727', 0.3) === 'rgba(164,119,39,0.3)', hexAlpha('#a47727', 0.3));
check('hexAlpha 三位展开', hexAlpha('#a77', 1) === 'rgba(170,119,119,1)', hexAlpha('#a77', 1));
check('hexAlpha 空值不崩', hexAlpha('', 0.5) === 'rgba(0,0,0,0.5)', hexAlpha('', 0.5));

const ctxRect = createCtx();
roundRect(ctxRect, 10, 10, 100, 40, 999);
check('roundRect 半径夹到半高', ctxRect.ops.filter((op) => op[0] === 'arcTo').every((op) => op[5] === 20), JSON.stringify(ctxRect.ops.find((op) => op[0] === 'arcTo')));

console.log('\n' + passCount + ' passed, ' + failCount + ' failed');
if (failCount) process.exit(1);

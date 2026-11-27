// 抽卡模拟 · 逻辑层回归（node 直跑，不需要小程序环境）
// 覆盖：卡池切换互不影响、记录持久化/重放、每日免费次数（DAILY_FREE）与跨 0 点重置、广告加次、重置不清次数、再抽一次的次数门禁。
// 用法：node scripts/test-gacha-sim.mjs
const memory = new Map();
let failCount = 0;
let passCount = 0;

globalThis.uni = {
  getStorageSync: (key) => (memory.has(key) ? memory.get(key) : ''),
  setStorageSync: (key, value) => {
    memory.set(key, value);
  },
  removeStorageSync: (key) => {
    memory.delete(key);
  }
};

const { POOLS } = await import('../src/pkg-gacha/lib/pools.js');
const { emptyStore, findPool, rollOne } = await import('../src/pkg-gacha/lib/rate.js');
const storeLib = await import('../src/pkg-gacha/lib/store.js');
const {
  AD_BONUS,
  AD_MAX,
  DAILY_FREE,
  addAdBonus,
  consumeQuota,
  getStorageIssue,
  loadQuota,
  loadStore,
  quotaRemaining,
  resetStore,
  saveStore
} = storeLib;

function check(name, condition, detail) {
  if (condition) {
    passCount += 1;
    console.log('  PASS  ' + name);
  } else {
    failCount += 1;
    console.log('  FAIL  ' + name + (detail ? '  → ' + detail : ''));
  }
}

function resetAll() {
  memory.clear();
}

const STORE_KEY = 'qibo-gacha-v1';
const QUOTA_KEY = 'qibo-gacha-quota-v1';

// 1. 新用户：满额（DAILY_FREE = 150）
resetAll();
let quota = loadQuota();
check('新用户本日剩余 = ' + DAILY_FREE, quotaRemaining(quota) === DAILY_FREE, String(quotaRemaining(quota)));

// 2. 扣次数后重进页面仍在（持久化）
consumeQuota(quota, 10);
check('扣 10 次后剩余 ' + (DAILY_FREE - 10), quotaRemaining(quota) === DAILY_FREE - 10, String(quotaRemaining(quota)));
quota = loadQuota();
check('重进页面（重新读档）仍为 ' + (DAILY_FREE - 10), quotaRemaining(quota) === DAILY_FREE - 10, String(quotaRemaining(quota)));

// 3. 广告加次：每天最多 3 次
let adOk = 0;
for (let index = 0; index < 5; index += 1) {
  if (addAdBonus(quota).ok) adOk += 1;
}
check('广告加次上限 3 次', adOk === AD_MAX, '实际 ' + adOk);
check('3 次加次后剩余 = ' + (DAILY_FREE + AD_BONUS * 3 - 10), quotaRemaining(quota) === DAILY_FREE + AD_BONUS * 3 - 10, String(quotaRemaining(quota)));

// 4. 跨 0 点重置：写入昨天的额度后重新读取
resetAll();
memory.set(QUOTA_KEY, JSON.stringify({ date: '2000-01-01', used: 288, adUsed: 3 }));
quota = loadQuota();
check('跨天自动重置为满额', quotaRemaining(quota) === DAILY_FREE, String(quotaRemaining(quota)));
check('跨天重置同时清空广告次数', quota.adUsed === 0, String(quota.adUsed));

// 5. 每日免费额度上限：用完后必须加次才能继续
resetAll();
quota = loadQuota();
check('刚好用完 ' + DAILY_FREE + ' 次', consumeQuota(quota, DAILY_FREE) === true);
check('用完后再抽 1 次被拒', consumeQuota(quota, 1) === false);
addAdBonus(quota);
check('加次后可继续抽 1 次', consumeQuota(quota, 1) === true);
check('加次后剩余 ' + (AD_BONUS - 1), quotaRemaining(quota) === AD_BONUS - 1, String(quotaRemaining(quota)));

// 6. 抽卡记录落盘 + 读档重放一致
resetAll();
const store = emptyStore();
const rolePool = findPool('standard-role');
for (let index = 0; index < 10; index += 1) rollOne(rolePool, store);
saveStore(store);
const reloaded = loadStore();
check('读档记录条数一致', reloaded.history.length === 10, String(reloaded.history.length));
check('读档卡池统计一致', reloaded.pools['standard-role'].total === 10, String(reloaded.pools['standard-role'].total));
check('读档保底进度一致', reloaded.groups['standard-role'].sinceFive === store.groups['standard-role'].sinceFive);
check('读档未损坏存储（无 storageIssue）', getStorageIssue() === '', getStorageIssue());

// 7. 卡池切换：一个池抽卡不影响另一个池的总数
check('未抽的灵子池总数仍为 0', reloaded.pools['standard-soul'].total === 0, String(reloaded.pools['standard-soul'].total));
const soulPool = findPool('standard-soul');
for (let index = 0; index < 5; index += 1) rollOne(soulPool, reloaded);
check('灵子池抽 5 次后为 5', reloaded.pools['standard-soul'].total === 5, String(reloaded.pools['standard-soul'].total));
check('角色池总数不受影响', reloaded.pools['standard-role'].total === 10, String(reloaded.pools['standard-role'].total));

// 8. 重置：只清记录，不动每日次数
const beforeReset = quotaRemaining(loadQuota());
const afterReset = resetStore(reloaded, 'standard-role');
check('重置本池后该池记录清空', afterReset.pools['standard-role'].total === 0, String(afterReset.pools['standard-role'].total));
check('重置本池保留其他池记录', afterReset.pools['standard-soul'].total === 5, String(afterReset.pools['standard-soul'].total));
check('重置不改每日剩余次数', quotaRemaining(loadQuota()) === beforeReset, beforeReset + ' → ' + quotaRemaining(loadQuota()));

// 9. 再抽一次：次数不足时必须被门禁拦住（quotaRemaining 与 consumeQuota 同源）
resetAll();
quota = loadQuota();
consumeQuota(quota, DAILY_FREE);
check('剩余 0 时十连被拒', consumeQuota(quota, 10) === false);
check('剩余 0 时单抽被拒', consumeQuota(quota, 1) === false);

// 10. 新手池 30 抽上限：再抽一次不会突破
resetAll();
const beginner = findPool('beginner');
const beginnerStore = emptyStore();
let drawn = 0;
for (let index = 0; index < 40; index += 1) {
  if (rollOne(beginner, beginnerStore)) drawn += 1;
}
check('新手池最多 30 抽', drawn === 30, String(drawn));

// 11. 存档损坏：保留原值、只读降级，不覆盖写
resetAll();
memory.set(STORE_KEY, JSON.stringify({ version: 1, history: [{ poolId: 'nope', name: 'x', rarity: 5, kind: '角色', at: 0 }] }));
const broken = loadStore();
check('损坏存档读为空档', broken.history.length === 0, String(broken.history.length));
check('损坏存档给出提示', getStorageIssue().indexOf('无法读取') === 0, getStorageIssue());
const wrote = saveStore(broken);
check('损坏存档下拒绝覆盖写', wrote === false);
check('原始损坏数据仍在', String(memory.get(STORE_KEY)).indexOf('nope') > 0);

// 12. 分享图数据（G2）：口径与设计稿一致
const reportLib = await import('../src/pkg-gacha/lib/report-data.js');
resetAll();
const reportStore = emptyStore();
const peach = findPool('peach');
for (let index = 0; index < 45; index += 1) rollOne(peach, reportStore);
for (let index = 0; index < 5; index += 1) rollOne(findPool('standard-soul'), reportStore);
const poolReport = reportLib.buildReport(reportStore, 'peach');
check('分享图按池统计总数', poolReport.stat.total === reportStore.pools['peach'].total, String(poolReport.stat.total));
check('分享图标题取池名', poolReport.scope.title === peach.name, poolReport.scope.title);
check('分享图副标题取池类型', poolReport.scope.sub === peach.type, poolReport.scope.sub);
check('分享图最近五星不超过 4 张', poolReport.stat.latest.length <= 4, String(poolReport.stat.latest.length));
check('分享图五星数与记录一致', poolReport.stat.five === reportStore.history.filter((item) => item.poolId === 'peach' && item.rarity === 5).length);
const allReport = reportLib.buildReport(reportStore, 'all');
check('全部口径合并记录', allReport.stat.total === reportStore.history.length, String(allReport.stat.total));
check('日期戳格式 YYYY.MM.DD', /^\d{4}\.\d{2}\.\d{2}$/.test(allReport.stat.stamp), allReport.stat.stamp);
check('千分位格式', reportLib.format(12345) === '12,345', reportLib.format(12345));
const emptyReport = reportLib.buildReport(emptyStore(), 'peach');
check('空记录不报错且 total=0', emptyReport.stat.total === 0 && emptyReport.stat.tags.length === 0);
const calmReport = reportLib.buildReport(emptyStore(), 'peach');
check('无记录时标签为空（不嘲讽）', calmReport.stat.tags.length === 0);

console.log('\n' + passCount + ' passed, ' + failCount + ' failed');
process.exit(failCount ? 1 : 0);

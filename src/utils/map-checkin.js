// 地图打卡本地存储（仅本地，不上传；键设计兼容未来按区域增量同步）。
const KEY = 'map-checkin-v1';
// rid: 100/101/200/701

function readAll() {
  try {
    const raw = uni.getStorageSync(KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (err) {
    return {};
  }
}

function writeAll(all) {
  try {
    uni.setStorageSync(KEY, JSON.stringify(all));
  } catch (err) { /* 存储满等异常不阻断打卡 UI */ }
}

// 某区域已打卡 id 集合（Set）
export function getCheckins(rid) {
  const arr = readAll()[String(rid)] || [];
  return new Set(arr);
}

// 切换打卡状态，返回切换后的状态（true=已打卡）
export function toggleCheckin(rid, id) {
  const all = readAll();
  const key = String(rid);
  const set = new Set(all[key] || []);
  const next = set.has(id) ? (set.delete(id), false) : (set.add(id), true);
  all[key] = [...set];
  writeAll(all);
  return next;
}

// 全区域已打卡总数（探索度跨区汇总用）
export function totalChecked() {
  const all = readAll();
  return Object.keys(all).reduce((sum, key) => sum + (all[key] || []).length, 0);
}

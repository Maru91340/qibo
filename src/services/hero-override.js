import { callCloudFunction } from './cloud.js';

// 角色头图云控：getHeroOverride 云函数下发 { 角色id: 图片地址 }（2026-11-29）。
// 用途：审核期详情页头图走包内安全图，过审发布后在云函数里改一份映射即可线上换图，
// 无需发小程序新版本。详见 cloudfunctions/getHeroOverride/index.js 顶部说明。
// 安全默认：拉取失败 / 超时 / 未部署 / 空表，一律返回 {}，
// 详情页继续用包内安全图（HERO_LOCAL_OVERRIDE）→ wiki 原链路，不会开天窗。

// 内存缓存 5 分钟：改完云函数部署后，用户重进小程序或停留超过 5 分钟即拿到新配置
const CACHE_TTL = 5 * 60 * 1000;
let cache = null;
let cachedAt = 0;

// 只接受可直接用于 <image src> 的三种形态：cloud:// fileID / https 直链 / 包内绝对路径
function isUsable(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  return raw.startsWith('cloud://') || /^https?:\/\//i.test(raw) || raw.startsWith('/');
}

function parseHeroes(data) {
  const heroes = (data && data.heroes) || {};
  const out = {};
  Object.keys(heroes).forEach((key) => {
    const id = String(key || '').trim();
    const value = String(heroes[key] || '').trim();
    if (id && isUsable(value)) out[id] = value;
  });
  return out;
}

export async function fetchHeroOverrides() {
  const now = Date.now();
  if (cache && now - cachedAt < CACHE_TTL) return cache;
  try {
    const result = await callCloudFunction('getHeroOverride', {}, 6000);
    const parsed = parseHeroes(result);
    cache = parsed;
    cachedAt = now;
    return parsed;
  } catch (error) {
    // 失败不写缓存（下次进入重试），沿用上一次成功的结果，没有就空表
    return cache || {};
  }
}

// 仅供测试/调试：清掉内存缓存
export function resetHeroOverrideCache() {
  cache = null;
  cachedAt = 0;
}

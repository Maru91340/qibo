// 角色推荐配置反向索引（灵子名/装备名 → 推荐它的角色名列表）。
// 数据由 scripts/build-rec-index.mjs 在构建期从 character-detail-cbt3/bwiki.json 预计算——
// 注意不能在主包运行时直接 import 那 4.9MB 的角色详情 JSON（主包体积限制），
// 本文件只引入几 KB 的索引产物，供灵子/装备详情渲染「被这些角色推荐」。
import recIndexData from '@/data/generated/character-recs-index.json';

const normName = (value) => String(value || '').replace(/\s/g, '');

// 归一化键并返回 { spirit: Map<名, 角色名[]>, gear: Map<名, 角色名[]> }（懒构建单例）
let recIndex = null;
export function recReverseIndex() {
  if (recIndex) return recIndex;
  const build = (raw) => {
    const map = new Map();
    for (const [name, characters] of Object.entries(raw || {})) {
      const key = normName(name);
      if (key && Array.isArray(characters) && characters.length) map.set(key, characters);
    }
    return map;
  };
  recIndex = { spirit: build(recIndexData.spirit), gear: build(recIndexData.gear) };
  return recIndex;
}

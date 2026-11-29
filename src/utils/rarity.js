// 稀有度单一事实源（2026-11-30 统一，方案见 docs/稀有度展示统一审计与方案_2026-11-30.md）
// 全站星图展示（rarity-star.png × 星数）；色板采 BWIKI 口径（1灰/2绿/3蓝/4紫/5金）。
// SSR/SR/R 与「N星」两套词汇都在 starsOf 归一，页面只消费 stars/label/color。
export const RARITY_SPEC = {
  5: { key: 'SSR', label: '五星', color: '#ffb02e', tint: '#fff7e0' },
  4: { key: 'SR', label: '四星', color: '#8a6cff', tint: '#f0ecff' },
  3: { key: 'R', label: '三星', color: '#3f8cff', tint: '#eaf4ff' },
  2: { key: '', label: '二星', color: '#28b37a', tint: '#e9f8f1' },
  1: { key: '', label: '一星', color: '#9aa2b1', tint: '#f3f4f7' }
};

const WORD_TO_STARS = { SSR: 5, SR: 4, R: 3, 五星: 5, 四星: 4, 三星: 3, 二星: 2, 一星: 1 };

// 'SSR' | '4星' | 4 | '四星' → 星数（1..5）；无法识别返回 0
export function starsOf(rarity) {
  if (rarity === 0) return 0;
  if (!rarity) return 0;
  if (typeof rarity === 'number') return rarity > 0 ? Math.min(rarity, 5) : 0;
  const text = String(rarity).trim();
  if (WORD_TO_STARS[text]) return WORD_TO_STARS[text];
  const numeric = parseInt(text, 10);
  if (Number.isFinite(numeric) && numeric > 0) return Math.min(numeric, 5);
  return 0;
}

export function rarityLabel(rarity) {
  const stars = starsOf(rarity);
  return stars ? RARITY_SPEC[stars].label : '';
}

export function rarityColor(rarity) {
  const stars = starsOf(rarity);
  return stars ? RARITY_SPEC[stars].color : '';
}

export function rarityTint(rarity) {
  const stars = starsOf(rarity);
  return stars ? RARITY_SPEC[stars].tint : '';
}

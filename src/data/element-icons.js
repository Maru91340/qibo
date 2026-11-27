// 元素图标（本地 /static/element，随包分发；单张约 2 KiB）：
// 奇波列表 / 详情 / 筛选面板共用，避免页面各自硬编码。
// key 与 src/data/element.js 的元素表一致；unknown/none 无专属图标，走彩色首字兜底。
// astral（星/光）2026-11-24 补齐用户提供的星形图标。
export const ELEMENT_ICONS = {
  flame: '/static/element/flame.png',
  wind: '/static/element/wind.png',
  earth: '/static/element/earth.png',
  grove: '/static/element/grove.png',
  frost: '/static/element/frost.png',
  flow: '/static/element/flow.png',
  bolt: '/static/element/bolt.png',
  astral: '/static/element/astral.png',
  dark: '/static/element/dark.png'
};

<template>
  <view class="page character-page" :class="{ 'theme-dark': isDark }">
    <view class="filter-bar card">
      <cx-input
        :value="keyword"
        shape="round"
        placeholder="搜索角色名称"
        @change="onKeywordChange"
        @submit="onKeywordConfirm"
        @clear="clearKeyword"
      />
      <!-- 下拉筛选（2026-11-24）：弹窗改触发器下方下拉，点选即生效；排序固定稀有度从高到低，不再提供排序菜单 -->
      <view class="character-filter-quick">
        <view class="character-filter-wrap">
          <view class="character-filter-trigger" :class="{ 'character-filter-trigger--on': role !== '全部' }" hover-class="tap-hover" @tap="toggleDropdown('role')">
            <text class="character-filter-trigger__label">定位</text>
            <text class="character-filter-trigger__value">{{ role }}</text>
            <text>▾</text>
          </view>
          <view v-if="openDropdown === 'role'" class="character-dropdown">
            <view v-for="option in roleOptions" :key="option" class="character-dropdown__option" :class="{ 'character-dropdown__option--on': role === option }" hover-class="tap-hover" @tap="pickRole(option)">
              <text>{{ option }}</text>
              <text v-if="role === option" class="character-dropdown__check">✓</text>
            </view>
          </view>
        </view>
        <view class="character-filter-wrap">
          <view class="character-filter-trigger" :class="{ 'character-filter-trigger--on': rarity !== '全部' }" hover-class="tap-hover" @tap="toggleDropdown('rarity')">
            <text class="character-filter-trigger__label">稀有度</text>
            <text class="character-filter-trigger__value">{{ rarityLabel(rarity) }}</text>
            <text>▾</text>
          </view>
          <view v-if="openDropdown === 'rarity'" class="character-dropdown">
            <view v-for="option in rarityOptions" :key="option" class="character-dropdown__option" :class="{ 'character-dropdown__option--on': rarity === option }" hover-class="tap-hover" @tap="pickRarity(option)">
              <text>{{ rarityLabel(option) }}</text>
              <text v-if="rarity === option" class="character-dropdown__check">✓</text>
            </view>
          </view>
        </view>
        <view class="character-filter-wrap">
          <view class="character-filter-trigger" :class="{ 'character-filter-trigger--on': element !== 'all' }" hover-class="tap-hover" @tap="toggleDropdown('element')">
            <text class="character-filter-trigger__label">元素</text>
            <!-- 选中时显示属性图标 + 属性名（2026-11-24） -->
            <view v-if="element !== 'all'" class="character-filter-trigger__value-wrap">
              <image v-if="elementIcons[element]" class="character-filter-trigger__element-icon" :src="elementIcons[element]" mode="aspectFit" />
              <text>{{ selectedElementLabel }}</text>
            </view>
            <text v-else class="character-filter-trigger__value">全部</text>
            <text>▾</text>
          </view>
          <view v-if="openDropdown === 'element'" class="character-dropdown">
            <view v-for="option in elementOptions" :key="option.key" class="character-dropdown__option" :class="{ 'character-dropdown__option--on': element === option.key }" hover-class="tap-hover" @tap="pickElement(option.key)">
              <view class="character-dropdown__option-label">
                <image v-if="option.key !== 'all' && elementIcons[option.key]" class="character-dropdown__element-icon" :src="elementIcons[option.key]" mode="aspectFit" />
                <text>{{ option.key === 'all' ? '全部元素' : elementDisplayName(option) }}</text>
              </view>
              <text v-if="element === option.key" class="character-dropdown__check">✓</text>
            </view>
          </view>
        </view>
      </view>
      <!-- 遮罩置于 filter-bar 层叠上下文内（吸顶条 z10），z 值低于面板即可点击外部关闭 -->
      <view v-if="openDropdown" class="character-dropdown-mask" @tap="closeDropdown" />
    </view>

    <view class="character-result-row">
      <view class="character-result-copy">
        <text class="character-result-count">{{ list.length === totalCount ? `共 ${totalCount} 名角色` : `找到 ${list.length} 名角色` }}</text>
        <text v-if="teamCount" class="character-result-team">已编入 {{ teamCount }} 名</text>
        <text v-if="activeFilterCount" class="character-filter-clear" hover-class="tap-hover" @tap="clearCharacterFacets">清除筛选</text>
      </view>
      <!-- 排序固定稀有度从高到低（2026-11-24 移除排序菜单），右侧仅保留收藏筛选 -->
      <view class="character-result-actions">
        <view class="character-fav-filter" :class="{ 'character-fav-filter--on': onlyFav }" role="switch" :aria-checked="onlyFav" aria-label="只看收藏" hover-class="tap-hover" @tap="onlyFav = !onlyFav">
          <text class="character-fav-filter__star">{{ onlyFav ? '★' : '☆' }}</text>
          <text>{{ onlyFav ? '已收藏' : '收藏' }}</text>
        </view>
      </view>
    </view>

    <view v-if="loading" class="cl-loading">正在加载图鉴…</view>
    <view v-else-if="loadError" class="cl-error">
      <view class="cl-error__icon">!</view>
      <text class="cl-error__title">图鉴暂时加载失败</text>
      <text class="cl-error__text">请检查网络后重试，已保存的筛选条件不会丢失。</text>
      <view class="cl-error__retry" hover-class="tap-hover" @tap="reload">重新加载</view>
    </view>
    <view v-else class="entry-list">
      <view v-for="item in visibleList" :key="item.id" class="entry-card character-card"
        :style="{ background: cardGradient(item) }"
        hover-class="entry-card--hover"
        hover-stay-time="90" @tap="goDetail(item.id)">
        <image
          v-if="srcOf(item, 'charWiki', 'avatar', { widths: [240, 160, 120], fallback: '' })"
          class="character-card__art"
          :src="srcOf(item, 'charWiki', 'avatar', { widths: [240, 160, 120], fallback: '' })"
          mode="aspectFill"
          lazy-load
          @error="onImageError(item)"
        />
        <view v-else class="character-card__glyph">{{ item.name.slice(0, 1) }}</view>
        <!-- 左上角：元素图标竖排（只显示图标，参考竞品图鉴） -->
        <view v-if="item.elementOptions.length" class="character-card__corner">
          <image v-for="option in item.elementOptions" :key="option.key" class="character-card__element-icon" :src="elementIcons[option.key]" mode="aspectFit" />
        </view>
        <view
          class="character-card__fav"
          :class="{ 'character-card__fav--on': favSet[item.id] }"
          :aria-label="favSet[item.id] ? '取消收藏' : '收藏'"
          hover-class="tap-hover"
          @tap.stop="toggleFavItem(item)"
        >{{ favSet[item.id] ? '★' : '☆' }}</view>
        <!-- 稀有度星标（全站统一星图，2026-11-30 宝石退役）压在立绘底部、名字条上方 -->
        <view v-if="starsOf(item.rarity)" class="character-card__gems-row">
          <image v-for="n in starsOf(item.rarity)" :key="n" class="character-card__star" src="/static/icons/rarity-star.png" mode="aspectFit" />
        </view>
        <!-- 底部名字条：深色半透明横条 + 白字居中，定位小标签靠右 -->
        <view class="character-card__namebar">
          <text class="character-card__name-text">{{ item.name }}</text>
          <text v-if="item.role" class="character-card__role">{{ item.role }}</text>
        </view>
      </view>
    </view>

    <view v-if="list.length > visibleCount" class="cl-more">上拉加载更多（已显示 {{ visibleCount }} / {{ list.length }} 条）</view>
    <view v-else-if="list.length > 60" class="cl-more cl-more--end">已加载全部 {{ list.length }} 条</view>

    <view v-if="!loading && !loadError && !list.length" class="cx-empty">
      <view class="cx-empty__icon">🐾</view>
      <view class="cx-empty__text">{{ emptyText }}</view>
      <view v-if="appliedKeyword" class="cl-empty__reset" hover-class="tap-hover" @tap="clearKeyword">清除搜索</view>
      <view v-if="activeFilterCount" class="cl-empty__reset" hover-class="tap-hover" @tap="clearCharacterFacets">清除筛选</view>
      <view v-if="onlyFav" class="cl-empty__reset" hover-class="tap-hover" @tap="onlyFav = false">查看全部角色</view>
    </view>
    <view class="footnote">{{ notice }}</view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { computed, ref, watch } from 'vue';
import { onLoad, onReachBottom, onShow, onUnload, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { createElementToolkit } from '@/data/element.js';
import { ELEMENT_ICONS } from '@/data/element-icons.js';
import { starsOf } from '@/utils/rarity.js';
import { useImageSources } from '@/utils/image-source.js';
import { decorateWithElement, filterCharacters } from '@/utils/query.js';
import { load } from '@/utils/team.js';
import { listFavs, toggleFav } from '@/utils/favorites.js';

const keyword = ref('');
const appliedKeyword = ref('');
let keywordTimer = null;
const role = ref('全部');
const rarity = ref('全部');
const element = ref('all');
const onlyFav = ref(false);
const loading = ref(true);
const loadError = ref('');
const teamCount = ref(0);
const { srcOf, onError: nextImageSource } = useImageSources();

const catalog = ref({ items: [], filters: {}, notice: '' });
const elementToolkit = ref(createElementToolkit(getCatalog('element').data));
const elementIcons = ELEMENT_ICONS;

const filters = computed(() => catalog.value.filters || {});
const notice = computed(() => catalog.value.notice || '');

// 与奇波图鉴页同规则：元素筛选项只列数据中实际出现的元素；「全部」项不带图标。
const elementOptions = computed(() => {
  const present = new Set();
  (catalog.value.items || []).forEach((item) => {
    collectElementKeys(item).forEach((key) => present.add(key));
  });
  return [
    { key: 'all', name: '全', label: '全部元素', color: '#5a6480' },
    ...elementToolkit.value.elements.filter((option) => present.has(option.key))
  ];
});
const roleOptions = computed(() => filters.value.roles || ['全部']);
const rarityOptions = computed(() => filters.value.rarities || ['全部']);
// 稀有度显示口径（2026-11-24）：筛选值仍为 SSR/SR，界面统一展示「五星/四星」
import { rarityLabel } from '@/utils/rarity.js';
// 元素显示用单字名（火/风…），与奇波页一致；'?' 显示为「无」。
const elementDisplayName = (option) => (option.name === '?' ? '无' : option.name);
const selectedElementLabel = computed(() => element.value === 'all' ? '全部' : elementDisplayName(elementOptions.value.find((option) => option.key === element.value) || { name: '无' }));
const activeFilterCount = computed(() => [role.value !== '全部', rarity.value !== '全部', element.value !== 'all'].filter(Boolean).length);

// 下拉筛选（2026-11-24）：替代底部弹窗，点选即生效；同一时刻只开一个面板
const openDropdown = ref('');
function toggleDropdown(key) {
  openDropdown.value = openDropdown.value === key ? '' : key;
}
function closeDropdown() {
  openDropdown.value = '';
}
function pickRole(option) {
  role.value = option;
  closeDropdown();
}
function pickRarity(option) {
  rarity.value = option;
  closeDropdown();
}
function pickElement(key) {
  element.value = key;
  closeDropdown();
}

// 空态文案区分「搜索无结果」和「筛选/收藏无结果」，便于给出对应的一键撤销入口。
const emptyText = computed(() => {
  if (appliedKeyword.value) return '没有找到符合条件的角色';
  if (onlyFav.value && !activeFilterCount.value) return '还没有收藏的角色';
  return '没有符合筛选条件的角色';
});

// 增量渲染：默认 60 条，筛选变化重置
const visibleCount = ref(60);
const totalCount = computed(() => (catalog.value.items || []).length);
const favSet = ref({});

// 排序：固定稀有度从高到低（2026-11-24 移除排序菜单，仅保留此默认口径）
const RARITY_ORDER = ['SSR', 'SR', 'R', '五星', '四星', '闪光', '星彩', '稀有', '普通', '未知'];
const sortKey = ref('rarity');
const rarityRank = (item) => {
  const r = item.rarity || '';
  const idx = RARITY_ORDER.indexOf(r);
  if (idx >= 0) return RARITY_ORDER.length - idx;
  const m = r.match(/(\d)星/);
  return m ? parseInt(m[1], 10) * 2 : 0;
};
const sortedList = computed(() => {
  if (sortKey.value !== 'rarity') return list.value;
  return list.value.slice().sort((a, b) => rarityRank(b) - rarityRank(a));
});

const list = computed(() => {
  const matches = filterCharacters(catalog.value.items, {
    keyword: appliedKeyword.value,
    role: role.value,
    rarity: rarity.value,
    element: element.value
  });
  return onlyFav.value ? matches.filter((item) => favSet.value[item.id]) : matches;
});
const visibleList = computed(() =>
  sortedList.value.slice(0, visibleCount.value).map((item) => {
    const decorated = decorateWithElement(item, elementToolkit.value.elementMap);
    const keys = collectElementKeys(item);
    return Object.assign({}, decorated, {
      // 与奇波图鉴页同规则：卡片只显示有图标的元素
      elementOptions: keys.map((key) => elementToolkit.value.elementMap[key]).filter((option) => option && elementIcons[option.key])
    });
  })
);

// 角色可有多元素（elements 数组），退化到单 element 字段
function collectElementKeys(item) {
  if (item.elements && item.elements.length) return item.elements;
  return item.element ? [item.element] : [];
}

// 沉浸卡背景（方案B）：元素浅底 → 主色的纵向渐变，压住白底让立绘悬浮
function cardGradient(item) {
  return `linear-gradient(180deg, ${item.elementTint || '#f2f4f9'} 0%, ${item.elementColor || '#5a6480'} 100%)`;
}

function reload() {
  loading.value = true;
  loadError.value = '';
  try {
    catalog.value = getCatalog('character').data || { items: [], filters: {}, notice: '' };
    elementToolkit.value = createElementToolkit(getCatalog('element').data);
  } catch (error) {
    catalog.value = { items: [], filters: {}, notice: '' };
    loadError.value = 'catalog-load-failed';
  } finally {
    loading.value = false;
  }
}

watch([appliedKeyword, role, rarity, element, onlyFav], () => {
  visibleCount.value = 60;
});

// 触底自动加载更多（替代手动点击按钮）
onReachBottom(() => {
  if (visibleCount.value < list.value.length) visibleCount.value += 60;
});

// 从本地收藏读取角色状态，和角色详情的 charWiki 类型保持一致。
function refreshFavs() {
  const map = {};
  listFavs().forEach((fav) => { if (fav.type === 'charWiki') map[fav.id] = true; });
  favSet.value = map;
}

// 卡片收藏只更新本地收藏，不改变队伍或已拥有状态。
function toggleFavItem(item) {
  const on = toggleFav({ type: 'charWiki', id: item.id, name: item.name || '', icon: item.icon || '' });
  favSet.value = { ...favSet.value, [item.id]: on };
  uni.showToast({ title: on ? '已收藏' : '已取消收藏', icon: 'none' });
}

// 输入防抖与奇波列表一致：停止输入 250ms 后才应用关键字，避免边输入边重排列表。
function onKeywordChange(event) {
  keyword.value = event.detail.value;
  if (keywordTimer) clearTimeout(keywordTimer);
  if (!keyword.value) {
    appliedKeyword.value = '';
    return;
  }
  keywordTimer = setTimeout(() => {
    appliedKeyword.value = keyword.value;
    keywordTimer = null;
  }, 250);
}

// 确认搜索时立即应用当前输入。
function onKeywordConfirm() {
  if (keywordTimer) clearTimeout(keywordTimer);
  keywordTimer = null;
  appliedKeyword.value = keyword.value;
}

// 清空搜索时同步清除待应用的关键字。
function clearKeyword() {
  if (keywordTimer) clearTimeout(keywordTimer);
  keywordTimer = null;
  keyword.value = '';
  appliedKeyword.value = '';
}

// 头像加载失败时切换到下一档候选，全部失败后显示等尺寸元素占位。
function onImageError(item) {
  nextImageSource(item, 'avatar');
}

// 清除已应用的角色筛选，不影响搜索词。
function clearCharacterFacets() {
  role.value = '全部';
  rarity.value = '全部';
  element.value = 'all';
}

function goDetail(id) {
  // 阶段5：角色详情唯一入口为分包 /pkg-character/detail（旧主包页仅保留兼容跳转）
  uni.navigateTo({ url: `/pkg-character/detail?id=${id}` });
}

let unsubscribe = null;
onLoad((options) => {
  if (options && options.keyword) keyword.value = decodeURIComponent(options.keyword);
  reload();
});
onShareAppMessage(() => shareCard('角色图鉴 · 奇波小助手', '/pages/character/list'));
onShareTimeline(() => ({ title: '角色图鉴 · 奇波小助手' }));
onShow(() => {
  teamCount.value = load().members.length;
  refreshFavs();
});
unsubscribe = onCatalogUpdate(reload);
onUnload(() => unsubscribe && unsubscribe());
</script>

<style>
.character-page .filter-bar {
  padding: 20rpx;
  margin-bottom: 20rpx;
}

/* 搜索框统一 40px 高度，图标/占位文字垂直居中 */
.character-page .cx-input {
  height: 40px;
  padding: 0 24rpx;
  box-sizing: border-box;
}

/* 三个筛选按钮 flex 均分、居中排版、极浅灰底 */
.character-filter-quick {
  display: flex;
  gap: 16rpx;
  margin-top: 16rpx;
}

.character-filter-trigger {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  min-width: 0;
  min-height: 40px;
  padding: 0 8rpx;
  box-sizing: border-box;
  border-radius: 16rpx;
  background: var(--soft);
  color: var(--ink-2);
  font-size: 22rpx;
}

.character-page.theme-dark .character-filter-trigger {
  background: var(--soft);
}

.character-filter-trigger--on {
  background: var(--brand-soft);
  color: var(--brand-deep);
  font-weight: 600;
}

.character-filter-trigger__label,
.character-filter-trigger__value {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 元素触发器选中态：属性图标 + 属性名 */
.character-filter-trigger__value-wrap {
  display: flex;
  align-items: center;
  gap: 6rpx;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.character-filter-trigger__element-icon {
  width: 30rpx;
  height: 30rpx;
  flex: none;
}

.character-result-row,
.character-result-copy,
.character-result-actions,
.character-card__meta {
  display: flex;
  align-items: center;
}

.character-result-row {
  justify-content: space-between;
  gap: 12rpx;
  padding: 0 4rpx 20rpx;
}

.character-result-copy {
  min-width: 0;
  gap: 10rpx;
  flex-wrap: wrap;
}

/* 右侧控制：灰字小按钮，无胶囊底，居中排布，间距 16px */
.character-result-actions {
  flex: none;
  align-items: center;
  gap: 32rpx;
}

.character-fav-filter {
  display: flex;
  align-items: center;
  gap: 6rpx;
  min-height: 44px;
  color: var(--ink-2);
  font-size: 24rpx;
}

.character-fav-filter__star {
  font-size: 26rpx;
  color: var(--ink-3);
}

.character-fav-filter--on {
  color: var(--accent-gold);
  font-weight: 600;
}

.character-fav-filter--on .character-fav-filter__star {
  color: var(--accent-gold);
}

.character-result-count {
  color: var(--ink);
  font-size: 25rpx;
  font-weight: 600;
  white-space: nowrap;
}

.character-result-team {
  color: var(--ink-2);
  font-size: 21rpx;
  white-space: nowrap;
}

.character-filter-clear {
  display: flex;
  align-items: center;
  min-height: 44px;
  margin: -8px 0;
  padding: 0 8rpx;
  color: var(--brand);
  font-size: 22rpx;
  white-space: nowrap;
}

/* 页面底色极浅蓝灰 + 16px 统一左右边距（深色模式回落主题底色） */
.character-page {
  padding-left: 32rpx;
  padding-right: 32rpx;
  background: var(--soft);
}

.character-page.theme-dark {
  background: var(--bg);
}

/* 一行四个（2026-11-24 竞品对齐）：窄卡密排，间距 10rpx */
.character-page.character-page .entry-list {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10rpx;
}

/* 沉浸式角色卡：立绘铺满整卡 + 左上元素图标 + 立绘底部稀有度宝石 + 底部名字条 */
.character-page.character-page .entry-card.character-card {
  position: relative;
  display: block;
  height: 210rpx;
  padding: 0;
  overflow: hidden;
  border: none;
  border-radius: 12rpx;
  box-shadow: 0 8rpx 20rpx rgba(0, 0, 0, 0.08);
}

/* 立绘铺满整卡（aspectFill 裁切填满，圆角由卡片 overflow 裁剪） */
.character-card__art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.character-card__glyph {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 64rpx;
  font-weight: 700;
  text-shadow: 0 4rpx 16rpx rgba(10, 14, 38, 0.35);
}

/* 左上角元素图标竖排（元素图标自带彩色圆底） */
.character-card__corner {
  position: absolute;
  top: 8rpx;
  left: 8rpx;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.character-card__element-icon {
  width: 34rpx;
  height: 34rpx;
  filter: drop-shadow(0 2rpx 4rpx rgba(10, 14, 38, 0.35));
}

/* 稀有度宝石：压在立绘底部、名字条上方，接近卡宽的 3/4（与竞品一致） */
.character-card__gems-row {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 44rpx;
  z-index: 1;
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.character-card__star {
  width: 34rpx;
  height: 36rpx;
  margin-left: -8rpx;
  filter: drop-shadow(0 2rpx 4rpx rgba(10, 14, 38, 0.5));
}
.character-card__star:first-child {
  margin-left: 0;
}

/* 收藏星：无底色白星 + 黑投影，选中变实心金 */
.character-card__fav {
  position: absolute;
  top: 6rpx;
  right: 6rpx;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40rpx;
  height: 40rpx;
  color: #ffffff;
  font-size: 30rpx;
  text-shadow: 0 4rpx 8rpx rgba(0, 0, 0, 0.5);
}

.character-card__fav--on {
  color: var(--accent-gold);
  text-shadow: none;
}

/* 底部名字条：深色半透明横条压在立绘上，白字居中 */
.character-card__namebar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 6rpx;
  min-height: 44rpx;
  padding: 4rpx 8rpx;
  box-sizing: border-box;
  background: rgba(15, 20, 30, 0.62);
}

.character-card__name-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: center;
  color: #ffffff;
  font-size: 21rpx;
  font-weight: 600;
  line-height: 1.2;
}

/* 定位标签：白色半透明底小字，窄卡上仅保留一个词，不与名字抢视觉 */
.character-card__role {
  flex: none;
  max-width: 40%;
  overflow: hidden;
  padding: 1rpx 6rpx;
  box-sizing: border-box;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-size: 16rpx;
  line-height: 1.4;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 下拉筛选（2026-11-24）：触发器正下方浮出面板，点选即生效；透明遮罩负责点击外部关闭 */
.character-filter-wrap {
  position: relative;
  z-index: 96; /* 抬升面板层级，压过 fixed 遮罩（遮罩负责点击外部关闭） */
  display: flex;
  flex: 1;
  min-width: 0;
}

.character-dropdown-mask {
  position: fixed;
  inset: 0;
  z-index: 88; /* 与面板同在 filter-bar（sticky z10）层叠上下文内，低于面板 z96 */
}

.character-dropdown {
  position: absolute;
  top: calc(100% + 8rpx);
  left: 0;
  right: 0;
  z-index: 96;
  padding: 8rpx;
  box-sizing: border-box;
  border: 1rpx solid var(--line);
  border-radius: 16rpx;
  background: var(--card-bg);
  box-shadow: 0 12rpx 32rpx rgba(31, 42, 68, 0.16);
}

.character-dropdown__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
  min-height: 64rpx;
  padding: 0 16rpx;
  border-radius: 12rpx;
  color: var(--ink-2);
  font-size: 24rpx;
}

.character-dropdown__option--on {
  background: var(--brand-soft);
  color: var(--brand-deep);
  font-weight: 600;
}

.character-dropdown__option-label {
  display: flex;
  align-items: center;
  gap: 10rpx;
  min-width: 0;
}

.character-dropdown__element-icon {
  width: 34rpx;
  height: 34rpx;
  flex: none;
}

.character-dropdown__check {
  color: var(--brand);
  font-weight: 700;
}

/* 结果行作为排序下拉的定位上下文 */
.character-result-row {
  position: relative;
}

.character-result-actions {
  position: relative;
}

/* 排序下拉打开时才抬升，避免常驻 z-index 在页面滚动后遮挡筛选触发器 */
.character-result-actions--open {
  z-index: 96;
}
</style>

<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <view class="page enemy-page" :class="{ 'theme-dark': isDark }">
    <view class="page-hero" :style="{ background: 'linear-gradient(132deg, #7a3532 0%, #e0553f 58%, #e0553f 100%)' }">
      <view class="page-hero__inner">
        <text class="page-hero__eyebrow">信息查询</text>
        <view class="page-hero__title">敌人图鉴</view>
        <view class="page-hero__sub">敌人全收录，按类型 / 元素 / 机制特性筛选定位。</view>
        <view class="page-hero__meta">
          <text class="page-hero__tag">BOSS {{ typeCount.BOSS || 0 }}</text>
          <text class="page-hero__tag">精英 {{ typeCount['精英'] || 0 }}</text>
          <text class="page-hero__tag">普通 {{ typeCount['普通'] || 0 }}</text>
        </view>
      </view>
    </view>

    <view class="filter-bar card">
      <view class="cl-search">
        <text class="cl-search__icon">⌕</text>
        <input
          class="cl-search__field"
          :value="keyword"
          placeholder="搜敌人名称或编号，如 300032"
          confirm-type="search"
          placeholder-class="cl-search__ph"
          @input="onKeywordChange"
          @confirm="onKeywordConfirm"
        />
        <text v-if="keyword" class="cl-search__clear" hover-class="tap-hover" @tap="clearKeyword">×</text>
      </view>

      <!-- 类型筛选（单选 chips，横向滑动） -->
      <view class="ev-filter-row">
        <text class="ev-filter-row__label">类型</text>
        <scroll-view scroll-x enhanced :show-scrollbar="false" class="ev-filter-row__scroll">
          <view class="ev-filter-row__chips">
            <view
              v-for="option in typeOptions"
              :key="option"
              class="ev-chip"
              :class="{ 'ev-chip--on': type === option }"
              hover-class="tap-hover" hover-stay-time="90"
              @tap="type = option"
            >{{ option }}</view>
          </view>
        </scroll-view>
      </view>

      <!-- 元素筛选（图标 + 单字名，含「无」，规格与类型/机制完全一致） -->
      <view class="ev-filter-row">
        <text class="ev-filter-row__label">元素</text>
        <scroll-view scroll-x enhanced :show-scrollbar="false" class="ev-filter-row__scroll">
          <view class="ev-filter-row__chips">
            <view
              class="ev-chip"
              :class="{ 'ev-chip--on': element === 'all' }"
              hover-class="tap-hover" hover-stay-time="90"
              @tap="element = 'all'"
            >全部元素</view>
            <view
              v-for="option in elementOptions"
              :key="option.key"
              class="ev-chip"
              :class="{ 'ev-chip--on': element === option.key }"
              hover-class="tap-hover" hover-stay-time="90"
              @tap="element = option.key"
            >
              <image v-if="elementIcons[option.key]" class="ev-chip__icon" :src="elementIcons[option.key]" mode="aspectFit" />
              <text v-else class="ev-chip__dot" :style="{ background: option.color }" />
              {{ option.name }}
            </view>
          </view>
        </scroll-view>
      </view>

      <!-- 机制特性筛选（单选 chips，横向滑动） -->
      <view class="ev-filter-row">
        <text class="ev-filter-row__label">机制</text>
        <scroll-view scroll-x enhanced :show-scrollbar="false" class="ev-filter-row__scroll">
          <view class="ev-filter-row__chips">
            <view
              v-for="option in mechanicOptions"
              :key="option"
              class="ev-chip"
              :class="{ 'ev-chip--on': mechanic === option }"
              hover-class="tap-hover" hover-stay-time="90"
              @tap="mechanic = option"
            >{{ option }}</view>
          </view>
        </scroll-view>
      </view>
    </view>

    <view class="list-head">
      <text>命中 {{ list.length }} 条</text>
      <view v-if="hasFilter" class="ev-reset" hover-class="tap-hover" @tap="resetFilters">重置筛选</view>
    </view>

    <view class="entry-list">
      <view
        v-for="item in visibleList"
        :key="item.id"
        class="entry-card card"
        hover-class="entry-card--hover"
        hover-stay-time="90"
        @tap="goDetail(item)"
      >
        <image v-if="iconOf(item)" class="entry-card__img" :src="iconOf(item)" mode="aspectFit" lazy-load />
        <view v-else class="entry-card__badge" :style="{ color: elementInfo(item).color }">{{ (item.name || '?').slice(0, 1) }}</view>
        <view class="entry-card__body">
          <view class="entry-card__title">
            <view class="entry-card__title-main">
              <text class="entry-card__name">{{ item.name }}</text>
              <text class="ev-no">No.{{ item.no }}</text>
            </view>
            <text class="ev-type-badge" :class="'ev-type-badge--' + typeClassOf(item.category)">{{ item.category }}</text>
          </view>
          <view class="entry-card__element">
            <view class="ev-tag ev-tag--element" :style="{ background: elementInfo(item).tint }">
              <image v-if="elementIcons[elementInfo(item).key]" class="ev-tag__icon" :src="elementIcons[elementInfo(item).key]" mode="aspectFit" />
              <text class="ev-tag__name" :style="{ color: elementInfo(item).color }">{{ elementInfo(item).name }}</text>
            </view>
            <view v-for="mech in item.mechanics" :key="mech" class="ev-tag ev-tag--mech">{{ mech }}</view>
          </view>
          <view v-if="item.desc" class="entry-card__desc">{{ item.desc }}</view>
        </view>
        <view class="entry-card__arrow">›</view>
      </view>
    </view>

    <view v-if="list.length > visibleCount" class="cl-more">上拉加载更多（已显示 {{ visibleCount }} / {{ list.length }} 条）</view>
    <view v-else-if="list.length > PAGE_SIZE" class="cl-more cl-more--end">已加载全部 {{ list.length }} 条</view>

    <view v-if="!list.length" class="cl-empty">
      <view class="cl-empty__icon">◌</view>
      <view class="cl-empty__text">没有符合条件的敌人，试试放宽筛选</view>
      <view v-if="hasFilter || keyword" class="cl-empty__reset" hover-class="cl-empty__reset--hover" @tap="resetFilters">清空筛选</view>
    </view>
    <view class="footnote">{{ notice }}</view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';
import { computed, ref, watch } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { createElementToolkit } from '@/data/element.js';
import { ELEMENT_ICONS } from '@/data/element-icons.js';
import { cloudDetailAsset } from '@/data/site-images.js';
import { resolveCloudFileURL } from '@/services/cloud.js';

const { isDark } = useTheme();

const keyword = ref('');
const type = ref('全部类型');
const element = ref('all');
const mechanic = ref('全部机制');
const visibleCount = ref(60);
const PAGE_SIZE = 60;

const catalog = ref({ items: [], notice: '' });
const toolkit = ref(createElementToolkit(getCatalog('element').data));
const elementIcons = ELEMENT_ICONS;
// 跨账号云存储的 cloud:// fileID 原生 image 不识别，走 getTempFileURL 转 https 临时链接（同 image-source.js 模式）
const cloudUrls = ref({});
const cloudPending = new Set();
function iconOf(item) {
  // promilia 公测新敌（2026-11-29）图标为 promilia 直链，显式落 敌人 分类（catalog-thumbs 规则默认灵子）
  const src = cloudDetailAsset(item.icon, /promilia\.wiki/.test(String(item.icon || '')) ? '敌人' : undefined);
  if (!src.startsWith('cloud://')) return src;
  if (cloudUrls.value[src] !== undefined) return cloudUrls.value[src];
  if (!cloudPending.has(src)) {
    cloudPending.add(src);
    resolveCloudFileURL(src).then((url) => {
      cloudPending.delete(src);
      cloudUrls.value = Object.assign({}, cloudUrls.value, { [src]: url || '' });
    });
  }
  return '';
}

const TYPE_OPTIONS = ['全部类型', 'BOSS', '精英', '普通'];
const MECHANIC_OPTIONS = ['全部机制', '多段血条', '野外可星结', '破韧合击', '专属掉落'];
const typeOptions = TYPE_OPTIONS;
const mechanicOptions = MECHANIC_OPTIONS;

// P2：元素选项（含「无」），固定 BWIKI 顺序：无、火、风、地、木、冰、水、雷、光、暗
const elementOptions = computed(() => {
  const order = ['none', 'flame', 'wind', 'earth', 'grove', 'frost', 'flow', 'bolt', 'astral', 'dark'];
  const map = toolkit.value.elementMap;
  return order.map((key) => map[key]).filter(Boolean);
});

const items = computed(() => catalog.value.items || []);
const typeCount = computed(() => {
  const counts = { BOSS: 0, 精英: 0, 普通: 0 };
  items.value.forEach((item) => { if (counts[item.category] !== undefined) counts[item.category] += 1; });
  return counts;
});

const list = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (type.value !== '全部类型' && item.category !== type.value) return false;
    if (element.value !== 'all' && item.element !== element.value) return false;
    if (mechanic.value !== '全部机制' && (item.mechanics || []).indexOf(mechanic.value) < 0) return false;
    if (kw) {
      const haystack = [item.name, item.no, item.category, item.summary, item.desc].join(' ').toLowerCase();
      if (haystack.indexOf(kw) < 0) return false;
    }
    return true;
  });
});
const visibleList = computed(() => list.value.slice(0, visibleCount.value));
const hasFilter = computed(() => type.value !== '全部类型' || element.value !== 'all' || mechanic.value !== '全部机制');
const notice = computed(() => catalog.value.notice || '');

// WXSS 不支持中文类名（编译为 cbe 转义选择器报错），类型徽标统一用 ASCII key
function typeClassOf(category) {
  return { BOSS: 'boss', 精英: 'elite', 普通: 'normal' }[category] || 'normal';
}
function elementInfo(item) {
  const info = toolkit.value.elementMap[item.element] || { key: item.element, name: item.element || '无', color: '#8a93a8', tint: '#f2f4f9' };
  return info;
}

watch([keyword, type, element, mechanic, () => catalog.value], () => {
  visibleCount.value = PAGE_SIZE;
});

// 触底自动加载更多（替代手动点击按钮）
onReachBottom(() => {
  if (visibleCount.value < list.value.length) visibleCount.value += PAGE_SIZE;
});

let searchTimer = null;
function onKeywordChange(event) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { keyword.value = event.detail.value; }, 200);
}
function onKeywordConfirm(event) {
  clearTimeout(searchTimer);
  keyword.value = (event && event.detail ? event.detail.value : keyword.value) || '';
}
function clearKeyword() {
  clearTimeout(searchTimer);
  keyword.value = '';
}

function resetFilters() {
  type.value = '全部类型';
  element.value = 'all';
  mechanic.value = '全部机制';
  keyword.value = '';
}

function goDetail(item) {
  uni.navigateTo({ url: '/pages/enemy/detail?id=' + item.id });
}

function reload() {
  catalog.value = getCatalog('enemy').data || { items: [], notice: '' };
  toolkit.value = createElementToolkit(getCatalog('element').data);
  if (!notice.value) catalog.value.notice = catalog.value.notice || '';
}
reload();
onCatalogUpdate(reload);

onShareAppMessage(() => shareCard('敌人图鉴 · 奇波小助手', '/pages/enemy/list'));
onShareTimeline(() => ({ title: '敌人图鉴 · 奇波小助手' }));
</script>

<style>
/* ===== 敌人图鉴：hero / 三维筛选 / 条目卡 ===== */
/* 横幅：上下留白收紧约 30%，eyebrow 去胶囊改为极小浅字 */
.page-hero { padding: 18rpx 24rpx 20rpx; border-radius: var(--radius-lg); color: #fff; }
.page-hero__inner { display: flex; flex-direction: column; gap: 6rpx; }
.page-hero__eyebrow { font-size: 18rpx; opacity: 0.7; letter-spacing: 2rpx; }
.page-hero__title { font-size: 36rpx; font-weight: 800; }
.page-hero__sub { font-size: 22rpx; opacity: 0.9; }
.page-hero__meta { display: flex; gap: 10rpx; margin-top: 4rpx; flex-wrap: wrap; }
.page-hero__tag { padding: 2rpx 16rpx; border-radius: 999rpx; background: rgba(255, 255, 255, 0.2); font-size: 20rpx; color: #ffffff; }

.filter-bar { margin: 16rpx 4rpx 0; padding: 16rpx; border-radius: var(--radius-lg); background: var(--soft); }
.cl-search { display: flex; align-items: center; gap: 10rpx; padding: 0 18rpx; min-height: 64rpx; border-radius: 999rpx; background: var(--card-bg, #ffffff); border: 1rpx solid var(--line); }
.cl-search__icon { color: var(--ink-3); font-size: 26rpx; }
.cl-search__field { flex: 1; font-size: 24rpx; color: var(--ink); }
.cl-search__ph { color: var(--ink-3); }
.cl-search__clear { padding: 0 8rpx; color: var(--ink-3); font-size: 28rpx; }

/* 筛选行：左侧 12px 灰标签固定宽对齐，右侧统一小胶囊（28px 高 / 12px 字），横向滑动隐藏滚动条 */
.ev-filter-row { display: flex; align-items: center; gap: 16rpx; margin-top: 16rpx; }
.ev-filter-row__label { flex: none; width: 80rpx; color: #999999; font-size: 24rpx; }
.page.theme-dark .ev-filter-row__label { color: var(--ink-3); }
.ev-filter-row__scroll { flex: 1; min-width: 0; white-space: nowrap; }
.ev-filter-row__scroll::-webkit-scrollbar { display: none; }
.ev-filter-row__chips { display: flex; gap: 16rpx; }
.ev-chip {
  display: inline-flex; align-items: center; gap: 8rpx;
  flex: none; height: 56rpx; padding: 0 24rpx; box-sizing: border-box;
  border-radius: 28rpx; background: var(--soft); color: #666666; font-size: 24rpx;
  white-space: nowrap;
}
.page.theme-dark .ev-chip { background: var(--soft); color: var(--ink-2); }
.ev-chip--on { background: var(--brand, #2f6bff); color: #ffffff; font-weight: 600; }
.ev-chip__icon { width: 30rpx; height: 30rpx; flex: none; }
.ev-chip__dot { width: 20rpx; height: 20rpx; border-radius: 50%; flex: none; }

.list-head { display: flex; align-items: center; justify-content: space-between; margin: 20rpx 4rpx 10rpx; color: var(--ink-3); font-size: 21rpx; }
.ev-reset { color: var(--brand-deep, #1f3d9e); font-size: 21rpx; }

/* 条目卡：白底 12px 圆角轻投影，64px 浅灰图位 contain，标题左名右徽标 */
.entry-list { display: flex; flex-direction: column; gap: 16rpx; }
.entry-card { display: flex; align-items: center; gap: 16rpx; padding: 20rpx; border-radius: 24rpx; background: var(--card-bg, #ffffff); border: none; box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.04); }
.entry-card--hover { transform: scale(0.985); }
.entry-card__img { width: 128rpx; height: 128rpx; border-radius: 16rpx; background: var(--soft); flex: none; }
.page.theme-dark .entry-card__img { background: var(--soft); }
.entry-card__badge {
  width: 128rpx; height: 128rpx; border-radius: 16rpx; background: var(--soft);
  display: flex; align-items: center; justify-content: center;
  font-size: 44rpx; font-weight: 800; flex: none;
}
.page.theme-dark .entry-card__badge { background: var(--soft); }
.entry-card__body { flex: 1; min-width: 0; }
.entry-card__title { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.entry-card__title-main { display: flex; align-items: baseline; gap: 16rpx; min-width: 0; }
.entry-card__name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--ink); font-size: 32rpx; font-weight: 700; }
.ev-no { flex: none; color: #999999; font-size: 24rpx; font-weight: 400; }
.page.theme-dark .ev-no { color: var(--ink-3); }
.ev-type-badge { display: inline-flex; align-items: center; flex: none; height: 40rpx; padding: 0 12rpx; border-radius: 8rpx; font-size: 22rpx; font-weight: 700; }
.ev-type-badge--boss { background: rgba(224, 85, 63, 0.16); color: #d0452f; }
.ev-type-badge--elite { background: rgba(138, 108, 255, 0.16); color: #7a5cc9; }
.ev-type-badge--normal { background: var(--soft); color: var(--ink-2); }

/* 第二行标签：统一 20px 高 / 11px 字 / 4px 圆角，元素极浅底深字，机制浅灰底深灰字 */
.entry-card__element { display: flex; align-items: center; flex-wrap: wrap; gap: 12rpx; margin-top: 10rpx; }
.ev-tag { display: inline-flex; align-items: center; gap: 4rpx; height: 40rpx; padding: 0 12rpx; border-radius: 8rpx; }
.ev-tag__icon { width: 24rpx; height: 24rpx; flex: none; }
.ev-tag__name { font-size: 22rpx; font-weight: 600; }
.ev-tag--mech { background: var(--soft, #f2f3f5); color: var(--ink-2, #5a6480); font-size: 22rpx; }

.entry-card__desc { margin-top: 8rpx; color: #888888; font-size: 22rpx; line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.page.theme-dark .entry-card__desc { color: var(--ink-2); }
.entry-card__arrow { color: var(--ink-3); font-size: 30rpx; flex: none; }

.cl-more { display: flex; align-items: center; justify-content: center; min-height: 64rpx; margin: 14rpx 0; color: var(--brand-deep, #1f3d9e); font-size: 22rpx; }
.cl-more--end { color: var(--ink-3); }
.cl-more--hover { opacity: 0.7; }
.cl-empty { display: flex; flex-direction: column; align-items: center; gap: 10rpx; padding: 80rpx 0; }
.cl-empty__icon { color: var(--ink-3); font-size: 52rpx; }
.cl-empty__text { color: var(--ink-3); font-size: 22rpx; }
.cl-empty__reset { padding: 8rpx 26rpx; border-radius: 999rpx; background: var(--brand-soft, #eaf0ff); color: var(--brand-deep, #1f3d9e); font-size: 21rpx; }
.cl-empty__reset--hover { opacity: 0.7; }
.footnote { padding: 20rpx 0 30rpx; color: var(--ink-3); font-size: 20rpx; text-align: center; }
</style>

<template>
  <view
    class="page catalog-page"
    :class="{ 'theme-dark': isDark, 'catalog-page--visual': visualMode, 'catalog-page--c3': columns === 3, 'catalog-page--c1': columns === 1 }"
    :style="accentVars"
  >
    <view v-if="columns !== 3" class="cl-hero" :style="{ background: heroBg }">
      <view class="cl-hero__dots" />
      <view class="cl-hero__body">
        <image class="cl-hero__icon" :src="heroIcon" mode="aspectFit" />
        <view class="cl-hero__copy">
          <text class="cl-hero__title">{{ heroTitle }}</text>
          <text class="cl-hero__sub">收录 {{ total }} 条 · 点击条目看详情</text>
        </view>
      </view>
    </view>
    <view class="filter-bar card">
      <view class="cl-search">
        <text class="cl-search__icon">⌕</text>
        <input
          class="cl-search__input"
          :value="keyword"
          :placeholder="searchPlaceholder"
          confirm-type="search"
          placeholder-class="cl-search__ph"
          @input="onKeywordInput"
          @confirm="onKeywordConfirm"
        />
        <text v-if="keyword" class="cl-search__clear" hover-class="tap-hover" @tap="keyword = ''">×</text>
      </view>
      <view v-if="visualMode && facetRows.length" class="cl-compact-filters" :class="{ 'cl-compact-filters--flat': !hasMoreFacets }" :style="{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }">
        <view
          v-for="row in quickFacetRows"
          :key="row.key"
          class="cl-compact-filter"
          :class="{ 'cl-compact-filter--on': row.active !== '全部' }"
          hover-class="tap-hover"
          @tap="openFacetSheet(row.key)"
        >
          <text class="cl-compact-filter__label">{{ row.label }}</text>
          <text class="cl-compact-filter__value">{{ row.active === '全部' ? '全部' : row.active }}</text>
          <text class="cl-compact-filter__arrow">▾</text>
        </view>
        <view
          v-if="hasMoreFacets"
          class="cl-compact-filter cl-compact-filter--more"
          :class="{ 'cl-compact-filter--on': moreActiveCount > 0 }"
          hover-class="tap-hover"
          @tap="openSheet('more')"
        >
          <text>更多筛选</text>
          <text v-if="moreActiveCount" class="cl-compact-filter__count">{{ moreActiveCount }}</text>
          <text class="cl-compact-filter__arrow">›</text>
        </view>
      </view>
      <scroll-view v-else-if="facetRows.length" scroll-y class="facets">
        <view v-for="row in facetRows" :key="row.key" class="facet-row" :class="{ 'facet-row--open': row.open }">
          <view class="facet-row__head" hover-class="tap-hover" @tap="toggleFacet(row.key)">
            <text class="facet-row__label">{{ row.label }}</text>
            <text class="facet-row__value">{{ row.active === '全部' ? '不限' : row.active }}</text>
            <text class="facet-row__arrow" :class="{ 'facet-row__arrow--open': row.open }">›</text>
          </view>
          <view v-if="row.open" class="facet-row__body">
            <view
              v-for="option in row.options"
              :key="option"
              class="facet-chip"
              :class="{ 'facet-chip--active': option === row.active }"
              hover-class="facet-chip--hover" hover-stay-time="90" @tap="setFacet(row.key, option)"
            >
              {{ option }}
            </view>
          </view>
        </view>
      </scroll-view>
    </view>

    <!-- P2/I3：已选条件回显——单个 × 移除 + 一键清空 -->
    <view v-if="activeFacets.length" class="cl-active-facets">
      <view
        v-for="row in activeFacets"
        :key="row.key"
        class="cl-active-facet"
        hover-class="tap-hover"
        @tap="setFacet(row.key, '全部')"
      >
        <text class="cl-active-facet__label">{{ row.label }}</text>
        <text class="cl-active-facet__value">{{ row.value }}</text>
        <text class="cl-active-facet__x">×</text>
      </view>
      <view class="cl-active-facet cl-active-facet--clear" hover-class="tap-hover" @tap="resetFilters">清空</view>
    </view>

    <!-- 状态栏：已收藏快捷筛选（仅 statusBar 页面启用） -->
    <view v-if="statusBar" class="cl-status-row">
      <text class="cl-status-row__count">{{ list.length === total ? `共 ${total} 条` : `找到 ${list.length} 条` }}{{ statusBar && onlyFav ? ' · 已收藏' : '' }}</text>
      <view
        class="cl-stat-chip cl-stat-chip--fav"
        :class="{ 'cl-stat-chip--on': onlyFav }"
        hover-class="tap-hover"
        @tap="onlyFav = !onlyFav"
      >
        <view class="cl-stat-icon cl-stat-icon--star" />
        <text>已收藏</text>
        <text class="cl-stat-chip__num">{{ favCount }}</text>
      </view>
    </view>

    <view class="list-head">
      <text v-if="columns !== 3 || type === 'item'">命中 {{ list.length }} 条{{ titleSuffix }}</text>
      <view class="sort-row">
        <text
          v-for="option in sortOptions"
          :key="option.key"
          class="sort-chip"
          :class="{ 'sort-chip--on': sortKey === option.key }"
          hover-class="tap-hover"
          @tap="sortKey = option.key"
        >{{ option.label }}</text>
      </view>
    </view>

    <view class="entry-list">
      <view
        v-for="item in visibleList"
        :key="item.id"
        class="entry-card card"
        :style="cardStyle(item)"
        hover-class="entry-card--hover"
        hover-stay-time="90"
        @tap="goDetail(item)"
      >
        <view v-if="showFigure(item)" class="entry-card__figure" :style="figureStyle(item)">
          <image
            v-if="srcOf(item, type, 'icon', { fallback: iconFallback(item) })"
            class="entry-card__img"
            :src="srcOf(item, type, 'icon', { fallback: iconFallback(item) })"
            :mode="figureMode"
            lazy-load
            @error="onImageError(item, 'icon')"
          />
          <view v-else-if="!hideEmptyIcon" class="entry-card__badge" :style="{ color: rarityColor(item), background: hexTint(rarityColor(item)) }">
            {{ badgeText(item) }}
          </view>
          <view v-if="statusBar" class="entry-card__states" @tap.stop>
            <view
              class="entry-card__fav"
              :class="{ 'entry-card__fav--on': favMap[item.id] }"
              :aria-label="favMap[item.id] ? '取消收藏' : '收藏'"
              hover-class="tap-hover"
              @tap.stop="toggleFavItem(item)"
            />
          </view>
        </view>
        <view class="entry-card__body">
          <view class="entry-card__title">
            <text>{{ item.name }}</text>
            <text v-if="rarityVisual && item.suit && item.suit !== '无套装'" class="entry-card__suit-tag">{{ item.suit }}</text>
            <text v-if="!item.verified" class="mini-tag mini-tag--warn">待补充</text>
            <view v-if="item.rarity && columns !== 3 && starCount(item.rarity)" class="entry-card__stars">
              <image v-for="n in starCount(item.rarity)" :key="n" class="entry-card__star-img" src="/static/icons/rarity-star.png" mode="aspectFit" />
            </view>
            <text v-else-if="item.rarity && columns !== 3" class="mini-tag" :style="{ color: rarityColor(item), background: hexTint(rarityColor(item)) }">{{ item.rarity }}</text>
          </view>
          <!-- 三列紧凑卡：左类别右星级的元信息行（替代原稀有度角标，星级只保留文字） -->
          <view v-if="columns === 3" class="entry-card__meta">
            <text class="entry-card__meta-kind">{{ badgeText(item) }}</text>
            <view v-if="item.rarity && starCount(item.rarity)" class="entry-card__stars entry-card__stars--meta">
              <image v-for="n in starCount(item.rarity)" :key="n" class="entry-card__star-img" src="/static/icons/rarity-star.png" mode="aspectFit" />
            </view>
            <text v-else-if="item.rarity" class="entry-card__meta-stars">{{ item.rarity }}</text>
          </view>
          <view class="entry-card__desc">{{ cleanSummary(item) }}</view>
          <view v-if="item.tags && item.tags.length" class="chip-row">
            <text v-for="tag in item.tags.slice(0, 4)" :key="tag" class="chip chip--ghost">{{ tag }}</text>
          </view>
        </view>
        <view class="entry-card__arrow">›</view>
      </view>
    </view>

    <view v-if="list.length > visibleCount" class="cl-more">上拉加载更多（已显示 {{ visibleCount }} / {{ list.length }} 条）</view>
    <view v-else-if="list.length > PAGE_SIZE" class="cl-more cl-more--end">已加载全部 {{ list.length }} 条</view>

    <view v-if="!list.length" class="cl-empty">
      <view class="cl-empty__icon">◌</view>
      <view class="cl-empty__text">没有符合条件的条目，试试放宽筛选</view>
      <view v-if="keyword || hasActiveFacet" class="cl-empty__reset" hover-class="cl-empty__reset--hover" @tap="resetFilters">清空筛选</view>
      <view v-else class="cl-empty__reset" hover-class="cl-empty__reset--hover" @tap="reload">重新加载</view>
    </view>

    <view v-if="visualMode && sheetOpen" class="cl-catalog-sheet-mask">
      <view class="cl-catalog-sheet-backdrop" @tap="sheetOpen = false" @touchmove.stop.prevent />
      <view class="cl-catalog-sheet" @tap.stop>
        <view class="cl-catalog-sheet__head">
          <view>
            <text class="cl-catalog-sheet__title">{{ sheetTitle }}</text>
            <text class="cl-catalog-sheet__hint">选择后立即更新结果</text>
          </view>
          <text class="cl-catalog-sheet__close" aria-label="关闭筛选" hover-class="tap-hover" @tap="sheetOpen = false">×</text>
        </view>
        <view class="cl-catalog-sheet__body">
          <view v-for="row in sheetFacetRows" :key="row.key" class="cl-catalog-sheet__group">
            <view class="cl-catalog-sheet__group-head">
              <text class="cl-catalog-sheet__label">{{ row.label }}</text>
              <text class="cl-catalog-sheet__current">{{ row.active === '全部' ? '不限' : row.active }}</text>
            </view>
            <view v-if="type === 'item' && row.key === 'category'" class="cl-category-search">
              <input class="cl-category-search__input" :value="categoryKeyword" placeholder="搜索类别" confirm-type="search" @input="onCategoryKeywordInput" />
              <text v-if="categoryKeyword" class="cl-category-search__clear" hover-class="tap-hover" @tap="categoryKeyword = ''">×</text>
            </view>
            <!-- P2/I2：类别按大组（探索/养成/家园/其他）两级分组展示 -->
            <template v-if="row.key === 'category' && (type === 'item' || categoryKindGroups.length)">
              <view class="cl-catalog-sheet__options">
                <view
                  class="cl-catalog-sheet__option"
                  :class="{ 'cl-catalog-sheet__option--on': row.active === '全部' }"
                  hover-class="tap-hover"
                  @tap="setFacet(row.key, '全部')"
                >
                  <text>全部类别</text>
                  <text class="cl-catalog-sheet__option-count">{{ categoryTotalCount }}</text>
                  <text v-if="row.active === '全部'">✓</text>
                </view>
              </view>
              <view v-for="group in categoryKindGroups" :key="group.key" class="cl-catalog-sheet__kind">
                <view class="cl-catalog-sheet__kind-head">
                  <view class="cl-catalog-sheet__kind-dot" :style="{ background: group.color }" />
                  <text class="cl-catalog-sheet__kind-name">{{ group.key }}</text>
                </view>
                <view class="cl-catalog-sheet__options">
                  <view
                    v-for="option in group.options"
                    :key="option.label"
                    class="cl-catalog-sheet__option"
                    :class="{ 'cl-catalog-sheet__option--on': option.label === row.active }"
                    hover-class="tap-hover"
                    @tap="setFacet(row.key, option.label)"
                  >
                    <text>{{ option.label }}</text>
                    <text class="cl-catalog-sheet__option-count">{{ option.count }}</text>
                    <text v-if="option.label === row.active">✓</text>
                  </view>
                </view>
              </view>
              <view v-if="type === 'item' && !categoryKindGroups.length" class="cl-category-empty">没有匹配的类别</view>
            </template>
            <!-- P2：稀有度整宽行卡（方案A：菱形组+名称+右侧勾选，选中行=稀有度色描边） -->
            <template v-else-if="row.key === 'rarity'">
              <view
                v-for="option in row.options"
                :key="option"
                class="cl-sheet-rar"
                :class="{ 'cl-sheet-rar--on': option === row.active }"
                :style="rarityRowStyle(option, option === row.active)"
                hover-class="tap-hover"
                @tap="setFacet(row.key, option)"
              >
                <text class="cl-sheet-rar__dias" :style="{ color: rarityRowDiasColor(option) }">{{ diasGlyph(option) }}</text>
                <text class="cl-sheet-rar__name">{{ option }}</text>
                <text v-if="option === row.active" class="cl-sheet-rar__check">✓</text>
              </view>
            </template>
            <!-- P2：套装双列网格（方案B，保留全部/无套装） -->
            <template v-else-if="row.key === 'suit'">
              <view class="cl-catalog-sheet__options cl-catalog-sheet__options--col2">
                <view
                  v-for="option in row.options"
                  :key="option"
                  class="cl-catalog-sheet__option cl-catalog-sheet__option--wide"
                  :class="{ 'cl-catalog-sheet__option--on': option === row.active }"
                  hover-class="tap-hover"
                  @tap="setFacet(row.key, option)"
                >
                  <text>{{ option }}</text>
                  <text v-if="option === row.active">✓</text>
                </view>
              </view>
            </template>
            <view v-else class="cl-catalog-sheet__options">
              <view
                v-for="option in row.options"
                :key="option"
                class="cl-catalog-sheet__option"
                :class="{ 'cl-catalog-sheet__option--on': option === row.active }"
                :style="rarityChipStyle(row.key, option, option === row.active)"
                hover-class="tap-hover"
                @tap="setFacet(row.key, option)"
              >
                <text>{{ optionLabel(row.key, option) }}</text>
                <text v-if="option === row.active">✓</text>
              </view>
            </view>
          </view>
        </view>
        <view class="cl-catalog-sheet__foot">
          <view class="cl-catalog-sheet__reset" hover-class="tap-hover" @tap="resetSheetFilters">重置</view>
          <view class="cl-catalog-sheet__done" hover-class="tap-hover" @tap="sheetOpen = false">查看 {{ list.length }} 条结果</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';
import { useImageSources } from '@/utils/image-source.js';
import { listFavs, toggleFav } from '@/utils/favorites.js';
import { ITEM_KIND_META, itemKindOf } from '@/data/catalog.js';
import { cloudDetailAsset } from '@/data/site-images.js';

const { isDark } = useTheme();
import { computed, ref, watch } from 'vue';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';

const props = defineProps({
  type: { type: String, required: true },
  searchPlaceholder: { type: String, default: '搜索名称、描述、标签' },
  facets: { type: Array, default: () => ['category', 'rarity', 'tags'] },
  quickFacets: { type: Array, default: () => ['kind', 'category', 'rarity'] },
  detailPath: { type: String, default: '' },
  badge: { type: String, default: 'category' },
  accent: { type: String, default: '#2f6bff' },
  titleSuffix: { type: String, default: '' },
  visualMode: { type: Boolean, default: false },
  // P2：稀有度视觉系统（卡底/边框/底条/稀有度chips 按 1-5 星着色），仅声明页生效
  rarityVisual: { type: Boolean, default: false },
  // 列数：1=单列横卡（地区阵营等少而精的条目），2=双列大卡（默认），3=三列紧凑竖卡（物品页先行）
  columns: { type: Number, default: 2 },
  // 条目无图（或候选链全部加载失败）时整块隐藏图片区，不落占位格（地区阵营页启用）
  hideEmptyIcon: { type: Boolean, default: false },
  // 三列卡的组合类别角标收敛为首个分段（材料页 category 形如「奇波回响、奇波回响素材」）
  compactBadge: { type: Boolean, default: false },
  // 收藏状态栏：已收藏统计 chip + 卡片收藏角标（默认关闭，不影响其他图鉴）
  statusBar: { type: Boolean, default: false }
});

// 9.1 / S01：Hero 头使用星晶双色图标（与首页宫格同一套 PNG，文件名 = 板块 key）
const heroIcon = `/static/icons/${props.type}.png`;

import { rarityColor as rarityColorOf, starsOf } from '@/utils/rarity.js';

const FACET_LABELS = { kind: '种类', category: '类别', suit: '套装', slot: '部位', profession: '职业', rarity: '稀有度', tags: '标签', usage: '用途', area: '地区' };
// 页面级标签覆盖（副本的 rarity 实为推荐等级，不叫稀有度；蛋的 tags 存元素名）
const FACET_LABELS_BY_TYPE = { dungeon: { rarity: '推荐等级' }, egg: { tags: '元素' } };
function facetLabel(key) {
  return (FACET_LABELS_BY_TYPE[props.type] && FACET_LABELS_BY_TYPE[props.type][key]) || FACET_LABELS[key] || key;
}
const SEARCH_FIELDS = ['name', 'summary', 'desc', 'category', 'rarity'];
// 常驻筛选栏的维度（对齐竞品：种类/类别/稀有度 一行 + 更多筛选收纳其余）
const QUICK_FACETS = ['kind', 'category', 'rarity'];
const quickFacetKeys = computed(() => (props.quickFacets && props.quickFacets.length ? props.quickFacets : QUICK_FACETS));

const keyword = ref('');
const active = ref({ kind: '全部', category: '全部', suit: '全部', slot: '全部', profession: '全部', rarity: '全部', tags: '全部', usage: '全部', area: '全部' });
// 状态栏（仅 statusBar 页面）：本地收藏，与详情页共用同一 type + id
const onlyFav = ref(false);
const favMap = ref({});
const favCount = computed(() => items.value.filter((item) => favMap.value[item.id]).length);
function refreshStatus() {
  const favs = {};
  listFavs().forEach((entry) => { if (entry.type === props.type) favs[entry.id] = true; });
  favMap.value = favs;
}
function toggleFavItem(item) {
  const on = toggleFav({ type: props.type, id: item.id, name: item.name || '', icon: item.icon || '' });
  favMap.value = { ...favMap.value, [item.id]: on };
  uni.showToast({ title: on ? '已收藏' : '已取消收藏', icon: 'none' });
}
const openRows = ref({});
const emit = defineEmits(['sheet']);
const sheetOpen = ref(false);
const sheetMode = ref('category');
watch(sheetOpen, (open) => emit('sheet', open));
// 图标走统一候选链（wiki 本地/云原图 → 映射 CDN → 原 icon 热链），微信端物品/装备等列表
// 不再直连 patchwiki（未配下载域名白名单会被拦截，表现为整页无图）。
const { srcOf, onError: onImageError, exhausted: sourceExhausted } = useImageSources();
// P2：敌人图鉴不在 wiki 云图体系内；地区阵营 icon 为 patchwiki 外链——两者列表都走
// detail-assets 云目录（cloudDetailAsset 映射，H5 保持热链）
function iconFallback(item) {
  return props.type === 'enemy' || props.type === 'region' ? cloudDetailAsset(item.icon) : item.icon;
}
// hideEmptyIcon：无候选（如 BWIKI 无图的地区）或候选全部加载失败时整块隐藏图片区
function showFigure(item) {
  if (!props.hideEmptyIcon) return true;
  return !sourceExhausted(item, props.type, 'icon', { fallback: iconFallback(item) });
}
// 单列横卡多见方徽记与宽幅官图混排，统一按 contain 完整呈现（裁切会丢失阵营徽记边缘）
const figureMode = computed(() => (props.columns === 1 || props.visualMode ? 'aspectFit' : 'aspectFill'));
const catalog = ref({ items: [], notice: '' });

// 增量渲染：长列表先渲染 PAGE_SIZE 条，避免 300 条一次铺满
const PAGE_SIZE = 60;
const visibleCount = ref(PAGE_SIZE);
watch([keyword, active, onlyFav, () => catalog.value], () => {
  visibleCount.value = PAGE_SIZE;
});

// 触底自动加载：由宿主页面在 onReachBottom 里调用
function loadMore() {
  if (visibleCount.value < list.value.length) visibleCount.value += PAGE_SIZE;
}
defineExpose({ loadMore, refreshStatus });

const tintBg = computed(() => hexTint(props.accent));
// accent 贯穿筛选/排序/抽屉/空态按钮（默认仍取 --brand，其他列表页视觉不变）
const accentVars = computed(() => ({
  '--cl-accent': props.accent,
  '--cl-accent-soft': tintBg.value,
  '--cl-accent-deep': hexShade(props.accent, 0.62)
}));
const heroBg = computed(() => `linear-gradient(132deg, ${props.accent} 0%, ${hexFade(props.accent, 0.72)} 55%, ${hexFade(props.accent, 0.35)} 100%)`);
const heroTitle = computed(() => (catalog.value.notice || '').split('数据采集')[0].split('条目')[0].slice(0, 14) || '图鉴');
function hexShade(hex, ratio) {
  const value = String(hex || '').replace('#', '');
  if (value.length !== 6) return '#1f3d9e';
  const num = parseInt(value, 16);
  const channel = (shift) => Math.round(((num >> shift) & 255) * ratio);
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}
function hexFade(hex, alpha) {
  const value = String(hex || '').replace('#', '');
  if (value.length !== 6) return `rgba(47, 107, 255, ${alpha})`;
  const num = parseInt(value, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}
// 稀有度配色：徽章色条 + 标签

// P2：装备稀有度视觉·方案A（对齐 BWIKI：1灰/2绿/3蓝/4紫/5金），rarity-visual 页专用
// 整卡描边 = 稀有度主色（深色提亮一档）；图标区 = tint 浅底 + 底部同色细分隔线
const EQ_RARITY = {
  '5星': { color: '#ffb02e', tint: '#fff7e0', dark: '#ffc65e' },
  '4星': { color: '#8a6cff', tint: '#f0ecff', dark: '#a98dff' },
  '3星': { color: '#3f8cff', tint: '#eaf4ff', dark: '#6ba6ff' },
  '2星': { color: '#28b37a', tint: '#e9f8f1', dark: '#2fc48c' },
  '1星': { color: '#9aa2b1', tint: '#f3f4f7', dark: '#b9c3da' }
};
function rarityInfoOf(rarity) { return EQ_RARITY[rarity] || null; }
function cardStyle(item) {
  if (!props.rarityVisual) return null;
  const info = rarityInfoOf(item.rarity);
  if (!info) return null;
  return { borderColor: isDark.value ? info.dark : info.color };
}
function figureStyle(item) {
  if (!props.rarityVisual) return null;
  const info = rarityInfoOf(item.rarity);
  if (!info) return null;
  return {
    background: isDark.value ? 'rgba(255, 255, 255, 0.06)' : info.tint,
    borderBottom: '1rpx solid ' + (isDark.value ? 'rgba(255, 255, 255, 0.12)' : info.color + '33')
  };
}
// P2：稀有度整宽行卡（方案A）：选中行 = 稀有度色描边 + 微亮底；菱形按稀有度着色（深色提亮）
function rarityRowStyle(option, isActive) {
  const info = rarityInfoOf(option);
  if (!info) return null;
  return isActive ? { borderColor: isDark.value ? info.dark : info.color, background: isDark.value ? 'rgba(255, 255, 255, 0.04)' : info.tint } : null;
}
function rarityRowDiasColor(option) {
  const info = rarityInfoOf(option);
  return info ? (isDark.value ? info.dark : info.color) : '';
}
// 稀有度选项 chip 配色（弹层）：选中实底白字，未选 tint 底彩字（深色描边提亮）
function rarityChipStyle(key, option, isActive) {
  if (!props.rarityVisual || key !== 'rarity') return null;
  const info = EQ_RARITY[option];
  if (!info) return null;
  const border = isDark.value ? info.dark : info.color;
  return isActive ? { background: border, borderColor: border, color: '#ffffff' } : { background: info.tint, borderColor: info.tint, color: info.color };
}

// 元素配色：敌人/副本/地区等按标签首个元素着色，一眼分辨属性
const ELE_TAG_COLORS = { 火: '#ff7a45', 焰: '#ff7a45', 水: '#2f9bff', 流: '#2f9bff', 冰: '#4fd2e8', 霜: '#4fd2e8', 雷: '#f2b50c', 电: '#f2b50c', 风: '#7ec8ff', 木: '#28b37a', 草: '#28b37a', 地: '#a0714f', 光: '#8a6cff', 暗: '#7a5cc9', 星: '#8a6cff' };
function tagColor(item) {
  for (const tag of item.tags || []) {
    if (ELE_TAG_COLORS[tag]) return ELE_TAG_COLORS[tag];
    for (const ch of tag) if (ELE_TAG_COLORS[ch]) return ELE_TAG_COLORS[ch];
  }
  return '';
}
const rarityColor = computed(() => (item) => tagColor(item) || rarityColorOf(item.rarity) || props.accent);
const items = computed(() => catalog.value.items || []);

const total = computed(() => items.value.length);

const facetOptions = computed(() => {
  const counts = { kind: new Map(), category: new Map(), suit: new Map(), slot: new Map(), profession: new Map(), rarity: new Map(), tags: new Map(), usage: new Map(), area: new Map() };
  items.value.forEach((item) => {
    bump(counts.kind, item.kind);
    bump(counts.area, item.area);
    bump(counts.suit, item.suit || '无套装');
    bump(counts.slot, item.slot);
    bump(counts.profession, item.profession);
    // 类别按多标签统计：组合值（如“材料、食物作物”）拆分为独立标签去重，避免选项重复混乱
    (item.categories && item.categories.length ? item.categories : [item.category]).forEach((cat) => {
      String(cat || '').split(/[、,，]/).forEach((part) => {
        const token = part.trim();
        if (token) bump(counts.category, token);
      });
    });
    bump(counts.rarity, item.rarity);
    (item.tags || []).forEach((tag) => bump(counts.tags, tag));
    (item.usage || []).forEach((usage) => bump(counts.usage, usage));
  });
  const sorted = (map, max) =>
    [...map.entries()]
      .filter(([name]) => name && name !== '未分类')
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh'))
      .slice(0, max)
      .map(([name]) => name);
  // 稀有度固定星级降序（5→1），不按出现频次；Lv.N 形态（副本推荐等级）按数值降序
  const starOf = (name) => {
    const level = /(?:^|Lv\.?\s*)(\d+)/i.exec(String(name || ''));
    if (level) return parseInt(level[1], 10);
    return parseInt(name, 10) || 0;
  };
  const sortedRarity = (map, max) =>
    [...map.entries()]
      .filter(([name]) => name && name !== '未分类')
      .sort((a, b) => starOf(b[0]) - starOf(a[0]))
      .slice(0, max)
      .map(([name]) => name);
  // 种类按 BWIKI 大组固定顺序（探索/养成/家园/其他）
  const kindSorted = ITEM_KIND_META.order.filter((key) => counts.kind.has(key));
  return {
    kind: kindSorted,
    suit: sorted(counts.suit, 24),
    slot: sorted(counts.slot, 16),
    profession: sorted(counts.profession, 16),
    category: sorted(counts.category, props.type === 'item' ? counts.category.size : 40),
    rarity: sortedRarity(counts.rarity, 16),
    tags: sorted(counts.tags, 20),
    usage: sorted(counts.usage, 12),
    area: sorted(counts.area, 12)
  };
});

const facetRows = computed(() =>
  props.facets
    .map((key) => {
      // 页面可能声明未统计的 facet（如旧数据无 usage），兜底空数组避免展开 undefined 崩溃
      const options = ['全部', ...(facetOptions.value[key] || [])];
      return {
        key,
        label: facetLabel(key),
        active: active.value[key],
        options,
        open: Boolean(openRows.value[key])
      };
    })
    .filter((row) => row.options.length > 2)
);

const hasActiveFacet = computed(() => props.facets.some((key) => active.value[key] && active.value[key] !== '全部'));
const quickFacetRows = computed(() => facetRows.value
  .filter((row) => quickFacetKeys.value.includes(row.key))
  .sort((a, b) => quickFacetKeys.value.indexOf(a.key) - quickFacetKeys.value.indexOf(b.key)));
// 「更多筛选」只在确有剩余维度时出现，避免空弹窗（物品页 usage 无数据的历史问题）
const hasMoreFacets = computed(() => facetRows.value.some((row) => !quickFacetKeys.value.includes(row.key)));
const sheetFacetRows = computed(() => sheetMode.value === 'more'
  ? facetRows.value.filter((row) => !quickFacetKeys.value.includes(row.key))
  : facetRows.value.filter((row) => row.key === sheetMode.value));
const moreActiveCount = computed(() => props.facets.filter((key) => !quickFacetKeys.value.includes(key) && active.value[key] && active.value[key] !== '全部').length);
// P2：已选条件回显（I3）——供筛选栏下方的 chips 使用，单个移除 + 一键清空
const activeFacets = computed(() => facetRows.value
  .filter((row) => row.active && row.active !== '全部')
  .map((row) => ({ key: row.key, label: row.label, value: row.active })));
// P2：类别弹层两级分组（I2）——子类按大组（探索/养成/家园/其他）归组展示
const categoryKeyword = ref('');
const categoryCounts = computed(() => {
  const counts = {};
  items.value
    .filter((item) => props.type !== 'item' || active.value.kind === '全部' || item.kind === active.value.kind)
    .forEach((item) => {
      const labels = (item.categories && item.categories.length ? item.categories : [item.category])
        .flatMap((cat) => String(cat || '').split(/[、,，]/).map((part) => part.trim()).filter(Boolean));
      [...new Set(labels)].forEach((label) => { counts[label] = (counts[label] || 0) + 1; });
    });
  return counts;
});
const categoryTotalCount = computed(() => items.value.filter((item) => props.type !== 'item' || active.value.kind === '全部' || item.kind === active.value.kind).length);
const categoryKindGroups = computed(() => {
  const row = facetRows.value.find((row) => row.key === 'category');
  if (!row) return [];
  const groups = ITEM_KIND_META.order.map((key) => ({ key, color: ITEM_KIND_META.colors[key] || '#8a93a8', options: [] }));
  const byKey = new Map(groups.map((group) => [group.key, group]));
  row.options.filter((option) => option !== '全部').forEach((option) => {
    if (categoryKeyword.value && !option.toLowerCase().includes(categoryKeyword.value.trim().toLowerCase())) return;
    const count = categoryCounts.value[option] || 0;
    if (props.type === 'item' && !count) return;
    const groupKey = props.type === 'item' && active.value.kind !== '全部' ? active.value.kind : itemKindOf(option);
    (byKey.get(groupKey) || byKey.get('其他')).options.push({ label: option, count });
  });
  return groups
    .filter((group) => props.type !== 'item' || active.value.kind === '全部' || group.key === active.value.kind)
    .filter((group) => group.options.length);
});
// P2：稀有度选项图形化（U1）——1~5 星渲染对应数量的菱形
function optionLabel(key, option) {
  if (key === 'rarity') {
    const stars = parseInt(option, 10);
    if (Number.isFinite(stars) && stars > 0) return '★'.repeat(Math.min(stars, 5)) + ' ' + option;
  }
  return option;
}
// 卡片元信息星形：按星级渲染金色五角星（对齐竞品，省去“N星”文字）
function starCount(rarity) {
  return starsOf(rarity);
}
function diasGlyph(option) {
  return '★'.repeat(Math.min(starsOf(option) || 1, 5));
}
const sheetTitle = computed(() => sheetMode.value === 'more'
  ? '更多筛选'
  : `选择${facetLabel(sheetMode.value) || '条件'}`);

const list = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (props.statusBar && onlyFav.value && !favMap.value[item.id]) return false;
    if (active.value.kind && active.value.kind !== '全部' && item.kind !== active.value.kind) return false;
    // 类别按多标签任一命中：选项已拆分去重，匹配时同样拆分组合值（“材料、食物作物”可被“材料”命中）
    if (active.value.category !== '全部') {
      const labels = (item.categories && item.categories.length ? item.categories : [item.category])
        .flatMap((cat) => String(cat || '').split(/[、,，]/))
        .map((part) => part.trim())
        .filter(Boolean);
      if (!labels.includes(active.value.category)) return false;
    }
    if (active.value.suit && active.value.suit !== '全部' && (item.suit || '无套装') !== active.value.suit) return false;
    if (active.value.slot && active.value.slot !== '全部' && item.slot !== active.value.slot) return false;
    if (active.value.profession && active.value.profession !== '全部' && item.profession !== active.value.profession) return false;
    if (active.value.area && active.value.area !== '全部' && item.area !== active.value.area) return false;
    if (active.value.rarity !== '全部' && item.rarity !== active.value.rarity) return false;
    if (active.value.tags !== '全部' && (item.tags || []).indexOf(active.value.tags) < 0) return false;
    if (active.value.usage !== '全部' && (item.usage || []).indexOf(active.value.usage) < 0) return false;
    if (kw) {
      const haystack = SEARCH_FIELDS.map((field) => item[field])
        .concat(item.tags || [], (item.fields || []).map((field) => `${field.label}${field.value}`))
        .join(' ')
        .toLowerCase();
      if (haystack.indexOf(kw) < 0) return false;
    }
    return true;
  });
});

// 排序：默认（采集顺序）/ 稀有度（兼容 N星）/ 星级（仅 fields 星数且 rarity 非星级时保留）
const RARITY_ORDER = ['UR', 'SSR', 'SR', 'R', '五星', '四星', '三星', '二星', '一星', '未知'];
const CN_STAR = { '5星': '五星', '4星': '四星', '3星': '三星', '2星': '二星', '1星': '一星' };
const sortKey = ref('default');
const sortOptions = computed(() => {
  const hasRarity = list.value.some((item) => item.rarity);
  const digitStar = list.value.some((item) => /\d星/.test(item.rarity || ''));
  const hasStarField = list.value.some((item) => (item.fields || []).some((f) => f.label === '星数'));
  const opts = [{ key: 'default', label: '默认' }];
  if (hasRarity) opts.push({ key: 'rarity', label: digitStar ? '星级' : '稀有度' });
  if (hasStarField && !digitStar) opts.push({ key: 'star', label: '星级' });
  return opts;
});
const starOf = (item) => {
  const m = (item.rarity || '').match(/(\d)星/);
  if (m) return parseInt(m[1], 10);
  const f = (item.fields || []).filter((x) => x.label === '星数')[0];
  return f ? parseInt(f.value, 10) || 0 : 0;
};
const rarityRank = (item) => {
  const raw = String(item.rarity || '');
  const idx = RARITY_ORDER.indexOf(CN_STAR[raw] || raw);
  if (idx >= 0) return RARITY_ORDER.length - idx;
  // 副本 rarity 形如 Lv.N：稀有度排序即推荐等级降序
  const level = /Lv\.?\s*(\d+)/i.exec(raw);
  if (level) return parseInt(level[1], 10);
  return starOf(item);
};
const sortedList = computed(() => {
  const arr = list.value.slice();
  if (sortKey.value === 'rarity') arr.sort((a, b) => rarityRank(b) - rarityRank(a));
  if (sortKey.value === 'star') arr.sort((a, b) => starOf(b) - starOf(a));
  return arr;
});
const visibleList = computed(() => sortedList.value.slice(0, visibleCount.value));

function bump(map, value) {
  if (!value) return;
  map.set(value, (map.get(value) || 0) + 1);
}

function hexTint(hex) {
  const value = String(hex || '').replace('#', '');
  if (value.length !== 6) return 'rgba(47,107,255,0.09)';
  const num = parseInt(value, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, 0.1)`;
}

function badgeText(item) {
  const uncategorized = !item.category || item.category === '未分类';
  if (props.badge === 'rarity') return item.rarity || (uncategorized ? (item.tags && item.tags[0]) || '—' : item.category);
  if (props.badge === 'tag') return (item.tags && item.tags[0]) || (uncategorized ? '—' : item.category);
  if (uncategorized) return (item.tags && item.tags[0]) || item.rarity || '—';
  // 组合类别（如「奇波回响、奇波回响素材」）在三列卡只取首段，避免角标被拉长
  if (props.compactBadge && props.columns === 3) return String(item.category).split(/[、,，]/)[0].trim().slice(0, 5);
  return item.category;
}

// 采集数据的“未分类 · R · 攻击”式摘要在界面上弱化“未分类”前缀
function cleanSummary(item) {
  return String(item.summary || '').replace(/^(未分类|其他)\s*·\s*/, '') || item.desc || '暂无描述';
}

function toggleFacet(key) {
  openRows.value = Object.assign({}, openRows.value, { [key]: !openRows.value[key] });
}

function setFacet(key, option) {
  const next = Object.assign({}, active.value, { [key]: option });
  if (props.type === 'item' && key === 'kind' && option !== '全部' && next.category !== '全部' && !items.value.some((item) => item.kind === option && (item.categories || [item.category]).some((value) => String(value || '').split(/[、,，]/).map((part) => part.trim()).includes(next.category)))) {
    next.category = '全部';
    uni.showToast({ title: '类别已重置', icon: 'none' });
  }
  active.value = next;
  openRows.value = Object.assign({}, openRows.value, { [key]: false });
  if (props.visualMode && sheetMode.value !== 'more') sheetOpen.value = false;
}

// 打开物品页的分组筛选面板。
function openFacetSheet(mode) {
  sheetMode.value = mode;
  if (mode === 'category') categoryKeyword.value = '';
  sheetOpen.value = true;
}

// 只重置当前筛选面板中展示的条件。
function resetSheetFilters() {
  const next = { ...active.value };
  sheetFacetRows.value.forEach((row) => { next[row.key] = '全部'; });
  active.value = next;
  categoryKeyword.value = '';
}

function resetFilters() {
  keyword.value = '';
  categoryKeyword.value = '';
  active.value = { kind: '全部', category: '全部', suit: '全部', slot: '全部', profession: '全部', rarity: '全部', tags: '全部', usage: '全部' };
  openRows.value = {};
}

// 更新类别抽屉内的本地搜索词，不改变已选类别。
function onCategoryKeywordInput(event) {
  categoryKeyword.value = event.detail.value || '';
}

function onKeywordInput(event) {
  keyword.value = event.detail.value;
}

function onKeywordConfirm() {
  keyword.value = keyword.value.trim();
}

function goDetail(item) {
  const path = props.detailPath || `pages/${props.type}/detail`;
  uni.navigateTo({ url: `${path}?id=${item.id}` });
}

function reload() {
  catalog.value = getCatalog(props.type).data || { items: [], notice: '' };
  if (props.statusBar) refreshStatus();
}

reload();
let unsubscribe = onCatalogUpdate(reload);
</script>

<style>
.cl-hero {
  position: relative;
  overflow: hidden;
  border-radius: var(--radius-lg);
  padding: 30rpx 32rpx;
  margin-bottom: 20rpx;
  color: #ffffff;
  box-shadow: 0 12rpx 30rpx rgba(31, 61, 158, 0.25);
}

.cl-hero__dots {
  position: absolute;
  inset: 0;
  opacity: 0.25;
  background-image: radial-gradient(rgba(255, 255, 255, 0.85) 1.5rpx, transparent 1.5rpx);
  background-size: 22rpx 22rpx;
}

.cl-hero__body {
  position: relative;
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.cl-hero__icon {
  width: 76rpx;
  height: 76rpx;
  filter: drop-shadow(0 4rpx 10rpx rgba(10, 14, 38, 0.25));
}

.cl-hero__title {
  display: block;
  font-size: 34rpx;
  font-weight: 800;
  text-shadow: 0 2rpx 10rpx rgba(10, 14, 38, 0.3);
}

.cl-hero__sub {
  display: block;
  margin-top: 6rpx;
  font-size: 23rpx;
  opacity: 0.9;
}

.cl-search {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 14rpx 20rpx;
  border-radius: 40rpx;
  background: var(--soft);
}

.cl-search__icon {
  color: var(--ink-3);
  font-size: 32rpx;
}

.cl-search__input {
  flex: 1;
  font-size: 26rpx;
  color: var(--ink);
}

.cl-search__ph {
  color: var(--ink-3);
}

.cl-search__clear {
  width: 40rpx;
  height: 40rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--soft);
  color: var(--ink-2);
  font-size: 26rpx;
}

.facets {
  max-height: 1200rpx;
}

.facet-row {
  margin-top: 12rpx;
  border-radius: 16rpx;
  background: var(--soft);
  overflow: hidden;
}

.facet-row__head {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 18rpx 20rpx;
}

.facet-row__label {
  font-size: 25rpx;
  color: var(--ink);
  font-weight: 600;
}

.facet-row__value {
  flex: 1;
  font-size: 23rpx;
  color: var(--ink-3);
  text-align: right;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.facet-row__arrow {
  color: var(--ink-3);
  font-size: 28rpx;
  transform: rotate(90deg);
  transition: transform 0.2s ease;
}

.facet-row__arrow--open {
  transform: rotate(-90deg);
}

.facet-row__body {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  padding: 6rpx 20rpx 20rpx;
}


.sort-row {
  display: flex;
  gap: 10rpx;
}

.sort-chip {
  padding: 18rpx 20rpx;
  line-height: 1;
  border-radius: 999rpx;
  background: var(--soft);
  color: var(--ink-2);
  font-size: 22rpx;
}

.sort-chip--on {
  background: var(--cl-accent, var(--brand));
  color: #fff;
}

.mini-tag {
  padding: 2rpx 12rpx;
  border-radius: 8rpx;
  background: var(--cl-accent-soft, var(--brand-soft));
  color: var(--cl-accent-deep, var(--brand-deep));
  font-size: 20rpx;
}

.mini-tag--warn {
  background: var(--warn-soft);
  color: var(--warn-ink);
}

.entry-card__arrow {
  color: var(--ink-3);
  font-size: 32rpx;
  align-self: center;
}

.entry-card__img {
  flex: none;
  width: 76rpx;
  height: 76rpx;
  border-radius: 22rpx;
  background: var(--soft);
}

.entry-card__figure {
  position: relative;
  flex: none;
  width: 76rpx;
  height: 76rpx;
  border-radius: 22rpx;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1rpx solid transparent;
}
.entry-card__figure .entry-card__img {
  width: 100%;
  height: 100%;
  background: transparent;
}
.entry-card__suit-tag {
  flex: none;
  max-width: 180rpx;
  padding: 0 12rpx;
  border-radius: 999rpx;
  background: var(--cl-accent-soft, var(--brand-soft, #eaf0ff));
  color: var(--cl-accent-deep, var(--brand-deep, #1f3d9e));
  font-size: 19rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* ===== P2：稀有度整宽行卡（方案A）+ 套装双列网格（方案B） ===== */
.cl-sheet-rar {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin: 0 16rpx 10rpx;
  padding: 16rpx 20rpx;
  border-radius: 14rpx;
  background: var(--soft);
  border: 2rpx solid transparent;
}
.cl-sheet-rar--on {
  border-color: currentColor;
  font-weight: 800;
}
.cl-sheet-rar__dias {
  letter-spacing: 2rpx;
  font-size: 22rpx;
}
.cl-sheet-rar__name {
  color: var(--ink);
  font-size: 24rpx;
  font-weight: 700;
}
.cl-sheet-rar__check {
  margin-left: auto;
  font-size: 24rpx;
  font-weight: 800;
}
.cl-catalog-sheet__options--col2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10rpx;
  padding: 0 16rpx 16rpx;
}
.cl-catalog-sheet__options--col2 .cl-catalog-sheet__option {
  justify-content: flex-start;
  text-align: left;
}

.cl-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16rpx;
  padding: 90rpx 0 40rpx;
}

.cl-empty__icon {
  width: 110rpx;
  height: 110rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--soft);
  color: var(--ink-3);
  font-size: 52rpx;
}

.cl-empty__text {
  color: var(--ink-3);
  font-size: 25rpx;
}

.entry-card--hover {
  transform: scale(0.98);
}

.entry-card {
  transition: transform 0.16s ease;
}

.cl-more {
  margin: 24rpx 0 8rpx;
  padding: 20rpx 0;
  text-align: center;
  border-radius: 40rpx;
  border: 1rpx solid var(--line);
  background: var(--card-bg);
  color: var(--cl-accent, var(--brand));
  font-size: 25rpx;
  transition: transform 0.16s ease;
}

.cl-more--hover {
  transform: scale(0.98);
}

.cl-more--end {
  border: none;
  background: transparent;
  color: var(--ink-3);
  font-size: 22rpx;
}

.cl-empty__reset {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 64rpx;
  margin-top: 6rpx;
  padding: 0 44rpx;
  border-radius: 32rpx;
  background: var(--cl-accent, var(--brand));
  color: #ffffff;
  font-size: 24rpx;
  transition: transform 0.16s ease;
}

.cl-empty__reset--hover {
  transform: scale(0.96);
}

.catalog-page--visual .cl-hero {
  padding: 20rpx 28rpx;
  margin-bottom: 12rpx;
  box-shadow: 0 8rpx 22rpx rgba(31, 61, 158, 0.18);
}

.catalog-page--visual .cl-hero__icon {
  width: 60rpx;
  height: 60rpx;
}

.catalog-page--visual .cl-hero__title {
  font-size: 30rpx;
}

.catalog-page--visual .cl-hero__sub {
  margin-top: 2rpx;
  font-size: 22rpx;
}

.catalog-page--visual .filter-bar {
  padding: 10rpx 18rpx;
  margin-bottom: 12rpx;
}

.catalog-page--visual .cl-search {
  min-height: 40px;
  box-sizing: border-box;
  padding: 0 20rpx;
}

.cl-compact-filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8rpx;
  margin-top: 10rpx;
}

.cl-compact-filter {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  min-width: 0;
  min-height: 40px;
  padding: 0 12rpx;
  box-sizing: border-box;
  border-radius: 20px;
  background: var(--soft);
  color: var(--ink-2);
  font-size: 22rpx;
}

.cl-compact-filter--on {
  background: var(--cl-accent-soft, var(--brand-soft));
  color: var(--cl-accent-deep, var(--brand-deep));
  font-weight: 600;
}

.cl-compact-filter__label,
.cl-compact-filter__value {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.cl-compact-filter__value {
  flex: 1;
  text-align: right;
}

.cl-compact-filter__arrow {
  flex: none;
  font-size: 24rpx;
}

.cl-compact-filter--more {
  padding: 0 18rpx;
  white-space: nowrap;
  grid-column: 1 / -1;
}

.cl-compact-filter__count {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 28rpx;
  height: 28rpx;
  padding: 0 6rpx;
  box-sizing: border-box;
  border-radius: 14rpx;
  background: var(--cl-accent, var(--brand));
  color: #ffffff;
  font-size: 18rpx;
}

/* 无剩余维度时三触发器等宽平铺（更多筛选隐藏后不留空列） */
.cl-compact-filters--flat {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.catalog-page--visual .list-head {
  padding-bottom: 12rpx;
}

.catalog-page--visual .entry-card__img,
.catalog-page--visual .entry-card__badge {
  width: 100%;
  height: 250rpx;
  box-sizing: border-box;
  padding: 14rpx;
  background: var(--soft);
}

.catalog-page--visual .entry-card__body {
  padding: 14rpx 16rpx 18rpx;
}

.catalog-page--visual .entry-card__title {
  align-items: flex-start;
  gap: 8rpx;
  min-height: 72rpx;
  padding-right: 0;
  font-size: 27rpx;
  line-height: 1.35;
}

.catalog-page--visual .entry-card__desc {
  min-height: 38rpx;
  margin-top: 6rpx;
  font-size: 22rpx;
}

/* 三列紧凑竖卡（columns=3）：竞品对齐，保留蓝色主题；desc/chips/箭头收起，元信息行替代稀有度角标 */
.catalog-page--c3 .entry-list {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12rpx;
}
/* hero 与命中数在 c3 收起（用户要求：更快看到列表） */
.catalog-page--c3 .cl-hero,
.catalog-page--c3 .list-head > text:first-child {
  display: block;
}
.catalog-page--c3 .list-head {
  justify-content: flex-end;
  padding-bottom: 8rpx;
}
.catalog-page--c3 .entry-card {
  border: 2rpx solid var(--line);
  border-radius: 12rpx;
  overflow: hidden;
}
.catalog-page--c3 .entry-card__img,
.catalog-page--c3 .entry-card__badge {
  width: 100%;
  height: 190rpx;
  padding: 20rpx;
  border-radius: 12rpx;
  box-sizing: border-box;
}
/* c3 模式下 figure 包裹层放开尺寸（描边由卡片承担，图标区 tint 底由内联样式接管） */
.catalog-page--c3 .entry-card__figure {
  width: 100%;
  height: auto;
  border: none;
  border-left: none;
  border-right: none;
  border-top: none;
  border-radius: 0;
}
.catalog-page--c3 .entry-card__body {
  padding: 10rpx 10rpx 14rpx;
}
.catalog-page--c3 .entry-card__title {
  justify-content: center;
  min-height: 0;
  gap: 6rpx;
  font-size: 26rpx;
  line-height: 1.25;
}
.catalog-page--c3 .entry-card__title > text:first-child {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.catalog-page--c3 .entry-card__title .mini-tag {
  display: none;
}
.catalog-page--c3 .entry-card__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8rpx;
  margin-top: 10rpx;
  min-width: 0;
  color: var(--ink-2);
  font-size: 20rpx;
}
.catalog-page--c3 .entry-card__meta-kind {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.catalog-page--c3 .entry-card__stars {
  display: inline-flex;
  align-items: center;
  flex: none;
}
.entry-card__stars--meta {
  margin-left: auto;
}
.entry-card__star-img {
  width: 22rpx;
  height: 24rpx;
  flex: none;
  margin-left: -6rpx;
}
.entry-card__star-img:first-child {
  margin-left: 0;
}
.entry-card__meta-stars {
  flex: none;
  color: #ffb02e;
  font-size: 20rpx;
  letter-spacing: 2rpx;
}
.catalog-page--c3 .entry-card__desc,
.catalog-page--c3 .entry-card .chip-row,
.catalog-page--c3 .entry-card__arrow {
  display: none;
}
/* hero 减高：更快看到列表 */
.catalog-page--c3 .cl-hero {
  padding: 12rpx 24rpx;
  margin-bottom: 8rpx;
}
.catalog-page--c3 .cl-hero__icon {
  width: 52rpx;
  height: 52rpx;
}
.catalog-page--c3 .cl-hero__title {
  font-size: 28rpx;
}
.catalog-page--c3 .cl-hero__sub {
  margin-top: 2rpx;
  font-size: 20rpx;
}

/* 单列横卡（columns=1）：地区阵营这类条目少、文案长的图鉴，一行一条，图区收敛为方徽记 */
.catalog-page--c1 .entry-list {
  grid-template-columns: 1fr;
}
.catalog-page--c1 .entry-card {
  flex-direction: row;
  align-items: center;
  gap: 20rpx;
  padding: 24rpx 22rpx;
}
.catalog-page--c1 .entry-card__figure {
  width: 128rpx;
  height: 128rpx;
  border-radius: 26rpx;
}
.catalog-page--c1 .entry-card__img,
.catalog-page--c1 .entry-card__badge {
  width: 100%;
  height: 100%;
  padding: 0;
  border-radius: 26rpx;
}
.catalog-page--c1 .entry-card__body {
  padding: 0;
}
.catalog-page--c1 .entry-card__desc {
  -webkit-line-clamp: 2;
  margin: 8rpx 0 0;
}
.catalog-page--c1 .entry-card__arrow {
  display: block;
}

.cl-catalog-sheet-mask {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: flex-end;
  background: rgba(16, 22, 38, 0.42);
}

.cl-catalog-sheet-backdrop {
  position: absolute;
  inset: 0;
}

.cl-catalog-sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 76vh;
  padding: 20rpx 24rpx 0;
  box-sizing: border-box;
  border-radius: 24rpx 24rpx 0 0;
  overflow: hidden;
  background: var(--card-bg);
}

.cl-catalog-sheet__head,
.cl-catalog-sheet__group-head,
.cl-catalog-sheet__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cl-catalog-sheet__head {
  flex: none;
  padding-bottom: 16rpx;
}

.cl-catalog-sheet__title,
.cl-catalog-sheet__hint {
  display: block;
}

.cl-catalog-sheet__title {
  color: var(--ink);
  font-size: 30rpx;
  font-weight: 600;
}

.cl-catalog-sheet__hint,
.cl-catalog-sheet__current {
  margin-top: 4rpx;
  color: var(--ink-2);
  font-size: 22rpx;
}

.cl-catalog-sheet__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  color: var(--ink-3);
  font-size: 40rpx;
}

.cl-category-search {
  display: flex;
  align-items: center;
  min-height: 44px;
  margin: 14rpx 0 4rpx;
  padding: 0 18rpx;
  border: 1rpx solid var(--line);
  border-radius: 22px;
  background: var(--surface-3);
}

.cl-category-search__input {
  flex: 1;
  min-width: 0;
  height: 44px;
  color: var(--ink);
  font-size: 24rpx;
}

.cl-category-search__clear {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  color: var(--ink-3);
  font-size: 32rpx;
}

.cl-catalog-sheet__body {
  flex: 1;
  min-height: 0;
  /* 普通 view + overflow-y：跨端稳定的内部滚动（uni H5 scroll-view 在此场景不裁剪内容） */
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.cl-catalog-sheet__group {
  padding: 8rpx 0 26rpx;
}

.cl-catalog-sheet__label {
  color: var(--ink);
  font-size: 25rpx;
  font-weight: 600;
}

.cl-catalog-sheet__options {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
  margin-top: 14rpx;
}

.cl-catalog-sheet__option {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  min-height: 44px;
  padding: 0 24rpx;
  box-sizing: border-box;
  border: 1rpx solid var(--line);
  border-radius: 22px;
  background: var(--soft);
  color: var(--ink-2);
  font-size: 24rpx;
}

.cl-catalog-sheet__option-count {
  margin-left: auto;
  color: var(--ink-3);
  font-size: 20rpx;
  font-variant-numeric: tabular-nums;
}

.cl-category-empty {
  padding: 32rpx 0;
  color: var(--ink-3);
  font-size: 23rpx;
  text-align: center;
}

.cl-catalog-sheet__option--on {
  border-color: var(--cl-accent, var(--brand));
  background: var(--cl-accent, var(--brand));
  color: #ffffff;
  font-weight: 600;
}

/* ===== P2：类别两级分组 + 已选条件回显 ===== */
.cl-catalog-sheet__kind { margin-top: 16rpx; }
.cl-catalog-sheet__kind-head { display: flex; align-items: center; gap: 10rpx; padding: 8rpx 4rpx; }
.cl-catalog-sheet__kind-dot { width: 14rpx; height: 14rpx; border-radius: 50%; }
.cl-catalog-sheet__kind-name { color: var(--ink-2); font-size: 22rpx; font-weight: 700; }
.cl-active-facets { display: flex; flex-wrap: wrap; gap: 10rpx; margin: 12rpx 4rpx 0; }
.cl-active-facet {
  display: inline-flex; align-items: center; gap: 8rpx;
  padding: 6rpx 16rpx;
  border: 1rpx solid var(--cl-accent, var(--brand, #2f6bff));
  border-radius: 999rpx;
  background: var(--cl-accent-soft, var(--brand-soft, rgba(47, 107, 255, 0.08)));
  color: var(--cl-accent-deep, var(--brand-deep, #2f4dd0));
  font-size: 21rpx;
}
.cl-active-facet__label { color: var(--ink-3); font-size: 20rpx; }
.cl-active-facet__value { font-weight: 600; }
.cl-active-facet__x { color: var(--ink-3); font-size: 24rpx; line-height: 1; }
.cl-active-facet--clear { border-style: dashed; color: var(--ink-2); background: transparent; }

/* 实底操作栏：盖住弹窗内任何溢出内容，收口干净 */
.cl-catalog-sheet__foot {
  flex: none;
  gap: 16rpx;
  margin: 12rpx -24rpx 0;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  border-top: 1rpx solid var(--line);
  background: var(--card-bg);
}

.cl-catalog-sheet__reset,
.cl-catalog-sheet__done {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  border-radius: 22px;
  font-size: 26rpx;
}

.cl-catalog-sheet__reset {
  flex: 0 0 30%;
  background: var(--soft);
  color: var(--ink-2);
}

.cl-catalog-sheet__done {
  flex: 1;
  background: var(--cl-accent, var(--brand));
  color: #ffffff;
  font-weight: 600;
}

/* ===== 状态栏与卡片状态角标（statusBar 页面专用，对齐奇波列表页） ===== */
.cl-status-row {
  display: flex;
  align-items: center;
  gap: 8rpx;
  padding: 0 4rpx 12rpx;
}
.cl-status-row__count {
  flex: 1;
  min-width: 0;
  color: var(--ink);
  font-size: 24rpx;
  font-weight: 600;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cl-stat-chip {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6rpx;
  min-height: 40px;
  padding: 0 14rpx;
  box-sizing: border-box;
  border: 1rpx solid var(--line);
  border-radius: 20px;
  font-size: 21rpx;
}
.cl-stat-chip--fav { background: var(--reward-soft); color: var(--reward); }
.cl-stat-chip--on { border-color: transparent; color: #ffffff; font-weight: 600; }
.cl-stat-chip--fav.cl-stat-chip--on { background: var(--accent-gold); }
.cl-stat-chip__num { font-weight: 700; font-variant-numeric: tabular-nums; }
.cl-stat-icon--star {
  flex: none;
  width: 26rpx;
  height: 26rpx;
  background: var(--accent-gold);
  clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
}
.cl-stat-chip--on .cl-stat-icon--star { background: var(--card-bg); }
.entry-card__states {
  position: absolute;
  top: 10rpx;
  right: 10rpx;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 0;
}
.entry-card__fav {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
}
.entry-card__fav::after {
  content: "";
  position: absolute;
  inset: 5px;
  background: var(--ink-3);
  opacity: 0.6;
  clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
}
.entry-card__fav--on::after { background: var(--accent-gold); opacity: 1; }
</style>

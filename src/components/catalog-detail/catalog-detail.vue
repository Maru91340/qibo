<template>
  <view class="page" :class="{ 'theme-dark': isDark }">
    <template v-if="item">
      <view class="head hero">
        <view class="hero__inner">
          <view class="head__top">
            <image
              v-if="detailSrc"
              class="head__img"
              :src="detailSrc"
              mode="aspectFit"
              @error="onDetailError"
              @tap="preview(detailSrc)"
            />
            <view v-else class="head__dot head__dot--fallback" :style="{ background: accent, color: '#fff' }" hover-class="tap-hover" @tap="onDetailRetry">
              <text class="head__dot__glyph">{{ (item.name || '?').slice(0, 1) }}</text>
              <text class="head__dot__retry">↻ 重试</text>
            </view>
            <view class="head__text">
              <view class="head__name">{{ item.name }}</view>
              <view class="head__sub">{{ subtitle }}</view>
            </view>
          </view>
          <view class="head__fav" hover-class="tap-hover" @tap="toggleFavState">
            {{ isFavNow ? '★ 已收藏' : '☆ 收藏' }}
          </view>
          <view class="head__tags">
            <text v-if="item.rarity" class="head__tag">{{ item.rarity }}</text>
            <text v-for="tag in item.tags" :key="tag" class="head__tag">{{ tag }}</text>
            <text v-if="!item.verified" class="head__tag">数据待补充</text>
          </view>
        </view>
      </view>

      <view v-if="item.summary" class="panel card">
        <view class="panel__title">概要</view>
        <view class="panel__desc">{{ item.summary }}</view>
      </view>

      <view v-if="item.fields && item.fields.length" class="panel card">
        <view class="panel__title">基础信息</view>
        <view v-for="field in item.fields" :key="field.label" class="kv__row">
          <text class="kv__key">{{ field.label }}</text>
          <text class="kv__value">{{ field.value }}</text>
        </view>
      </view>

      <view v-if="item.obtainedFrom && item.obtainedFrom.length" class="panel card">
        <view class="panel__title">获取途径</view>
        <view class="obtain-chips">
          <text v-for="(way, idx) in item.obtainedFrom" :key="idx" class="obtain-chips__item">{{ way }}</text>
        </view>
      </view>

      <!-- 制作来源：该产物由哪些建筑制作（反向索引自 building.products，点击跳建筑详情） -->
      <view v-if="madeBy.length" class="panel card">
        <view class="panel__title">制作来源</view>
        <view class="maker-chips">
          <view
            v-for="maker in madeBy"
            :key="maker.id"
            class="maker-chip"
            hover-class="maker-chip--hover"
            @tap="goMaker(maker.id)"
          >
            <image v-if="maker.icon" class="maker-chip__icon" :src="maker.icon" mode="aspectFit" lazy-load />
            <text v-else class="maker-chip__icon maker-chip__icon--glyph">{{ (maker.name || '?').slice(0, 1) }}</text>
            <text class="maker-chip__name">{{ maker.name }}</text>
            <text class="maker-chip__go">›</text>
          </view>
        </view>
      </view>

      <view v-if="item.desc && item.desc !== item.summary" class="panel card">
        <view class="panel__title">详情</view>
        <view class="panel__desc">{{ item.desc }}</view>
      </view>

      <view v-for="section in item.sections" :key="section.title" class="panel card">
        <view class="panel__title">{{ section.title }}</view>
        <view class="panel__desc">{{ section.text }}</view>
      </view>

      <view v-if="productList.length" class="panel card">
        <view class="panel__title">
          <text>该建筑可制作</text>
          <text class="related-count">{{ productList.length }} 项</text>
        </view>
        <view class="product-grid">
          <view
            v-for="product in productList"
            :key="product.name + product.time"
            class="product-card"
            hover-class="product-card--hover"
            @tap="goProduct(product)"
          >
            <image v-if="product.icon" class="product-card__img" :src="product.icon" mode="aspectFit" lazy-load />
            <view v-else class="product-card__glyph"><text>{{ (product.name || '?').slice(0, 1) }}</text></view>
            <text class="product-card__name">{{ product.name }}</text>
            <text v-if="product.tag || product.time" class="product-card__meta">{{ [product.tag, product.time].filter(Boolean).join(' · ') }}</text>
          </view>
        </view>
      </view>

      <view v-if="related.length" class="panel card">
        <view class="panel__title">
          <text>同类条目</text>
          <text class="related-count">{{ related.length }} 条</text>
        </view>
        <scroll-view scroll-x enable-flex class="related-row">
          <view
            v-for="rel in related"
            :key="rel.id"
            class="related-card"
            hover-class="related-card--hover"
            hover-stay-time="90"
            @tap="goRelated(rel.id)"
          >
            <image v-if="relatedSrc(rel)" class="related-card__img" :src="relatedSrc(rel)" mode="aspectFit" lazy-load @error="onRelatedError(rel)" />
            <view v-else class="related-card__glyph related-card__glyph--retry" hover-class="tap-hover" @tap.stop="onRelatedRetry(rel)">
              <text>{{ (rel.name || '?').slice(0, 1) }}</text>
              <text class="related-card__retry">↻</text>
            </view>
            <text class="related-card__name">{{ rel.name }}</text>
          </view>
        </scroll-view>
      </view>

      <view class="detail__foot">
        <view class="foot-btn" hover-class="tap-hover" @tap="goBack">返回列表</view>
      </view>
    </template>
    <view v-else class="cl-missing">
      <view class="cl-missing__icon">∅</view>
      <view class="cl-missing__text">未找到该条目，可能已被更新替换</view>
      <view class="cl-missing__back" hover-class="tap-hover" @tap="goBack">返回列表</view>
    </view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { computed, onUnmounted, ref, watch } from 'vue';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { pushRecent } from '@/utils/recent.js';
import { isFav, toggleFav } from '@/utils/favorites.js';
import { useImageSources } from '@/utils/image-source.js';
import { cloudDetailAsset, wikiProductAsset } from '@/data/site-images.js';
import { goDetail } from '@/utils/nav.js';

const props = defineProps({
  type: { type: String, required: true },
  id: { type: String, default: '' },
  listPath: { type: String, default: '' },
  subtitleFields: { type: Array, default: () => ['category', 'rarity'] },
  accent: { type: String, default: '#2f6bff' }
});

const catalog = ref({ items: [], notice: '' });
// 2.4/2.5：详情大图按 240px → 原宽度候选链取图，失败逐档降级到首字占位并可点按重试
const { srcOf, onError: nextImageSource, retry: retrySource, reset } = useImageSources();
// 地区阵营 icon 是 patchwiki 外链：微信端与列表页同规则映射 detail-assets 云目录，H5 原样热链
function detailIconOptions(value) {
  const options = { widths: [240, 120], legacyWidths: [240] };
  if (props.type === 'region' && value) options.fallback = cloudDetailAsset(value.icon);
  return options;
}
const detailSrc = computed(() =>
  item.value ? srcOf(item.value, props.type, 'icon', detailIconOptions(item.value)) : ''
);
function onDetailError() {
  nextImageSource(item.value, 'icon');
}
function onDetailRetry() {
  retrySource(item.value, 'icon');
}
function relatedSrc(rel) {
  return srcOf(rel, props.type, 'icon', { widths: [120], preferMapped: false });
}
function onRelatedError(rel) {
  nextImageSource(rel, 'icon');
}
function onRelatedRetry(rel) {
  retrySource(rel, 'icon');
}
watch(() => props.id, () => { reset(); });

const item = computed(() => (catalog.value.items || []).filter((entry) => entry.id === props.id)[0] || null);

// 收藏（本地）
const isFavNow = ref(false);
function refreshFav() {
  isFavNow.value = isFav(props.type, props.id);
}
function toggleFavState() {
  const it = item.value || {};
  const on = toggleFav({ type: props.type, id: props.id, name: it.name || '', icon: it.icon || '' });
  isFavNow.value = on;
  uni.showToast({ title: on ? '已收藏' : '已取消收藏', icon: 'none' });
}
const subtitle = computed(() =>
  props.subtitleFields
    .map((field) => item.value && item.value[field])
    .filter((value) => value && value !== '未分类')
    .join(' · ') || '图鉴条目'
);

// 「未分类」条目改用首个标签作徽章文案
const badgeText = computed(() => {
  if (!item.value) return '—';
  const category = item.value.category;
  if (category && category !== '未分类') return category.slice(0, 2);
  return (item.value.tags && item.value.tags[0]) || item.value.rarity || '条目';
});

function reload() {
  catalog.value = getCatalog(props.type).data || { items: [], notice: '' }
  // 最近浏览记录
  const it = (catalog.value.items || []).filter((entry) => entry.id === props.id)[0];
  if (it) pushRecent({ type: props.type, id: it.id, name: it.name, icon: it.icon || '' });;
}

function goBack() {
  const path = props.listPath || `pages/${props.type}/list`;
  uni.navigateBack({
    fail: () => uni.redirectTo({ url: `/${path}` })
  });
}

reload();
function preview(src) {
  if (!src) return;
  uni.previewImage({ urls: [src] });
}

const related = computed(() => {
  const it = item.value;
  if (!it || !it.category || it.category === '其他') return [];
  return (catalog.value.items || [])
    .filter((entry) => entry.id !== it.id && entry.category === it.category)
    .slice(0, 8);
});
function goRelated(rid) {
  goDetail(`/pages/${props.type}/detail?id=${rid}`);
}

// 家园建筑「该建筑可制作」：icon 优先取映射期内嵌值，缺失时按 itemId 从全量图鉴索引兜底；
// itemType 决定跳转路由（item/material/food/equipment/spirit/building），无 itemId（家园设施等
// 未入库产物）仅展示不可跳。索引懒构建一次，随组件实例销毁，不做云端增量刷新。
const PRODUCT_ROUTES = {
  item: 'pages/item/detail',
  material: 'pages/material/detail',
  food: 'pages/food/detail',
  equipment: 'pages/equipment/detail',
  spirit: 'pages/spirit/detail',
  building: 'pages/building/detail'
};
let productIndex = null;
function resolveProductIcon(itemId) {
  if (!itemId) return '';
  if (!productIndex) {
    productIndex = new Map();
    for (const type of Object.keys(PRODUCT_ROUTES)) {
      const payload = getCatalog(type).data;
      for (const entry of (payload && payload.items) || []) {
        if (entry.icon && !productIndex.has(entry.id)) productIndex.set(entry.id, entry.icon);
      }
    }
  }
  return productIndex.get(itemId) || '';
}
const productList = computed(() => {
  const it = item.value;
  if (!it || !Array.isArray(it.products) || !it.products.length) return [];
  return it.products.map((product) => ({
    ...product,
    // 关联图鉴条目的成品图标优先；无 itemId 的（家园设施/鞍具变体）用 products.icon 兜底
    icon: resolveProductIcon(product.itemId) || wikiProductAsset(product.icon)
  }));
});
function goProduct(product) {
  if (!product.itemId) return;
  const route = PRODUCT_ROUTES[product.itemType] || PRODUCT_ROUTES.item;
  // 建筑类 itemId 是 P2 切 CBT3 前的旧 BWIKI hash id（如 building-8fe87f7a9c），新目录 id
  // 已是 building-<数字编号>：按产物名称回查新目录，命中跳新 id，未命中回建筑列表页
  if (product.itemType === 'building') {
    const payload = getCatalog('building').data || { items: [] };
    const byName = (payload.items || []).find((entry) => entry.name === product.name);
    if (byName && byName.id) return goDetail(`/pages/building/detail?id=${byName.id}`);
    return goDetail('/pages/building/list');
  }
  goDetail(`/${route}?id=${product.itemId}`);
}

// 反查「制作来源」：该产物由哪些建筑/设施制作（building.products 含 itemId，建反向索引；
// 懒构建一次随组件实例销毁，与 resolveProductIcon 的 productIndex 同策略）。
let makerIndex = null;
function resolveMakers(itemId) {
  if (!itemId) return [];
  if (!makerIndex) {
    makerIndex = new Map();
    for (const entry of (getCatalog('building').data || {}).items || []) {
      for (const product of entry.products || []) {
        if (!product.itemId) continue;
        if (!makerIndex.has(product.itemId)) makerIndex.set(product.itemId, []);
        const list = makerIndex.get(product.itemId);
        if (!list.some((maker) => maker.id === entry.id)) list.push({ id: entry.id, name: entry.name, icon: entry.icon || '' });
      }
    }
  }
  return makerIndex.get(itemId) || [];
}
const madeBy = computed(() => {
  const it = item.value;
  if (!it || props.type === 'building') return [];
  return resolveMakers(it.id);
});
function goMaker(makerId) {
  goDetail(`/pages/building/detail?id=${makerId}`);
}

const unsubscribe = onCatalogUpdate(reload);
onUnmounted(unsubscribe);
</script>

<style>
.related-count {
  font-size: 22rpx;
  font-weight: 400;
  color: var(--ink-3);
}

.related-row {
  white-space: nowrap;
}

.related-card {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  width: 120rpx;
  margin-right: 18rpx;
  transition: transform 0.16s ease;
}

.related-card--hover {
  transform: scale(0.95);
}

.related-card__img {
  width: 96rpx;
  height: 96rpx;
  border-radius: 24rpx;
  background: var(--soft);
}

.related-card__glyph {
  width: 96rpx;
  height: 96rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 24rpx;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 34rpx;
  font-weight: 700;
}

.related-card__name {
  max-width: 116rpx;
  color: var(--ink);
  font-size: 22rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 家园建筑「该建筑可制作」网格：3 列小卡（图 96rpx + 名称 + 类型·耗时），同 related 视觉语言 */
.product-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20rpx 16rpx;
}

.product-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6rpx;
  min-width: 0;
  transition: transform 0.16s ease;
}

.product-card--hover {
  transform: scale(0.95);
}

.product-card__img {
  width: 96rpx;
  height: 96rpx;
  border-radius: 24rpx;
  background: var(--soft);
}

.product-card__glyph {
  width: 96rpx;
  height: 96rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 24rpx;
  background: var(--soft);
  color: var(--ink-2);
  font-size: 34rpx;
  font-weight: 700;
}

.product-card__name {
  max-width: 100%;
  color: var(--ink);
  font-size: 22rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.product-card__meta {
  max-width: 100%;
  color: var(--ink-3);
  font-size: 20rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.head__img {
  flex: none;
  width: 128rpx;
  height: 128rpx;
  border-radius: 32rpx;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 8rpx 20rpx rgba(10, 14, 38, 0.28);
}

/* 2.5 占位与详情大图同为 128rpx，避免图片失败时头部塌陷 */
.head__dot--fallback {
  position: relative;
  flex-direction: column;
  width: 128rpx;
  height: 128rpx;
  border-radius: 32rpx;
}

.head__dot__glyph {
  font-size: 48rpx;
  line-height: 1;
}

.head__dot__retry {
  margin-top: 8rpx;
  font-size: 18rpx;
  opacity: 0.85;
}

.related-card__glyph--retry {
  flex-direction: column;
}

.related-card__retry {
  font-size: 18rpx;
  opacity: 0.75;
}

.cl-missing {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18rpx;
  padding: 160rpx 0;
}

.cl-missing__icon {
  width: 120rpx;
  height: 120rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--soft);
  color: var(--ink-3);
  font-size: 56rpx;
}

.cl-missing__text {
  color: var(--ink-3);
  font-size: 26rpx;
}

.cl-missing__back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 64rpx;
  margin-top: 10rpx;
  padding: 0 48rpx;
  border-radius: 34rpx;
  background: var(--brand);
  color: #fff;
  font-size: 25rpx;
}

.foot-btn {
  padding: 20rpx 0;
  text-align: center;
  border-radius: 40rpx;
  border: 1rpx solid var(--line);
  color: var(--brand);
  font-size: 27rpx;
  background: var(--card-bg);
}

/* 制作来源：建筑 chip，点击跳建筑详情 */
.maker-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
  margin-top: 16rpx;
}
.maker-chip {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 10rpx 18rpx;
  border: 1rpx solid var(--line);
  border-radius: 999rpx;
  background: var(--card-bg, #fff);
}
.maker-chip--hover {
  transform: scale(0.97);
  opacity: 0.85;
}
.maker-chip__icon {
  width: 40rpx;
  height: 40rpx;
  border-radius: 50%;
  background: var(--soft, #f7f5ee);
}
.maker-chip__icon--glyph {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-2, #666);
  font-size: 22rpx;
}
.maker-chip__name {
  color: var(--ink);
  font-size: 24rpx;
  font-weight: 600;
}
.maker-chip__go {
  color: var(--ink-3, #98a);
  font-size: 26rpx;
}
</style>

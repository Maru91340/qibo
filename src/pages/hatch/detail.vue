<template>
  <view class="page hatch-detail" :class="{ 'theme-dark': isDark }">
    <!-- 顶部卡：蛋图标 + 名称/星级/chips + 一句话结论 + 右上角收藏 -->
    <!-- v-if="item"：首帧 attach 时 onLoad 未回填 id，item 为 null，直接渲染 item.name 会抛 TypeError -->
    <view v-if="item" class="ht-hero" :style="{ background: heroBg }">
      <view class="ht-hero__fav" hover-class="tap-hover" @tap="toggleFavState">{{ isFavNow ? '★' : '☆' }}</view>
      <view class="ht-hero__main">
        <view class="ht-hero__figure">
          <image v-if="heroIcon" class="ht-hero__img" :src="heroIcon" mode="aspectFit" @error="onHeroError" />
          <text v-else class="ht-hero__glyph">{{ (item.name || '?').slice(0, 1) }}</text>
        </view>
        <view class="ht-hero__meta">
          <view class="ht-hero__name">{{ item.name }}</view>
          <view class="ht-hero__stars">
            <text v-for="n in starCount" :key="n" class="ht-hero__star">★</text>
            <text class="ht-hero__star-num">{{ item.rarity }}</text>
          </view>
          <view class="ht-hero__chips">
            <text class="ht-hero__chip">{{ item.category }}</text>
            <text v-if="item.elementName" class="ht-hero__chip">{{ item.elementName === '未解析' ? '元素未解析' : item.elementName + '属性' }}</text>
            <text v-if="item.hatchTime" class="ht-hero__chip">孵化 {{ item.hatchTime }}</text>
            <text v-if="item.hatchCost" class="ht-hero__chip">{{ item.hatchCost }}</text>
          </view>
          <view class="ht-hero__outcome">{{ item.outcome || item.summary }}</view>
        </view>
      </view>
    </view>

    <!-- 区块：孵化结果（分档池 → 候选奇波概率条；候选点击跳奇波图鉴） -->
    <view v-if="item && item.branches && item.branches.length" class="panel card ht-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">孵化结果</text><text class="sec-head__en">HATCHING</text></view>
      <view v-for="branch in item.branches" :key="branch.key + '-' + branch.poolId" class="ht-branch">
        <view class="ht-branch__head">
          <text class="ht-branch__label">{{ branch.label || '孵化池' }}</text>
          <text class="ht-branch__pct">该池 {{ pctText(branch.percent) }}</text>
        </view>
        <view
          v-for="cand in branch.candidates"
          :key="branch.key + '-' + cand.id + '-' + cand.name"
          class="ht-cand"
          hover-class="tap-hover"
          @tap="goQibo(cand)"
        >
          <image v-if="candIcon(cand)" class="ht-cand__img" :src="candIcon(cand)" mode="aspectFit" lazy-load @error="onCandError(cand)" />
          <text v-else class="ht-cand__glyph">{{ (cand.name || '?').slice(0, 1) }}</text>
          <view class="ht-cand__body">
            <view class="ht-cand__name">{{ cand.name }}</view>
            <view class="ht-cand__bar"><view class="ht-cand__bar-fill" :style="{ width: barWidth(cand) }" /></view>
          </view>
          <view class="ht-cand__side">
            <text class="ht-cand__pct">{{ pctText(cand.percent) }}</text>
            <text class="ht-cand__go">›</text>
          </view>
        </view>
      </view>
      <view class="ht-note">点击候选奇波可查看图鉴详情。</view>
    </view>

    <!-- 区块：获取途径（掉落/兑换/投食/野外，promilia sources 原文） -->
    <view v-if="item && item.sources && item.sources.length" class="panel card ht-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">获取途径</text><text class="sec-head__en">SOURCES</text></view>
      <view v-for="(source, index) in item.sources" :key="index" class="ht-source">
        <view class="ht-source__head">
          <text class="ht-source__kind">{{ source.kind || '来源' }}</text>
          <text class="ht-source__title">{{ source.title }}</text>
        </view>
        <view v-if="source.desc" class="ht-source__desc">{{ source.desc }}</view>
      </view>
    </view>

    <!-- 区块：图鉴描述 -->
    <view class="panel card ht-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">图鉴描述</text><text class="sec-head__en">DESCRIPTION</text></view>
      <view v-if="item && item.summary" class="panel__desc panel__desc--first">{{ item.summary }}</view>
      <view v-if="descBody" class="ht-desc">{{ descBody }}</view>
    </view>

    <!-- 概率口径免责（promilia notice 原文 + 数据版本），展示在页脚 -->
    <view class="ht-legal">
      <text class="ht-legal__notice">{{ hatchNotice }}</text>
      <text v-if="dataSourceVersion" class="ht-legal__version">数据版本：{{ dataSourceVersion }}</text>
    </view>

    <!-- 固定底部半透明栏（返回列表） -->
    <view class="ht-bottombar">
      <view class="ht-bottombar__btn" hover-class="tap-hover" @tap="goBack">返回列表</view>
    </view>
  </view>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { useTheme } from '@/utils/theme.js';
import { isFav, toggleFav } from '@/utils/favorites.js';
import { useImageSources } from '@/utils/image-source.js';
import { goDetail } from '@/utils/nav.js';

const { isDark } = useTheme();
const id = ref('');
const isFavNow = ref(false);

// getCatalog 读本地存储、非响应式：云端同步事件到达时强制重读（微信端 egg 走云端下发，
// 首帧可能早于 prefetch 完成）
const catalogTick = ref(0);
const unsubscribeCatalog = onCatalogUpdate(() => { catalogTick.value += 1; });
onUnmounted(() => unsubscribeCatalog());
const catalogData = computed(() => {
  catalogTick.value;
  return getCatalog('egg').data || {};
});

const item = computed(() => (catalogData.value.items || []).filter((entry) => entry.id === id.value)[0] || null);
const starCount = computed(() => parseInt(item.value?.rarity, 10) || 0);

const { srcOf, onError: nextImageSource } = useImageSources();
const heroVariants = computed(() => [...new Set([srcOf(item.value, 'egg', 'icon')].filter(Boolean))]);
const heroStage = ref(0);
const heroIcon = computed(() => heroVariants.value[heroStage.value] || '');
const heroBg = 'linear-gradient(135deg, #e0553f 0%, rgba(255, 255, 255, 0.08) 130%)';
function onHeroError() { heroStage.value = Math.min(heroStage.value + 1, heroVariants.value.length); }
watch(id, () => { heroStage.value = 0; });

// 候选奇波 join qibo 目录（collect 端核对 100% 覆盖；缺失渲染首字占位、不可跳转）。
// 图标走 qiboWiki 既有候选链（promilia 直链 H5 可用，微信端经 useImageSources 云端解析降级）
function normName(value) { return String(value || '').replace(/[\s「」『』]+/g, '').toLowerCase(); }
const qiboByName = computed(() => {
  const map = new Map();
  ((getCatalog('qibo').data || {}).items || []).forEach((entry) => {
    if (entry.name && !map.has(normName(entry.name))) map.set(normName(entry.name), entry);
  });
  return map;
});
function qiboOf(name) { return qiboByName.value.get(normName(name)) || null; }
function candIcon(cand) {
  const entry = qiboOf(cand.name);
  return entry ? srcOf(entry, 'qiboWiki', 'icon', { fallback: entry.icon || '' }) : '';
}
function onCandError(cand) {
  const entry = qiboOf(cand.name);
  if (entry) nextImageSource(entry, 'icon');
}
function goQibo(cand) {
  const entry = qiboOf(cand.name);
  if (!entry) return;
  goDetail('/pkg-qibo/detail?id=' + entry.id);
}

// 描述拆分：body 首段与 summary 重复，去重后展示风味文案
const descBody = computed(() => {
  const raw = String(item.value?.desc || '');
  const summary = String(item.value?.summary || '').trim();
  return summary && raw.startsWith(summary) ? raw.slice(summary.length).trim() : raw;
});

const hatchNotice = computed(() => catalogData.value.notice || '');
const dataSourceVersion = computed(() => catalogData.value.version || '');

// 概率展示：去尾零（100 → 100%、16 → 16%、8.83 → 8.83%）
function pctText(value) {
  const num = Math.round((Number(value) || 0) * 100) / 100;
  return num.toFixed(2).replace(/\.?0+$/, '') + '%';
}
// 概率条宽度：以该蛋全部候选的最大概率为满格，避免保底蛋 100% 把随机池压成细线
function barWidth(cand) {
  const values = (item.value?.branches || []).flatMap((branch) => branch.candidates || []).map((row) => Number(row.percent) || 0);
  const max = Math.max(...values, 1);
  return Math.max(6, Math.round(((Number(cand.percent) || 0) / max) * 100)) + '%';
}

// 收藏（右上角图标态）
watch(item, (current) => { isFavNow.value = current ? isFav('egg', current.id) : false; }, { immediate: true });
function toggleFavState() {
  const current = item.value || {};
  isFavNow.value = toggleFav({ type: 'egg', id: current.id, name: current.name || '', icon: heroIcon.value });
  uni.showToast({ title: isFavNow.value ? '已收藏' : '已取消收藏', icon: 'none' });
}

function goBack() { uni.navigateBack(); }

onLoad((options) => { id.value = (options && options.id) || ''; });

onShareAppMessage(() => shareCard(
  item.value ? item.value.name + ' · 孵化查询' : '孵化查询',
  '/pages/hatch/detail?id=' + id.value,
  heroIcon.value
));
</script>

<style>
/* 版式语言与装备/材料详情同源（分区色条标题 + 顶卡 + 固定底栏） */
.hatch-detail { padding-bottom: 150rpx; }

.ht-hero {
  position: relative;
  padding: 20rpx 24rpx 18rpx;
  border-radius: var(--radius-lg);
  color: #fff;
}
.ht-hero__fav {
  position: absolute; top: 14rpx; right: 18rpx;
  width: 56rpx; height: 56rpx; line-height: 54rpx; text-align: center;
  border: 1rpx solid rgba(255, 255, 255, 0.55); border-radius: 50%;
  background: rgba(255, 255, 255, 0.14); color: #fff; font-size: 26rpx;
}
.ht-hero__main { display: flex; gap: 20rpx; align-items: center; }
.ht-hero__figure {
  position: relative; width: 176rpx; height: 176rpx; flex: none;
  border: 2rpx solid rgba(255, 255, 255, 0.4); border-radius: 20rpx;
  background: rgba(255, 255, 255, 0.16);
  display: flex; align-items: center; justify-content: center;
}
.ht-hero__img { width: 148rpx; height: 148rpx; }
.ht-hero__glyph { font-size: 60rpx; font-weight: 800; color: #fff; }
.ht-hero__meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10rpx; }
.ht-hero__name { font-size: 38rpx; font-weight: 600; overflow-wrap: anywhere; }
.ht-hero__stars { display: flex; align-items: center; gap: 2rpx; }
.ht-hero__star { color: #ffd76e; font-size: 26rpx; }
.ht-hero__star-num { margin-left: 6rpx; color: rgba(255, 255, 255, 0.85); font-size: 20rpx; }
.ht-hero__chips { display: flex; flex-wrap: wrap; gap: 8rpx; }
.ht-hero__chip { padding: 2rpx 16rpx; border-radius: 999rpx; background: rgba(255, 255, 255, 0.2); font-size: 20rpx; }
.ht-hero__outcome {
  padding: 10rpx 18rpx; border-radius: 12rpx;
  background: rgba(255, 255, 255, 0.14);
  font-size: 23rpx; font-weight: 700;
}

.ht-sec { margin-top: 16rpx; }
.sec-head { display: flex; align-items: baseline; gap: 12rpx; margin-bottom: 6rpx; }
.sec-head__bar { align-self: center; width: 8rpx; height: 30rpx; border-radius: 4rpx; background: #e0553f; }
.sec-head__cn { color: var(--ink); font-size: 29rpx; font-weight: 700; }
.sec-head__en { padding: 2rpx 14rpx; border-radius: 999rpx; background: rgba(224, 85, 63, 0.14); color: #c04232; font-size: 18rpx; font-weight: 600; letter-spacing: 2rpx; }

/* 分档池 */
.ht-branch { margin-top: 12rpx; }
.ht-branch__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8rpx; }
.ht-branch__label { color: var(--ink-2); font-size: 22rpx; font-weight: 700; }
.ht-branch__pct { color: var(--ink-3); font-size: 20rpx; }

/* 候选奇波行（图标 + 名称 + 概率条 + 百分比） */
.ht-cand {
  display: flex; align-items: center; gap: 16rpx;
  padding: 12rpx 16rpx; margin-bottom: 10rpx;
  border: 1rpx solid var(--line); border-radius: 14rpx; background: var(--soft);
}
.ht-cand__img { width: 88rpx; height: 88rpx; flex: none; border-radius: 12rpx; background: var(--soft); }
.ht-cand__glyph {
  width: 88rpx; height: 88rpx; flex: none; border-radius: 12rpx;
  display: flex; align-items: center; justify-content: center;
  background: var(--soft); color: var(--ink-2); font-size: 34rpx; font-weight: 800;
}
.ht-cand__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; }
.ht-cand__name { color: var(--ink); font-size: 24rpx; font-weight: 600; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ht-cand__bar { height: 14rpx; border-radius: 999rpx; background: rgba(224, 85, 63, 0.14); overflow: hidden; }
.ht-cand__bar-fill { height: 100%; border-radius: 999rpx; background: #e0553f; }
.ht-cand__side { flex: none; display: flex; align-items: center; gap: 8rpx; }
.ht-cand__pct { color: #c04232; font-size: 24rpx; font-weight: 700; font-variant-numeric: tabular-nums; }
.ht-cand__go { color: var(--ink-3); font-size: 26rpx; }
.ht-note { margin-top: 6rpx; color: var(--ink-3); font-size: 20rpx; }

/* 获取途径 */
.ht-source { padding: 12rpx 16rpx; margin-top: 10rpx; border-radius: 14rpx; background: var(--soft); }
.ht-source__head { display: flex; align-items: center; gap: 12rpx; }
.ht-source__kind {
  flex: none; padding: 2rpx 14rpx; border-radius: 999rpx;
  background: rgba(224, 85, 63, 0.14); color: #c04232;
  font-size: 20rpx; font-weight: 700;
}
.ht-source__title { color: var(--ink); font-size: 23rpx; font-weight: 600; }
.ht-source__desc { margin-top: 6rpx; color: var(--ink-2); font-size: 21rpx; line-height: 1.6; }

.ht-desc { color: var(--ink-2); font-size: 23rpx; line-height: 1.7; white-space: pre-wrap; }

/* 概率口径免责说明 */
.ht-legal { margin-top: 20rpx; padding: 0 8rpx; display: flex; flex-direction: column; gap: 8rpx; }
.ht-legal__notice { color: var(--ink-3); font-size: 20rpx; line-height: 1.6; }
.ht-legal__version { color: var(--ink-3); font-size: 20rpx; }

.ht-bottombar {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 20;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(10px);
  border-top: 1rpx solid var(--line);
}
.ht-bottombar__btn {
  min-height: 76rpx; border-radius: 999rpx;
  display: flex; align-items: center; justify-content: center;
  background: #e0553f; color: #fff; font-size: 26rpx; font-weight: 700;
}
.theme-dark .ht-bottombar { background: rgba(26, 34, 50, 0.85); }
.theme-dark .ht-cand__img, .theme-dark .ht-cand__glyph { background: var(--soft); }
</style>

<template>
  <view class="page" :class="{ 'theme-dark': isDark }">
    <view class="page-hero" :style="{ background: 'linear-gradient(132deg, #262c54 0%, #d9a514 58%, #7f5bff 100%)' }">
      <view class="page-hero__inner">
        <text class="page-hero__eyebrow">信息查询</text>
        <view class="page-hero__title">成就图鉴</view>
        <view class="page-hero__sub">按分类浏览成就与点数统计，点卡片标记完成进度。</view>
        <view class="page-hero__meta">
          <text class="page-hero__tag">已收录 355 项</text>
          <text class="page-hero__tag">点数实时汇总</text>
        </view>
      </view>
    </view>

    <!-- P0：进度卡（视觉焦点：大数字 + 百分比 + 进度条 + 隐藏已完成 toggle） -->
    <view class="prog-card">
      <view class="prog-num-row">
        <text class="prog-num">{{ doneCount }}</text>
        <text class="prog-total">/ {{ items.length }} 已完成</text>
        <text class="prog-pct">{{ donePercent }}%</text>
      </view>
      <view class="prog-track">
        <view class="prog-fill" :style="{ width: donePercentNum + '%', background: 'linear-gradient(90deg, #2fc48c, #4bd8ab)' }" />
      </view>
      <view class="prog-next">
        <text>再完成 {{ pendingCount }} 项达成 100%</text>
        <text class="prog-toggle" hover-class="tap-hover" @tap="hideDone = !hideDone">{{ hideDone ? '显示已完成' : '隐藏已完成' }}</text>
      </view>
    </view>

    <!-- 次级三格统计 -->
    <view class="stat3">
      <view class="cell"><view class="num">{{ categoryChips.length - 1 }}</view><view class="lbl">分类</view></view>
      <view class="cell"><view class="num">{{ totalPoints }}</view><view class="lbl">总点数</view></view>
      <view class="cell"><view class="num">{{ pendingCount }}</view><view class="lbl">待完成</view></view>
    </view>

    <view class="filter-bar card">
      <!-- P2：三态循环按钮（全部 → 未完成 → 已完成 → 全部） -->
      <view class="ac-viewmode" hover-class="tap-hover" @tap="cycleViewMode">
        <text class="ac-viewmode__icon">{{ viewModeIcon }}</text>
        <text class="ac-viewmode__label">{{ viewModeLabel }}</text>
      </view>
      <view class="ac-search">
        <text class="ac-search__icon">⌕</text>
        <input
          class="ac-search__input"
          :value="keyword"
          placeholder="搜成就名称、完成条件"
          confirm-type="search"
          placeholder-class="ac-search__ph"
          @input="keyword = $event.detail.value"
        />
      </view>
      <!-- P2：分类筛选 chips（带分类图标，云图临时链接） -->
      <view v-if="categoryChips.length" class="chip-row ac-cats">
        <view
          v-for="option in categoryChips"
          :key="option.key"
          class="facet-chip ac-cat-chip"
          :class="{ 'facet-chip--active': option.key === category }"
          hover-class="facet-chip--hover" hover-stay-time="90" @tap="category = option.key"
        >
          <image v-if="option.iconUrl" class="ac-cat-chip__icon" :src="option.iconUrl" mode="aspectFit" />
          <text>{{ option.name }}</text>
          <text class="facet-chip__count">{{ option.count }}</text>
        </view>
      </view>
    </view>

    <view class="list-head">
      <text>共 {{ list.length }} 条成就</text>
      <text class="text-muted">{{ category === '全部' ? '全部分类' : category }}</text>
    </view>

    <!-- P1：行卡平铺（分类图标 + 名称/档位/点数/已完成徽章 + 描述 + 标记完成） -->
    <view class="ach-rows">
      <view
        v-for="entry in list"
        :key="entry.id"
        class="ach-row"
        :class="{ 'ach-row--done': doneMap[entry.id] }"
      >
        <view class="ach-row__caticon">
          <image
            v-if="iconOf(categoryIconOf(entry))"
            class="ach-row__catimg"
            :src="iconOf(categoryIconOf(entry))"
            mode="aspectFit"
          />
          <text v-else class="ach-row__catglyph">{{ (entry.name || '?').slice(0, 1) }}</text>
        </view>
        <view class="ach-row__main">
          <view class="ach-row__name-row">
            <text class="ach-row__name">{{ entry.name }}</text>
            <text v-if="entry.tier" class="ach-row__tier">{{ entry.tier }}档</text>
            <text class="ach-row__pts">+{{ itemPoints(entry) }}</text>
          </view>
          <view class="ach-row__desc">{{ entry.desc }}</view>
          <view class="ach-row__foot">
            <text class="ach-row__cat">{{ entry.category }}</text>
            <view class="ach-row__donebtn" hover-class="tap-hover" @tap.stop="toggleDone(entry)">
              <view class="ac-done-circle" :class="{ 'ac-done-circle--on': doneMap[entry.id] }">
                <text v-if="doneMap[entry.id]" class="ac-done-circle__check">✓</text>
              </view>
              <text class="ach-row__donelabel">{{ doneMap[entry.id] ? '已完成' : '标记完成' }}</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <view v-if="!list.length" class="ac-empty">
      <view class="ac-empty__icon">{{ viewMode === 'done' ? '🎉' : '◌' }}</view>
      <view class="ac-empty__text">{{ viewMode === 'done' ? '还没有已完成的成就，标记后在这里集合' : '没有符合条件的成就，试试放宽筛选' }}</view>
    </view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { computed, ref, watch } from 'vue';
import { onShareAppMessage, onUnload } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { cloudDetailAsset } from '@/data/site-images.js';
import { resolveCloudFileURL } from '@/services/cloud.js';

const DONE_KEY = 'qbxzs:ach-done';
const DONE_COLOR = '#2fc48c';

const keyword = ref('');
const category = ref('全部');
const viewMode = ref('all'); // all → undone → done → all（三态循环）
const hideDone = ref(false);
const doneMap = ref(uni.getStorageSync(DONE_KEY) || {});
const catalog = ref({ items: [], notice: '', categories: [] });

// 分类元数据（图标文件名来自采集 JSON）
const categoryMeta = computed(() => {
  const list = catalog.value.categories || [];
  return new Map(list.map((c) => [c.name, c]));
});

function categoryIconOf(entry) {
  const meta = categoryMeta.value.get(entry.category);
  return meta ? meta.icon : '';
}

// 跨账号云存储 fileID → https 临时链接（缓存，同 image-source.js 模式）
const cloudUrls = ref({});
const cloudPending = new Set();
function iconOf(fileOrUrl) {
  if (!fileOrUrl) return '';
  const src = cloudDetailAsset(fileOrUrl);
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

// P2：三态循环（全部 → 未完成 → 已完成 → 全部）
const VIEW_MODES = [
  { key: 'all', label: '全部成就', icon: '☰' },
  { key: 'undone', label: '未完成成就', icon: '○' },
  { key: 'done', label: '已完成成就', icon: '●' }
];
const viewModeLabel = computed(() => (VIEW_MODES.find((m) => m.key === viewMode.value) || {}).label || '');
const viewModeIcon = computed(() => (VIEW_MODES.find((m) => m.key === viewMode.value) || {}).icon || '');
function cycleViewMode() {
  const order = VIEW_MODES.map((m) => m.key);
  viewMode.value = order[(order.indexOf(viewMode.value) + 1) % order.length];
}

const items = computed(() => catalog.value.items || []);
const notice = computed(() => catalog.value.notice || '');

const categoryChips = computed(() => {
  const chips = [{ key: '全部', name: '全部', iconUrl: '', count: items.value.length }];
  const seen = new Map();
  items.value.forEach((item) => {
    if (item.category) seen.set(item.category, (seen.get(item.category) || 0) + 1);
  });
  [...seen.keys()].forEach((name) => {
    const meta = categoryMeta.value.get(name);
    chips.push({ key: name, name, iconUrl: meta ? iconOf(meta.icon) : '', count: seen.get(name) || 0 });
  });
  return chips;
});

const list = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return items.value.filter((item) => {
    if (category.value !== '全部' && item.category !== category.value) return false;
    if (viewMode.value === 'undone' && doneMap.value[item.id]) return false;
    if (viewMode.value === 'done' && !doneMap.value[item.id]) return false;
    if (hideDone.value && doneMap.value[item.id]) return false;
    if (kw) {
      const haystack = [item.name, item.summary, item.desc, ...(item.tags || [])].join(' ').toLowerCase();
      if (haystack.indexOf(kw) < 0) return false;
    }
    return true;
  });
});

const doneCount = computed(() => items.value.filter((item) => doneMap.value[item.id]).length);
const pendingCount = computed(() => items.value.length - doneCount.value);
const donePercentNum = computed(() => (items.value.length ? (doneCount.value / items.value.length) * 100 : 0));
const donePercent = computed(() => donePercentNum.value.toFixed(1).replace(/\.0$/, ''));

const totalPoints = computed(() => items.value.reduce((sum, item) => sum + (Number(item.points) || 0), 0));

function itemPoints(entry) {
  return Number(entry.points) || 0;
}

// 标记完成 / 取消（本地存储，跨会话保留）
function toggleDone(entry) {
  const next = { ...doneMap.value };
  if (next[entry.id]) delete next[entry.id];
  else next[entry.id] = 1;
  doneMap.value = next;
  uni.setStorageSync(DONE_KEY, next);
  uni.showToast({ title: next[entry.id] ? '已标记完成' : '已取消标记', icon: 'none' });
}

function reload() {
  catalog.value = getCatalog('achievement').data || { items: [], notice: '', categories: [] };
}

reload();
const unsubscribe = onCatalogUpdate(reload);
onUnload(() => unsubscribe && unsubscribe());

onShareAppMessage(() => shareCard('成就图鉴 · 奇波小助手', '/pages/achievement/achievement'));
</script>

<style>
.page-hero {
  padding: 26rpx 24rpx 30rpx;
  border-radius: var(--radius-lg);
  color: #fff;
}
.page-hero__inner { display: flex; flex-direction: column; gap: 8rpx; }
.page-hero__eyebrow { font-size: 20rpx; opacity: 0.85; letter-spacing: 2rpx; }
.page-hero__title { font-size: 40rpx; font-weight: 800; }
.page-hero__sub { font-size: 22rpx; opacity: 0.9; }
.page-hero__meta { display: flex; gap: 10rpx; margin-top: 8rpx; flex-wrap: wrap; }
.page-hero__tag { padding: 2rpx 16rpx; border-radius: 999rpx; background: rgba(255, 255, 255, 0.2); font-size: 20rpx; }

/* ===== P0：进度卡（视觉焦点：大数字 + 百分比 + 进度条 + toggle） ===== */
.prog-card { margin-top: 16rpx; padding: 20rpx 24rpx; border-radius: var(--radius-lg); background: var(--card-bg, #ffffff); border: 1rpx solid var(--line); }
.prog-num-row { display: flex; align-items: baseline; gap: 8rpx; }
.prog-num { font-size: 44rpx; font-weight: 800; color: var(--ink); font-variant-numeric: tabular-nums; }
.prog-total { font-size: 22rpx; color: var(--ink-3); }
.prog-pct { margin-left: auto; font-size: 34rpx; font-weight: 800; color: #2fc48c; font-variant-numeric: tabular-nums; }
.prog-track { height: 12rpx; border-radius: 999rpx; background: var(--soft); overflow: hidden; margin-top: 12rpx; }
.prog-fill { height: 100%; border-radius: 999rpx; background: linear-gradient(90deg, #2fc48c, #4bd8ab); transition: width 0.3s ease; }
.prog-next { margin-top: 12rpx; display: flex; align-items: center; justify-content: space-between; gap: 10rpx; font-size: 20rpx; color: var(--ink-3); }
.prog-toggle {
  padding: 4rpx 16rpx; border-radius: 999rpx;
  background: var(--soft); border: 1rpx solid var(--line);
  color: var(--ink-2); font-size: 20rpx; flex: none;
}

/* ===== 次级三格统计 ===== */
.stat3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14rpx; margin-top: 16rpx; }
.stat3 .cell { background: var(--card-bg, #ffffff); border: 1rpx solid var(--line); border-radius: var(--radius-lg); padding: 18rpx 0; text-align: center; }
.stat3 .num { font-size: 32rpx; font-weight: 800; color: var(--ink); font-variant-numeric: tabular-nums; }
.stat3 .lbl { margin-top: 4rpx; font-size: 20rpx; color: var(--ink-3); }

.filter-bar { margin: 16rpx 4rpx 0; padding: 16rpx; border-radius: var(--radius-lg); background: var(--card-bg, #ffffff); border: 1rpx solid var(--line); }
.ac-viewmode {
  display: inline-flex; align-items: center; gap: 10rpx;
  padding: 12rpx 26rpx; border-radius: 999rpx;
  background: var(--brand-soft, #eaf0ff);
  border: 1rpx solid var(--brand, #2f6bff);
  color: var(--brand-deep, #1f3d9e); font-size: 23rpx; font-weight: 700;
}
.ac-viewmode__icon { font-size: 24rpx; }
.ac-search { display: flex; align-items: center; gap: 12rpx; padding: 14rpx 20rpx; border-radius: 40rpx; background: var(--soft); margin-top: 14rpx; }
.ac-search__icon { color: var(--ink-3); font-size: 32rpx; }
.ac-search__input { flex: 1; font-size: 26rpx; }
.ac-search__ph { color: var(--ink-3); }
.ac-cats { margin-top: 16rpx; }
.ac-cat-chip { display: inline-flex; align-items: center; gap: 8rpx; }
.ac-cat-chip__icon { width: 36rpx; height: 36rpx; border-radius: 8rpx; background: var(--soft); }

.list-head { display: flex; align-items: center; justify-content: space-between; margin: 20rpx 4rpx 10rpx; color: var(--ink-3); font-size: 21rpx; }
.text-muted { color: var(--ink-3); }

/* ===== P1：行卡平铺（分类图标 + 名称/档位/点数 + 描述 + 标记完成） ===== */
.ach-rows { display: flex; flex-direction: column; gap: 12rpx; }
.ach-row { display: flex; gap: 16rpx; padding: 18rpx; border-radius: var(--radius-lg); background: var(--card-bg, #ffffff); border: 1rpx solid var(--line); }
.ach-row--done { opacity: 0.62; }
.ach-row__caticon {
  width: 64rpx; height: 64rpx; border-radius: 50%; flex: none;
  background: var(--soft); border: 1rpx solid var(--line);
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.ach-row__catimg { width: 44rpx; height: 44rpx; }
.ach-row__catglyph { color: var(--ink-3); font-size: 26rpx; }
.ach-row__main { flex: 1; min-width: 0; }
.ach-row__name-row { display: flex; align-items: center; gap: 10rpx; }
.ach-row__name { color: var(--ink); font-size: 26rpx; font-weight: 700; }
.ach-row__tier { padding: 0 12rpx; border-radius: 8rpx; background: var(--brand-soft, #22304f); color: var(--brand-deep, #9db8ff); font-size: 19rpx; }
.ach-row__pts { margin-left: auto; color: #d9a514; font-size: 24rpx; font-weight: 800; font-variant-numeric: tabular-nums; }
.ach-row__desc { margin-top: 6rpx; color: var(--ink-2); font-size: 23rpx; line-height: 1.55; }
.ach-row__foot { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; margin-top: 10rpx; }
.ach-row__cat { color: var(--ink-3); font-size: 20rpx; }
.ach-row__donebtn { display: flex; align-items: center; gap: 8rpx; }
.ac-done-circle {
  width: 36rpx; height: 36rpx; border-radius: 50%;
  border: 2rpx solid var(--ink-3);
  display: flex; align-items: center; justify-content: center;
}
.ac-done-circle--on { border-color: #2fc48c; background: rgba(47, 196, 140, 0.15); }
.ac-done-circle__check { color: #2fc48c; font-size: 20rpx; font-weight: 800; }
.ach-row__donelabel { color: var(--ink-3); font-size: 20rpx; }

.ac-empty { padding: 80rpx 0; text-align: center; color: var(--ink-3); font-size: 25rpx; }
.footnote { padding: 20rpx 0 30rpx; color: var(--ink-3); font-size: 20rpx; text-align: center; }
</style>

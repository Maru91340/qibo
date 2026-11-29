<template>
  <view class="hist">
    <view class="hist__bg" />

    <!-- 顶栏 -->
    <view class="bar">
      <view class="bar__back" hover-class="bar__back--hover" @tap="goBack"><view class="bar__back-icon" /></view>
      <view class="bar__title">
        <text class="bar__en">OBSERVATION / LOCAL HISTORY</text>
        <text class="bar__zh">观测记录</text>
      </view>
      <text class="bar__mark">奇波小助手 · 抽卡模拟</text>
      <view class="bar__report" hover-class="bar__reset--hover" @tap="goReport"><text>观测报告 ✧</text></view>
      <view class="bar__reset" hover-class="bar__reset--hover" @tap="openReset"><text>重置数据</text></view>
    </view>

    <scroll-view class="body" scroll-y :show-scrollbar="false">
      <view class="topline">
        <!-- 卡池筛选：横向滚动 + 右缘渐隐（内容溢出时才出现） -->
        <view class="filters-box">
          <scroll-view class="filters" scroll-x :show-scrollbar="false" @scroll="onFiltersScroll">
            <view class="filters__row">
              <view
                v-for="tab in filterTabs"
                :key="tab.id"
                class="filter"
                :class="{ 'filter--active': tab.id === filterId }"
                :style="tab.id === filterId ? { '--accent': tab.accent } : null"
                @tap="setFilter(tab.id)"
              >
                <text class="filter__text">{{ tab.name }}</text>
              </view>
            </view>
          </scroll-view>
          <view class="filters-box__fade" :class="{ 'filters-box__fade--on': filtersFade }" />
        </view>

        <!-- 统计压成一行：给首屏卡面让位（竞品口径：累计抽取 / 相当于消耗） -->
        <view v-if="records.length" class="statline">
          <text class="statline__item">累计抽取 <text class="statline__num">{{ records.length }}</text> 次</text>
          <text class="statline__item">五星 <text class="statline__num statline__num--gold">{{ fiveList.length }}</text></text>
          <text class="statline__item">四星 <text class="statline__num statline__num--purple">{{ fourList.length }}</text></text>
          <text class="statline__item statline__item--cost">相当于消耗 <text class="statline__num statline__num--gold">{{ costText }}</text></text>
          <view class="statline__mats">
            <image class="statline__mat" :src="materialLimited" mode="aspectFit" />
            <text>{{ materialCounts.limited }}</text>
            <image class="statline__mat" :src="materialStandard" mode="aspectFit" />
            <text>{{ materialCounts.standard }}</text>
          </view>
        </view>
      </view>

      <view v-if="storageIssue" class="warn"><text>{{ storageIssue }}</text></view>

      <!-- 五星收藏：金色系板块 + 金框卡面 -->
      <view class="section section--five">
        <view class="section__head">
          <text class="section__title section__title--five">五星物品</text>
          <text class="section__sub">共 {{ fiveList.length }} 个</text>
          <view class="toggle" hover-class="toggle--hover" @tap="toggleFour">
            <view class="toggle__box" :class="{ 'toggle__box--on': hideFour }"><text v-if="hideFour" class="toggle__tick">✓</text></view>
            <text class="toggle__text">不显示四星</text>
          </view>
        </view>
        <view v-if="fiveList.length" class="grid grid--five">
          <view v-for="(item, index) in fiveList" :key="'five-' + index" class="gcard gcard--r5">
            <view class="gcard__frame">
              <view class="gcard__media">
                <image v-if="cardArt(item)" class="gcard__img" :src="cardArt(item)" mode="aspectFill" />
                <view v-else class="gcard__fallback"><text>{{ item.name.slice(0, 1) }}</text></view>
                <text class="gcard__kind" :class="kindClass(item.kind)">{{ item.kind }}</text>
                <text v-if="item.fiveGap" class="gcard__gap">{{ item.fiveGap }} 抽</text>
                <text v-if="item.luck" class="gcard__luck">{{ luckLabel(item.luck) }}</text>
                <text v-if="item.isUp" class="gcard__up">UP</text>
              </view>
            </view>
            <view class="gcard__foot">
              <text class="gcard__name">{{ item.name }}</text>
            </view>
          </view>
        </view>
        <view v-else class="empty">
          <text class="empty__symbol">✧</text>
          <text class="empty__title">还没有五星记录 · 星光会在某一次回应</text>
          <text class="empty__sub">抽到五星后会在这里留下卡面与出货抽数</text>
        </view>
      </view>

      <!-- 四星收藏：紫色系板块 + 紫框卡面（灵子与角色同为卡片形式） -->
      <view class="section section--four" :class="{ 'section--hidden': hideFour }">
        <view class="section__head">
          <text class="section__title section__title--four">四星物品</text>
          <text class="section__sub">共 {{ fourList.length }} 次 · 重复按数量汇总</text>
        </view>
        <view v-if="fourGroups.length" class="grid grid--four">
          <view v-for="group in fourGroups" :key="'four-' + group.kind + group.name" class="gcard gcard--r4">
            <view class="gcard__frame">
              <view class="gcard__media">
                <image v-if="cardArt(group)" class="gcard__img" :src="cardArt(group)" mode="aspectFill" />
                <view v-else class="gcard__fallback"><text>{{ group.name.slice(0, 1) }}</text></view>
                <text class="gcard__kind" :class="kindClass(group.kind)">{{ group.kind }}</text>
                <text class="gcard__count">×{{ group.count }}</text>
              </view>
            </view>
            <view class="gcard__foot">
              <text class="gcard__name">{{ group.name }}</text>
            </view>
          </view>
        </view>
        <view v-else class="empty">
          <text class="empty__symbol">✧</text>
          <text class="empty__title">还没有四星记录</text>
        </view>
      </view>

      <!-- 图例说明：默认只露「? 说明」，展开后末尾带可点「收起」，避免截图时大段文字压画面 -->
      <view v-if="records.length" class="note">
        <view v-if="!noteOpen" class="note__ask" hover-class="note__ask--hover" @tap="toggleNote">
          <text class="note__q">?</text>
          <text class="note__ask-label">说明</text>
        </view>
        <view v-else class="note__body">
          <text class="note__text">{{ noteText }}</text><text class="note__close" hover-class="note__close--hover" @tap="toggleNote">收起</text>
        </view>
      </view>

      <!-- 逐抽明细 -->
      <view class="section">
        <view class="section__head">
          <text class="section__title">逐抽明细</text>
          <text class="section__sub">最新记录在前</text>
        </view>
        <view class="toolbar">
          <text class="toolbar__count">共 {{ filteredLog.length }} 条 · 每页 20 条</text>
          <view class="rarity">
            <view
              v-for="option in rarityOptions"
              :key="option.value"
              class="rarity__item"
              :class="{ 'rarity__item--active': option.value === rarity }"
              @tap="setRarity(option.value)"
            >
              <text class="rarity__text">{{ option.label }}</text>
            </view>
          </view>
        </view>

        <view v-if="pageRows.length" class="log">
          <view v-for="(item, index) in pageRows" :key="'log-' + index" class="log__row">
            <image v-if="cardArt(item)" class="log__thumb" :class="'log__thumb--r' + item.rarity" :src="cardArt(item)" mode="aspectFill" />
            <view v-else class="log__thumb log__thumb--fallback" :class="'log__thumb--r' + item.rarity"><text>{{ item.name.slice(0, 1) }}</text></view>
            <view class="log__main">
              <view class="log__name-row">
                <text class="log__name">{{ item.name }}</text>
                <text v-if="item.isUp" class="log__up">UP</text>
                <text v-if="item.luck" class="log__luck">{{ luckLabel(item.luck) }}</text>
              </view>
              <text class="log__meta">{{ poolNameOf(item.poolId) }} · {{ item.kind }}</text>
            </view>
            <view class="log__right">
              <text class="log__rarity" :class="'log__rarity--r' + item.rarity">{{ item.rarity }}★</text>
              <text class="log__time">#{{ item.serial }} · {{ timeText(item.at) }}</text>
            </view>
          </view>
        </view>
        <view v-else class="empty empty--mini">
          <text class="empty__symbol">✧</text>
          <text class="empty__title">当前筛选下暂无记录</text>
        </view>

        <view v-if="filteredLog.length > PAGE_SIZE" class="pager">
          <view class="pager__btn" :class="{ 'pager__btn--off': page === 1 }" @tap="prevPage"><text>上一页</text></view>
          <text class="pager__label">{{ page }} / {{ pages }}</text>
          <view class="pager__btn" :class="{ 'pager__btn--off': page >= pages }" @tap="nextPage"><text>下一页</text></view>
        </view>
      </view>

      <view class="foot">
        <text class="foot__l">仅保存在本机 · 消耗按 160 / 抽折算（始源观测八折按 128）· 五星角标为同池距上次五星的抽数</text>
        <text class="foot__r">模拟统计，不扣除游戏资源</text>
      </view>
      <!-- 水印随内容流收尾：不 fixed 压住中途内容，截屏分享时出现在页面底部 -->
      <text class="mark">奇波小助手 · 抽卡模拟</text>
      <view class="foot-pad" />
    </scroll-view>

    <!-- 重置确认：精简小弹框，避免横屏下按钮挤出屏幕点不到 -->
    <view v-if="resetOpen" class="modal">
      <view class="modal__mask" @tap="closeReset" />
      <view class="modal__box modal__box--compact">
        <text class="modal__title">重置观测数据</text>
        <text class="modal__desc">清空全部卡池的观测记录、收藏与保底进度，操作后无法恢复；本日剩余抽数不变。</text>
        <view class="modal__actions">
          <view class="modal__btn" hover-class="btn--hover" @tap="closeReset"><text>取消</text></view>
          <view class="modal__btn modal__btn--danger" hover-class="btn--hover" @tap="confirmReset"><text>确定</text></view>
        </view>
      </view>
    </view>

  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onReady, onShow, onShareAppMessage } from '@dcloudio/uni-app';
import { POOLS, LUCK } from './lib/pools.js';
import { findPool, pityOf } from './lib/rate.js';
import { cardArt } from './lib/cards.js';
import { gachaAsset } from './lib/assets.js';
import { shareCard } from '@/utils/share.js';
import { getStorageIssue, loadQuota, loadStore, quotaRemaining, resetStore } from './lib/store.js';

const PAGE_SIZE = 20;
/** 每抽折算的资源消耗，与设计稿 COST_PER_DRAW 保持同一口径。 */
const COST_PER_DRAW = 160;
const store = ref(loadStore());
const filterId = ref('all');
const rarity = ref('all');
const page = ref(1);
// 默认勾选：隐藏四星收藏板块（与确认稿一致）
const hideFour = ref(true);
// 图例说明默认收起，只露「? 说明」胶囊
const noteOpen = ref(false);
const resetOpen = ref(false);
const storageIssue = ref(getStorageIssue());
const quota = ref(loadQuota());
const remaining = computed(() => quotaRemaining(quota.value));

const materialLimited = gachaAsset('gacha-assets/material-limited.png');
const materialStandard = gachaAsset('gacha-assets/material-standard.png');

const filterTabs = computed(() => [{ id: 'all', name: '全部卡池', accent: '#88739c' }, ...POOLS.map((pool) => ({ id: pool.id, name: pool.name, accent: pool.accent }))]);
const rarityOptions = [
  { value: 'all', label: '全部' },
  { value: '5', label: '五星' },
  { value: '4', label: '四星' },
  { value: '3', label: '三星' }
];

const records = computed(() => (filterId.value === 'all' ? store.value.history : store.value.history.filter((item) => item.poolId === filterId.value)));
/**
 * 消耗折算：默认 160/抽；始源观测只开十连且打八折（tenCost 8），每抽按 128 算。
 * 记录里只存抽数，折扣按所属卡池回推，与抽卡页的按钮口径一致。
 */
const costText = computed(() => {
  const total = records.value.reduce((sum, item) => {
    const pool = findPool(item.poolId);
    const ratio = pool && pool.tenCost ? pool.tenCost / 10 : 1;
    return sum + COST_PER_DRAW * ratio;
  }, 0);
  return Math.round(total).toLocaleString('en-US');
});
const fiveList = computed(() => records.value.filter((item) => item.rarity === 5).slice().reverse());
const fourList = computed(() => records.value.filter((item) => item.rarity === 4));
const materialCounts = computed(() => {
  const counts = { limited: 0, standard: 0 };
  for (const item of records.value) {
    const pool = POOLS.find((entry) => entry.id === item.poolId);
    const limited = pool && pool.group.indexOf('limited') === 0;
    counts[limited ? 'limited' : 'standard'] += 1;
  }
  return counts;
});
const fourGroups = computed(() => {
  const groups = new Map();
  for (const item of fourList.value) {
    const key = item.kind + ':' + item.name;
    const group = groups.get(key) || { name: item.name, kind: item.kind, rarity: item.rarity, count: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
});
const filteredLog = computed(() => {
  const list = rarity.value === 'all' ? records.value : records.value.filter((item) => item.rarity === Number(rarity.value));
  return list.slice().reverse();
});
const pages = computed(() => Math.max(1, Math.ceil(filteredLog.value.length / PAGE_SIZE)));
const pageRows = computed(() => {
  const safePage = Math.min(Math.max(page.value, 1), pages.value);
  return filteredLog.value.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
});
const noteText = computed(() => {
  const pool = POOLS.find((item) => item.id === filterId.value);
  if (!pool) return '全部卡池合计 · 五星角标为同池距上次五星的抽数 · 同类限定池保底跨池累计';
  if (pool.limit) return '「' + pool.name + '」不设概率递增，不标注好运标识 · 已抽 ' + store.value.pools[pool.id].total + ' / 30';
  const legend = Math.round(pool.cap * 0.22);
  const lucky = Math.round(pool.cap * 0.44);
  const progress = pool.up ? pityOf(store.value, pool).sinceUp : pityOf(store.value, pool).sinceFive;
  return '「' + pool.name + '」前 ' + legend + ' 抽内出金记「天选」，前 ' + lucky + ' 抽内记「欧皇」· 保底进度 ' + progress + ' / ' + pool.cap + (pool.up ? '（UP）' : '');
});
// ── 筛选条滚动渐隐：内容溢出且未滚到右端时才显示 ──
const filtersFade = ref(false);
let filtersOverflow = 0;
let filtersScrollLeft = 0;

function measureFilters() {
  const query = uni.createSelectorQuery();
  query.select('.filters').boundingClientRect();
  query.select('.filters__row').boundingClientRect();
  query.exec((res) => {
    if (!res || !res[0] || !res[1]) return;
    filtersOverflow = res[1].width - res[0].width;
    filtersFade.value = filtersOverflow > 4 && filtersScrollLeft < filtersOverflow - 6;
  });
}

function onFiltersScroll(event) {
  const detail = (event && event.detail) || {};
  filtersScrollLeft = Math.max(0, Number(detail.scrollLeft) || 0);
  filtersFade.value = filtersOverflow > 4 && filtersScrollLeft < filtersOverflow - 6;
}

function poolNameOf(poolId) {
  const pool = POOLS.find((item) => item.id === poolId);
  return pool ? pool.name : poolId;
}

function luckLabel(key) {
  return (LUCK[key] && LUCK[key].label) || '';
}

function toggleFour() {
  hideFour.value = !hideFour.value;
}

function toggleNote() {
  noteOpen.value = !noteOpen.value;
}

function kindClass(kind) {
  return kind === '灵子' ? 'gcard__kind--soul' : 'gcard__kind--role';
}

function timeText(at) {
  const date = new Date(at);
  const pad = (value) => String(value).padStart(2, '0');
  return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

function setFilter(id) {
  filterId.value = id;
  page.value = 1;
}

function setRarity(value) {
  rarity.value = value;
  page.value = 1;
}

function prevPage() {
  if (page.value > 1) page.value -= 1;
}

function nextPage() {
  if (page.value < pages.value) page.value += 1;
}

function goBack() {
  uni.navigateBack();
}

/** 观测报告在卡池页出图（canvas 在那边）：先发事件再返回，卡池页收到后直接生成。 */
function goReport() {
  uni.$emit('gacha:open-report', { pool: filterId.value });
  uni.navigateBack();
}

function openReset() {
  quota.value = loadQuota();
  resetOpen.value = true;
}

function closeReset() {
  resetOpen.value = false;
}

function refresh() {
  store.value = loadStore();
  storageIssue.value = getStorageIssue();
  quota.value = loadQuota();
  page.value = 1;
}

function confirmReset() {
  store.value = resetStore(store.value, null);
  resetOpen.value = false;
  quota.value = loadQuota();
  uni.showToast({ title: '已重置全部记录，本日仍可抽 ' + remaining.value + ' 抽', icon: 'none' });
  page.value = 1;
}

onLoad((options) => {
  if (options && options.pool && POOLS.some((pool) => pool.id === options.pool)) filterId.value = options.pool;
});

onShow(() => {
  // 从抽卡页返回时同步最新记录
  refresh();
  measureFilters();
});

onReady(() => {
  measureFilters();
});
</script>

<style scoped>
.hist {
  position: relative;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--ink);
  background:
    radial-gradient(60% 42% at 12% -8%, rgba(93, 79, 150, .22), transparent 62%),
    radial-gradient(50% 38% at 96% 4%, rgba(60, 72, 130, .18), transparent 62%),
    linear-gradient(160deg, #191b30 0%, #141625 55%, #101222 100%);
  --ink: #e9eaf2;
  --ink-2: #b7bad2;
  --ink-3: #8b8da7;
  --gold: #d6b870;
  --purple: #8a63ff;
  --line: rgba(255, 255, 255, .08);
  --panel: rgba(255, 255, 255, .025);
}
.hist__bg { position: absolute; inset: 0; pointer-events: none; }

/* 顶栏：深底 + 金色主按钮，对齐竞品观测记录页 */
.bar {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: calc(20rpx + env(safe-area-inset-top)) 32rpx 12rpx;
}
.bar__back {
  width: 56rpx; height: 56rpx; flex: none;
  display: flex; align-items: center; justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, .05);
  border: 1rpx solid var(--line);
}
.bar__back--hover { transform: scale(.96); }
.bar__back-icon {
  width: 18rpx; height: 18rpx; margin-left: 8rpx;
  border-left: 4rpx solid var(--gold);
  border-bottom: 4rpx solid var(--gold);
  transform: rotate(45deg);
}
.bar__title { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; }
.bar__en { font-size: 15rpx; letter-spacing: 2rpx; color: var(--gold); white-space: nowrap; overflow: hidden; }
.bar__zh { font-size: 30rpx; letter-spacing: 2rpx; color: #f2f0f8; font-weight: 600; white-space: nowrap; }
/* 顶栏三元素共用度量（竖屏基础口径）：字号 20rpx、内边距 8rpx 16rpx、同高同弧度；
   层级靠配色区分（报告=金实底 / 重置=描边 / 水印=淡金），不再各写各的字号内边距 */
.bar__report {
  flex: none; padding: 8rpx 16rpx; border-radius: 999rpx;
  font-size: 20rpx; font-weight: 600; letter-spacing: 0; line-height: 1.2; white-space: nowrap;
  color: #2b2617;
  background: linear-gradient(135deg, #e0c789, #b99b5b);
}
.bar__reset {
  flex: none; padding: 8rpx 16rpx; border-radius: 999rpx;
  font-size: 20rpx; line-height: 1.2; color: var(--gold); white-space: nowrap;
  background: rgba(214, 184, 112, .06);
  border: 1rpx solid rgba(214, 184, 112, .45);
}
.bar__reset--hover { transform: translateY(1rpx); }
/* 水印徽记：与卡池选择界面 bar__mark 同款胶囊，深底上用浅棕描边 */
.bar__mark {
  flex: none; display: flex; align-items: center; width: fit-content;
  padding: 8rpx 16rpx; border-radius: 999rpx;
  font-size: 20rpx; line-height: 1.2; letter-spacing: 0; color: #c9b68a;
  white-space: nowrap;
  background: rgba(214, 184, 112, .08);
  box-shadow: inset 0 0 0 1rpx rgba(214, 184, 112, .28);
}

.body { position: relative; flex: 1; min-height: 0; }

/* 筛选 + 统计同一行：左侧卡池标签，右侧累计抽数 / 折算消耗 */
.topline { display: flex; align-items: center; gap: 16rpx; }
.filters-box { position: relative; flex: 1; min-width: 0; }
.filters { white-space: nowrap; padding: 4rpx 0 0; }
.filters__row { display: flex; width: max-content; gap: 10rpx; padding: 0 32rpx 4rpx; }
.filter {
  flex: none; padding: 10rpx 20rpx; border-radius: 999rpx;
  background: rgba(255, 255, 255, .04);
  border: 1rpx solid var(--line);
}
.filter--active {
  background: linear-gradient(135deg, #e0c789, #b99b5b);
  border-color: transparent;
}
.filter__text { font-size: 22rpx; color: var(--ink-2); letter-spacing: 1rpx; }
.filter--active .filter__text { color: #2b2617; font-weight: 600; }
.filters-box__fade {
  position: absolute; z-index: 2; top: 4rpx; right: 0; bottom: 4rpx;
  width: 56rpx; opacity: 0; pointer-events: none;
  transition: opacity .2s ease;
  background: linear-gradient(90deg, rgba(20, 22, 37, 0), rgba(20, 22, 37, .96));
}
.filters-box__fade--on { opacity: 1; }

.statline {
  flex: none; max-width: 360rpx;
  display: flex; flex-wrap: wrap; justify-content: flex-end; align-content: center;
  gap: 2rpx 14rpx; padding: 0 32rpx;
  font-size: 20rpx; color: var(--ink-3);
}
.statline__item { white-space: nowrap; }
.statline__item--cost { width: 100%; text-align: right; }
.statline__num { font-size: 24rpx; font-weight: 600; color: #f2f0f8; }
.statline__num--gold { color: var(--gold); }
.statline__num--purple { color: #b99ae6; }
.statline__dot { color: #6b6d84; }
.statline__mats { display: flex; align-items: center; gap: 4rpx; }
.statline__mat { width: 22rpx; height: 22rpx; }

/* 图例说明：收起态是「? 说明」小胶囊；展开后末尾「收起」留白 + 下划线可点 */
.note { margin: 12rpx 32rpx 0; font-size: 20rpx; line-height: 1.7; color: var(--ink-3); }
.note__ask {
  display: inline-flex; align-items: center; gap: 8rpx;
  padding: 5rpx 16rpx 5rpx 6rpx; border-radius: 999rpx;
  background: rgba(255, 255, 255, .04); border: 1rpx solid var(--line);
}
.note__ask--hover { opacity: .65; }
.note__q {
  width: 28rpx; height: 28rpx; flex: none; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 20rpx; font-weight: 700; line-height: 1; color: #2b2617;
  background: linear-gradient(135deg, #e0c789, #b99b5b);
}
.note__ask-label { font-size: 20rpx; color: var(--ink-2); }
.note__body { display: block; }
.note__text { font-size: 20rpx; line-height: 1.7; color: var(--ink-3); }
.note__close {
  margin-left: 12rpx; font-size: 20rpx; color: var(--gold);
  text-decoration: underline; white-space: nowrap;
}
.note__close--hover { opacity: .65; }

.warn {
  margin: 12rpx 32rpx 0; padding: 14rpx 18rpx; border-radius: 8rpx;
  background: rgba(214, 184, 112, .10);
  border: 1rpx solid rgba(214, 184, 112, .28);
  font-size: 20rpx; line-height: 1.7; color: #e0c789;
}

.section { margin: 20rpx 32rpx 0; }
.section--five {
  padding: 14rpx; border-radius: 14rpx;
  background: linear-gradient(150deg, rgba(214, 184, 112, .10), rgba(255, 255, 255, .02));
  border: 1rpx solid rgba(214, 184, 112, .22);
}
.section--four {
  padding: 14rpx; border-radius: 14rpx;
  background: linear-gradient(150deg, rgba(138, 99, 255, .12), rgba(255, 255, 255, .02));
  border: 1rpx solid rgba(138, 99, 255, .22);
}
.section__head { display: flex; align-items: center; gap: 8rpx; margin-bottom: 12rpx; }
.section__title { font-size: 26rpx; font-weight: 600; letter-spacing: 2rpx; color: #f2f0f8; }
.section__title--five { color: var(--gold); }
.section__title--four { color: #b99ae6; }
.section__sub { font-size: 20rpx; color: var(--ink-3); margin-right: auto; }
.section--hidden { display: none; }

/* 不显示四星 开关：自绘勾选框，默认勾选 */
.toggle { flex: none; display: flex; align-items: center; gap: 6rpx; }
.toggle__box {
  width: 28rpx; height: 28rpx; border-radius: 6rpx; flex: none;
  border: 2rpx solid var(--gold); background: rgba(214, 184, 112, .08);
  display: flex; align-items: center; justify-content: center;
}
.toggle__box--on { background: linear-gradient(135deg, #e0c789, #b99b5b); }
.toggle__tick { font-size: 20rpx; line-height: 1; color: #2b2617; font-weight: 700; }
.toggle__text { font-size: 20rpx; color: var(--gold); }
.toggle--hover { opacity: .7; }

.grid { display: flex; flex-wrap: wrap; gap: 12rpx; }
.grid--five .gcard { width: calc((100% - 24rpx) / 3); }
.grid--four .gcard { width: calc((100% - 36rpx) / 4); }

/* 记录卡：稀有度色垫相框 + 方图，角标压在卡面上 */
.gcard { display: flex; flex-direction: column; gap: 6rpx; min-width: 0; }
.gcard__frame {
  position: relative; width: 100%; padding: 4rpx; box-sizing: border-box;
  border-radius: 10rpx; background: #23253b;
  box-shadow: 0 6rpx 16rpx rgba(0, 0, 0, .22);
}
.gcard--r3 .gcard__frame { background: linear-gradient(160deg, #7fa4d8, #4a6fa8); }
.gcard--r4 .gcard__frame { background: linear-gradient(160deg, #a988f0, #6d47c9); }
.gcard--r5 .gcard__frame { background: linear-gradient(160deg, #e0c789, #b99b5b); }
.gcard__media {
  position: relative; height: 0; padding-bottom: 100%;
  border-radius: 7rpx; overflow: hidden; background: #1a1c2e;
}
.gcard__img { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.gcard__fallback {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  font-size: 40rpx; font-weight: 600; color: var(--ink-3);
  background: rgba(255, 255, 255, .06);
}
.gcard__gap {
  position: absolute; left: 0; right: 0; bottom: 0;
  padding: 5rpx 0; text-align: center;
  background: rgba(12, 13, 24, .88); color: #fff;
  font-size: 18rpx;
}
/* 身份角标：角色（金）/ 灵子（紫），固定在左上 */
.gcard__kind {
  position: absolute; left: 4rpx; top: 4rpx;
  padding: 1rpx 6rpx; border-radius: 4rpx; font-size: 16rpx; font-weight: 600;
}
.gcard__kind--role { background: rgba(214, 184, 112, .94); color: #2b2617; }
.gcard__kind--soul { background: rgba(138, 99, 255, .94); color: #fff; }
.gcard__luck, .gcard__up, .gcard__count {
  position: absolute; padding: 2rpx 8rpx; border-radius: 4rpx; font-size: 18rpx;
}
.gcard__luck { right: 4rpx; top: 4rpx; background: linear-gradient(135deg, #e0c789, #b99b5b); color: #2b2617; }
.gcard__up { right: 4rpx; top: 34rpx; background: rgba(157, 47, 63, .86); color: #fff6ef; }
.gcard__count { right: 4rpx; bottom: 4rpx; background: rgba(12, 13, 24, .88); color: #fdf8ee; }
.gcard__foot { display: flex; align-items: baseline; justify-content: space-between; gap: 6rpx; }
.gcard__name { font-size: 22rpx; color: var(--ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.gcard--r5 .gcard__name { color: var(--gold); }
.gcard--r4 .gcard__name { color: #b99ae6; }

.empty {
  display: flex; flex-direction: column; align-items: center; gap: 6rpx;
  padding: 40rpx 24rpx; border-radius: 12rpx;
  border: 1rpx dashed rgba(255, 255, 255, .14);
  background: rgba(255, 255, 255, .02);
}
.empty--mini { padding: 26rpx 20rpx; }
.empty__symbol { font-size: 30rpx; color: var(--gold); }
.empty__title { font-size: 22rpx; color: var(--ink-2); }
.empty__sub { font-size: 20rpx; color: var(--ink-3); }

.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; margin-bottom: 12rpx; }
.toolbar__count { font-size: 20rpx; color: var(--ink-3); }
.rarity { display: flex; gap: 8rpx; }
.rarity__item { padding: 6rpx 14rpx; border-radius: 999rpx; background: rgba(255, 255, 255, .04); border: 1rpx solid var(--line); }
.rarity__item--active { background: linear-gradient(135deg, #e0c789, #b99b5b); border-color: transparent; }
.rarity__text { font-size: 20rpx; color: var(--ink-2); }
.rarity__item--active .rarity__text { color: #2b2617; font-weight: 600; }

.log { border-radius: 12rpx; overflow: hidden; background: rgba(255, 255, 255, .025); border: 1rpx solid var(--line); }
.log__row { display: flex; align-items: center; gap: 14rpx; padding: 12rpx 16rpx; border-bottom: 1rpx solid var(--line); }
.log__row:last-child { border-bottom: 0; }
.log__thumb { width: 56rpx; height: 68rpx; border-radius: 6rpx; background: #23253b; flex: none; }
.log__thumb--r3 { box-shadow: inset 0 0 0 3rpx #7fa4d8; }
.log__thumb--r4 { box-shadow: inset 0 0 0 3rpx #a988f0; }
.log__thumb--r5 { box-shadow: inset 0 0 0 3rpx #e0c789; }
.log__thumb--fallback { display: flex; align-items: center; justify-content: center; font-size: 24rpx; color: var(--ink-3); }
.log__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.log__name-row { display: flex; align-items: center; gap: 8rpx; }
.log__name { min-width: 0; font-size: 24rpx; color: var(--ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.log__up { flex: none; font-size: 18rpx; color: #fff6ef; background: rgba(157, 47, 63, .86); padding: 1rpx 8rpx; border-radius: 4rpx; }
.log__luck { flex: none; font-size: 18rpx; color: #2b2617; background: linear-gradient(135deg, #e0c789, #b99b5b); padding: 1rpx 8rpx; border-radius: 4rpx; }
.log__meta { font-size: 20rpx; color: var(--ink-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.log__right { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 4rpx; }
.log__rarity { font-size: 22rpx; color: var(--ink-3); font-weight: 600; }
.log__rarity--r5 { color: var(--gold); }
.log__rarity--r4 { color: #b99ae6; }
.log__time { font-size: 20rpx; color: var(--ink-3); }

.pager { display: flex; align-items: center; justify-content: center; gap: 20rpx; margin-top: 16rpx; }
.pager__btn { padding: 10rpx 24rpx; border-radius: 999rpx; font-size: 21rpx; color: var(--ink-2); background: rgba(255, 255, 255, .05); border: 1rpx solid var(--line); }
.pager__btn--off { opacity: .4; }
.pager__label { font-size: 21rpx; color: var(--ink-3); }

.foot { display: flex; flex-direction: column; gap: 6rpx; margin: 22rpx 32rpx 0; font-size: 20rpx; line-height: 1.7; color: var(--ink-3); }
.foot__l { color: var(--ink-3); }
.foot__r { color: #6f7188; }
.foot-pad { height: calc(60rpx + env(safe-area-inset-bottom)); }

.modal { position: fixed; inset: 0; z-index: 120; display: flex; align-items: center; justify-content: center; }
.modal__mask { position: absolute; inset: 0; background: rgba(8, 9, 18, .68); }
.modal__box {
  position: relative; width: 580rpx; padding: 32rpx 28rpx 24rpx;
  border-radius: 14rpx; background: #1e2034;
  border: 1rpx solid var(--line);
  box-shadow: 0 20rpx 50rpx rgba(0, 0, 0, .45);
  display: flex; flex-direction: column; gap: 12rpx;
}
.modal__box--compact { width: 440rpx; padding: 26rpx 24rpx 20rpx; gap: 16rpx; }
.modal__title { font-size: 30rpx; font-weight: 600; color: #f2f0f8; letter-spacing: 2rpx; }
.modal__desc { font-size: 21rpx; line-height: 1.7; color: var(--ink-2); }
.modal__actions { display: flex; gap: 12rpx; margin-top: 4rpx; }
.modal__btn { flex: 1; display: flex; align-items: center; justify-content: center; height: 68rpx; border-radius: 999rpx; font-size: 21rpx; color: var(--ink-2); background: rgba(255, 255, 255, .06); }
.modal__btn--danger { background: rgba(157, 47, 63, .16); color: #f0a4aa; }
.btn--hover { transform: scale(.98); }

.mark { display: block; margin-top: 4rpx; text-align: center; font-size: 20rpx; letter-spacing: 1rpx; color: #6f7188; }

/* 横屏：首屏只放筛选、统计、五星与四星收藏；卡面压到一屏内 */
@media screen and (orientation: landscape) {
  .hist { --gutter: 16px; }
  .bar {
    padding: 2rpx calc(max(96px, env(safe-area-inset-right)) + var(--gutter)) 2rpx calc(max(44px, env(safe-area-inset-left)) + var(--gutter));
  }
  .body {
    box-sizing: border-box; width: 100%;
    padding-left: calc(max(44px, env(safe-area-inset-left)) + var(--gutter));
    padding-right: calc(max(44px, env(safe-area-inset-right)) + var(--gutter));
  }
  .bar__back { width: 36px; height: 36px; }
  .bar__back-icon { width: 10px; height: 10px; border-width: 2.5px; margin-left: 4px; }
  /* 顶栏三元素（水印 / 报告 / 重置）共用同一套度量：字号 12px、内边距 5px 12px、同高同弧度，
     与卡池页横屏口径一致（该页横屏样式一律 px，避免 rpx 随屏宽放大导致两页字号割裂） */
  .bar__zh { font-size: 16px; }
  .bar__en { display: none; }
  .bar__report, .bar__reset, .bar__mark { padding: 5px 12px; font-size: 12px; line-height: 1.2; }
  .bar__report { font-weight: 600; }
  .topline { gap: 8px; }
  .filters__row { padding: 0 0 2px; gap: 5px; }
  .filter { padding: 3px 12px; }
  .filter__text { font-size: 12px; }
  .filters-box__fade { top: 0; bottom: 2px; width: 20px; }
  .statline { max-width: 380px; gap: 1px 10px; padding: 0; font-size: 11px; }
  .statline__num { font-size: 14px; }
  .statline__mats { display: none; }
  .note { margin: 2px 0 0; font-size: 11px; }
  .note__ask { padding: 2px 10px 2px 3px; gap: 5px; }
  .note__q { width: 14px; height: 14px; font-size: 10px; }
  .note__ask-label, .note__text, .note__close { font-size: 11px; }
  .note__close { margin-left: 8px; }
  .section { margin: 4px 0 0; padding: 8px; border-radius: 8px; }
  .section__head { margin-bottom: 4px; }
  .section__title { font-size: 13px; }
  .section__sub { font-size: 10px; }
  .toggle { gap: 4px; }
  .toggle__box { width: 14px; height: 14px; border-radius: 4px; border-width: 1px; }
  .toggle__tick { font-size: 11px; }
  .toggle__text { font-size: 11px; }
  .grid { gap: 4px; }
  .grid--five .gcard { width: calc((100% - 28px) / 8); }
  .grid--four .gcard { width: calc((100% - 28px) / 8); }
  .gcard { gap: 2px; }
  .gcard__frame { padding: 2px; border-radius: 4px; }
  .gcard__media { padding-bottom: 80%; }
  .gcard__name { font-size: 11px; }
  .gcard__fallback { font-size: 14px; }
  .gcard__gap, .gcard__count, .gcard__luck, .gcard__up { font-size: 9px; padding: 1px 4px; }
  .gcard__kind { font-size: 9px; padding: 0 4px; left: 3px; top: 3px; }
  .gcard__up { top: 20px; }
  .gcard__gap { padding: 2px 0; }
  .toolbar { margin-bottom: 6px; }
  .toolbar__count { font-size: 11px; }
  .rarity { gap: 5px; }
  .rarity__item { padding: 3px 8px; }
  .rarity__text { font-size: 11px; }
  .log { display: flex; flex-wrap: wrap; }
  .log__row { box-sizing: border-box; width: 50%; padding: 5px 8px; gap: 10px; }
  .log__thumb { width: 30px; height: 38px; }
  .log__name { font-size: 12px; }
  .log__meta, .log__time { font-size: 10px; }
  .log__rarity { font-size: 12px; }
  .pager { margin-top: 6px; }
  .pager__btn, .pager__label { font-size: 11px; }
  .foot { flex-direction: row; justify-content: space-between; gap: 12px; margin: 6px 0 0; font-size: 10px; }
  .mark { font-size: 10px; }
  .modal__box--compact { width: 300px; }
}
</style>
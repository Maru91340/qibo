<template>
  <tool-shell
    title="地图探索"
    sub="真实底图 + 官方坐标点位，图层/搜索/打卡一体。"
    :tags="['点位 ' + totalText + ' 个', '4 区域', '点按打卡']"
    hero="linear-gradient(135deg, #0d2f4f 0%, #12a5c9 55%, #28b37a 100%)"
    note="底图与点位来自社区互动地图（ap-map v0.3.0），坐标经校验；打卡仅存本地。素材版权归原方所有，公测后随站点数据更新。"
  >
    <view class="tool-panel">
      <view class="ct-search">
        <text class="ct-search__icon">⌕</text>
        <input
          class="ct-search__input"
          :value="keyword"
          placeholder="搜点位名称，如「星脉」「尘石」「巨刺凶鸟」"
          confirm-type="search"
          placeholder-class="ct-search__ph"
          @input="onKeywordInput"
        />
        <text v-if="keyword" class="ct-search__clear" hover-class="tap-hover" @tap="clearKeyword">×</text>
      </view>

      <view class="tool-picker">
        <view
          v-for="item in regionTabs"
          :key="item.rid"
          class="tool-picker__item"
          :class="{ 'tool-picker__item--active': item.rid === rid }"
          hover-class="tool-picker__item--hover"
          hover-stay-time="90"
          @tap="switchRegion(item.rid)"
        >{{ item.name }} {{ item.count }}</view>
      </view>
    </view>

    <view class="tool-panel emap-panel">
      <explore-map
        ref="mapRef"
        :region="regionCfg"
        :markers="filteredMarkers"
        :bypass-gate="Boolean(keyword)"
        :done-map="doneMap"
        @select="onSelect"
      />

      <view v-if="selected" class="emap-pop" :class="{ 'emap-pop--show': Boolean(selected) }">
        <view class="emap-pop__head">
          <text class="emap-pop__name">{{ selected.name }}</text>
          <text class="emap-pop__close" hover-class="tap-hover" @tap="closePopup">×</text>
        </view>
        <view class="emap-pop__chips">
          <text class="emap-pop__chip emap-pop__chip--cat" :style="{ color: catColor, borderColor: catColor }">{{ catName }}</text>
          <text class="emap-pop__chip">{{ subName }}</text>
          <text v-if="isDone" class="emap-pop__chip emap-pop__chip--done">✓ 已打卡</text>
        </view>
        <text v-if="selected.desc" class="emap-pop__desc">{{ selected.desc }}</text>
        <view class="emap-pop__kv">世界坐标: X {{ selected.wx }}, Y {{ selected.wy != null ? selected.wy : '—' }}, Z {{ selected.wz }}</view>
        <view class="emap-pop__kv">底图 UV: {{ uvText }}</view>
        <view v-for="kv in extraKvs" :key="kv[0]" class="emap-pop__kv">{{ kv[0] }}: {{ kv[1] }}</view>
        <view class="emap-pop__acts">
          <view class="ct-btn emap-pop__btn" hover-class="ct-btn--hover" @tap="toggleDone">
            {{ isDone ? '取消打卡' : '标记为已探索' }}
          </view>
          <view class="ct-btn emap-pop__btn" hover-class="ct-btn--hover" @tap="copyCoords">复制坐标</view>
          <view v-if="enemyJump" class="ct-btn emap-pop__btn" hover-class="ct-btn--hover" @tap="jumpEnemy">
            查看敌人图鉴
          </view>
        </view>
      </view>
    </view>

    <view class="tool-panel">
      <view class="tool-panel__head">
        <text class="tool-panel__title">图层与打卡</text>
        <text class="tool-panel__hint">已探索 {{ doneCount }} / {{ totalText }} 处</text>
      </view>
      <view class="emap-progress">
        <view class="emap-progress__bar">
          <view class="emap-progress__fill" :style="{ width: pct + '%' }" />
        </view>
        <text class="emap-progress__pct">{{ pct }}%</text>
      </view>
      <view class="emap-tools">
        <view class="emap-tools__btns">
          <view class="emap-mini" hover-class="tap-hover" @tap="setAllSubs(true)">全选</view>
          <view class="emap-mini" hover-class="tap-hover" @tap="setAllSubs(false)">清空</view>
          <view class="emap-mini" hover-class="tap-hover" @tap="resetSubs">默认</view>
        </view>
        <label class="emap-hide-done">
          <switch :checked="hideDone" style="transform: scale(0.7)" @change="onHideDoneChange" />
          <text>隐藏已打卡</text>
        </label>
      </view>

      <view class="emap-layers">
        <view
          v-for="cat in layerTree"
          :key="cat.t"
          class="emap-cat"
          :class="{ 'emap-cat--open': expand[cat.t] }"
        >
          <view class="emap-cat__row" hover-class="tap-hover" @tap="toggleCat(cat)">
            <text class="emap-cat__arrow">{{ expand[cat.t] ? '▾' : '▸' }}</text>
            <text class="emap-cat__check" :style="{ borderColor: cat.color, color: cat.color }">{{ cat.state }}</text>
            <text class="emap-cat__name">{{ cat.name }}</text>
            <text class="emap-cat__count">{{ cat.count }}</text>
          </view>
          <view v-if="expand[cat.t]" class="emap-subs">
            <view
              v-for="sub in cat.subs"
              :key="sub.key"
              class="emap-sub"
              hover-class="tap-hover"
              @tap.stop="toggleSub(sub.key)"
            >
              <text class="emap-cat__check emap-sub__check" :style="{ borderColor: cat.color, color: cat.color }">{{ sub.on ? '✓' : '' }}</text>
              <text class="emap-sub__name">{{ sub.name }}</text>
              <text class="emap-sub__count">{{ sub.count }}</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <view v-if="searchHits.length" class="tool-panel">
      <view class="tool-panel__head">
        <text class="tool-panel__title">搜索结果</text>
        <text class="tool-panel__hint">命中 {{ searchHits.length }} 条，点条目定位</text>
      </view>
      <view
        v-for="hit in searchHits"
        :key="hit.id"
        class="emap-hit"
        hover-class="tap-hover"
        @tap="locateHit(hit)"
      >
        <text class="emap-hit__name">{{ hit.name }}</text>
        <text class="emap-hit__cat">{{ catNameOf(hit.t) }}</text>
        <text class="emap-hit__coord">X {{ hit.wx }}, Z {{ hit.wz }}</text>
      </view>
    </view>
  </tool-shell>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
// 地图数据必须物理放进分包目录（src/pages-explore/map/）：放 src/data/map 会被当作主包
// 公共 chunk 打进主包（763KB×2 直接顶爆 2MB 硬上限），分包专属资源遵循 uni-app 分包约定。
import { MAP_REGIONS, MAP_CATS, MAP_SUBMETA } from '@/pages-explore/map/regions.js';
import { expandRows } from '@/pages-explore/map/decode.js';
import { getCheckins, toggleCheckin } from '@/utils/map-checkin.js';
import ExploreMap from '@/components/explore-map/explore-map.vue';

// 按区域懒加载（vite 拆分包 chunk）
const LOADERS = {
  100: () => import('@/pages-explore/map/markers-100.js'),
  101: () => import('@/pages-explore/map/markers-101.js'),
  200: () => import('@/pages-explore/map/markers-200.js'),
  701: () => import('@/pages-explore/map/markers-701.js')
};

const rid = ref(100);
const markers = ref([]);
const keyword = ref('');
const hideDone = ref(false);
const selected = ref(null);
const expand = ref({});
const doneMap = ref({});
const mapRef = ref(null);

const regionCfg = computed(() => MAP_REGIONS[String(rid.value)] || null);

function defaultSubs() {
  const subs = {};
  Object.keys(MAP_SUBMETA).forEach((key) => {
    if (MAP_SUBMETA[key].d && !MAP_SUBMETA[key].h) subs[key] = true;
  });
  return subs;
}
const subs = ref(defaultSubs());

async function switchRegion(nextRid) {
  if (nextRid === rid.value && markers.value.length) return;
  rid.value = nextRid;
  selected.value = null;
  subs.value = defaultSubs();
  doneMap.value = toDoneMap(getCheckins(nextRid));
  const mod = (await LOADERS[nextRid]()).default;
  // 区域切换后异步返回的数据可能已过期
  if (rid.value !== nextRid) return;
  markers.value = expandRows(mod);
}

function toDoneMap(set) {
  const map = {};
  set.forEach((id) => { map[id] = true; });
  return map;
}

const filteredMarkers = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return markers.value.filter((m) => {
    if (!subs.value[m.t + '-' + m.sub]) return false;
    if (hideDone.value && doneMap.value[m.id]) return false;
    if (kw && m.name.toLowerCase().indexOf(kw) < 0) return false;
    return true;
  });
});

const regionTabs = computed(() => Object.keys(MAP_REGIONS).map((key) => ({
  rid: Number(key),
  name: MAP_REGIONS[key].name,
  count: Number(key) === rid.value ? markers.value.length : ''
})));

const totalText = computed(() => String(markers.value.length || 0));

// 图层树（两级）
const layerTree = computed(() => {
  const catCounts = {};
  const subCounts = {};
  markers.value.forEach((m) => {
    catCounts[m.t] = (catCounts[m.t] || 0) + 1;
    const key = m.t + '-' + m.sub;
    subCounts[key] = (subCounts[key] || 0) + 1;
  });
  return MAP_CATS.map((cat) => {
    const subsOfCat = Object.keys(MAP_SUBMETA)
      .filter((key) => Number(key.split('-')[0]) === cat.t)
      .map((key) => ({
        key,
        name: MAP_SUBMETA[key].n || key,
        count: subCounts[key] || 0,
        on: Boolean(subs.value[key])
      }));
    const onCount = subsOfCat.filter((s) => s.on).length;
    const state = !onCount ? '' : (onCount === subsOfCat.length ? '✓' : '◐');
    return {
      t: cat.t,
      name: cat.name,
      color: cat.color,
      count: catCounts[cat.t] || 0,
      state,
      subs: subsOfCat
    };
  });
});

const searchHits = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return [];
  return markers.value
    .filter((m) => m.name.toLowerCase().includes(kw))
    .slice(0, 50);
});

const selectedSub = computed(() => (selected.value ? MAP_SUBMETA[selected.value.t + '-' + selected.value.sub] : null));
const catName = computed(() => {
  const cat = MAP_CATS.find((c) => c.t === selected.value?.t);
  return cat ? cat.name : '';
});
const catColor = computed(() => {
  const cat = MAP_CATS.find((c) => c.t === selected.value?.t);
  return cat ? cat.color : '#9db0cf';
});
const subName = computed(() => (selectedSub.value ? selectedSub.value.n : ''));
const isDone = computed(() => Boolean(selected.value && doneMap.value[selected.value.id]));
const uvText = computed(() => {
  const m = selected.value;
  const R = regionCfg.value;
  if (!m || !R) return '';
  const k = R.origW / R.imgSize;
  return `${(m.x * k).toFixed(1)}, ${(m.y * k).toFixed(1)}`;
});
const extraKvs = computed(() => {
  const m = selected.value;
  if (!m || !m.extra) return [];
  const e = m.extra;
  const kvs = [];
  if (e.enemyId) kvs.push(['enemyId', e.enemyId]);
  if (e.petId) kvs.push(['petId', e.petId]);
  if (e.itemId) kvs.push(['itemId', e.itemId]);
  if (e.posId) kvs.push(['posId', e.posId]);
  if (e.spawnerId) kvs.push(['spawnerId', e.spawnerId]);
  if (e.gatherTypeName) kvs.push(['采集类', e.gatherTypeName + (e.rarity ? ' · ★' + e.rarity : '')]);
  if (e.timeLabel) kvs.push(['出没', e.timeLabel + (e.probability != null ? ' · ' + e.probability + '%' : '')]);
  if (e.recommendLevel) kvs.push(['推荐等级', e.recommendLevel]);
  if (e.bookName) kvs.push(['读物', e.bookName + (e.author ? ' · ' + e.author : '')]);
  if (e.areaName) kvs.push(['区域', e.areaName]);
  return kvs;
});
const enemyJump = computed(() => {
  const e = selected.value && selected.value.extra;
  return Boolean(e && e.enemyId);
});
const doneCount = computed(() => Object.keys(doneMap.value).length);
const pct = computed(() => (markers.value.length ? ((doneCount.value / markers.value.length) * 100).toFixed(1) : '0'));

const catNameOf = (t) => {
  const cat = MAP_CATS.find((c) => c.t === t);
  return cat ? cat.name : '';
};

// ---------- 交互 ----------
function onSelect(marker) {
  selected.value = marker;
}

function closePopup() {
  selected.value = null;
}

function toggleDone() {
  const m = selected.value;
  if (!m) return;
  const next = toggleCheckin(rid.value, m.id);
  const map = { ...doneMap.value };
  if (next) map[m.id] = true;
  else delete map[m.id];
  doneMap.value = map;
}

function copyCoords() {
  const m = selected.value;
  if (!m) return;
  uni.setClipboardData({ data: `${m.name} 世界坐标 X ${m.wx}, Y ${m.wy != null ? m.wy : '-'}, Z ${m.wz}` });
}

function jumpEnemy() {
  const e = selected.value && selected.value.extra;
  if (e && e.enemyId) uni.navigateTo({ url: `/pages/enemy/detail?id=enemy-${e.enemyId}` });
}

function locateHit(hit) {
  selected.value = hit;
  if (mapRef.value && mapRef.value.locate) mapRef.value.locate(hit);
}

function toggleSub(key) {
  subs.value = { ...subs.value, [key]: !subs.value[key] };
}

function toggleCat(cat) {
  const keys = layerTree.value.find((c) => c.t === cat.t)?.subs.map((s) => s.key) || [];
  const allOn = keys.every((key) => subs.value[key]);
  const next = { ...subs.value };
  keys.forEach((key) => {
    if (allOn) delete next[key];
    else next[key] = true;
  });
  subs.value = next;
}

function setAllSubs(on) {
  if (!on) { subs.value = {}; return; }
  const next = {};
  Object.keys(MAP_SUBMETA).forEach((key) => { next[key] = true; });
  subs.value = next;
}

function resetSubs() {
  subs.value = defaultSubs();
}

function onHideDoneChange(e) {
  hideDone.value = Boolean(e.detail && e.detail.value);
}

function onKeywordInput(event) {
  keyword.value = (event.detail && event.detail.value) || '';
}

function clearKeyword() {
  keyword.value = '';
}

// 面板展开时重算画布尺寸（层级变化后 selector 查询需要下一帧）
watch(rid, () => {
  selected.value = null;
});

switchRegion(100);

onShareAppMessage(() => shareCard('地图探索 · 奇波小助手', '/pages-explore/explore/explore'));
</script>

<style>
.emap-panel {
  position: relative;
}

.emap-pop {
  position: absolute;
  right: 16rpx;
  top: 16rpx;
  width: 46%;
  max-width: 560rpx;
  padding: 20rpx;
  border-radius: 20rpx;
  background: rgba(13, 22, 40, 0.96);
  border: 1rpx solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.35);
  z-index: 5;
}

.emap-pop__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.emap-pop__name {
  font-size: 28rpx;
  font-weight: 700;
  color: #e6ecf8;
}

.emap-pop__close {
  padding: 0 8rpx;
  color: #9db0cf;
  font-size: 30rpx;
}

.emap-pop__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8rpx;
  margin: 10rpx 0;
}

.emap-pop__chip {
  font-size: 20rpx;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.16);
  color: #9db0cf;
}

.emap-pop__chip--done {
  color: #28b37a;
  border-color: #28b37a;
}

.emap-pop__desc {
  display: block;
  font-size: 22rpx;
  color: #9db0cf;
  line-height: 1.5;
  margin: 6rpx 0 10rpx;
}

.emap-pop__kv {
  font-size: 22rpx;
  color: #9db0cf;
  margin-top: 4rpx;
}

.emap-pop__acts {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 14rpx;
}

.emap-pop__btn {
  font-size: 24rpx;
  padding: 8rpx 20rpx;
  border-radius: 12rpx;
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
}

.emap-progress {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin: 12rpx 0 4rpx;
}

.emap-progress__bar {
  flex: 1;
  height: 10rpx;
  border-radius: 999rpx;
  background: rgba(120, 140, 180, 0.18);
  overflow: hidden;
}

.emap-progress__fill {
  height: 100%;
  border-radius: 999rpx;
  background: linear-gradient(90deg, #28b37a, #38bdf8);
}

.emap-progress__pct {
  min-width: 70rpx;
  text-align: right;
  font-size: 22rpx;
  color: var(--ink-2, #5a6a78);
}

.emap-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10rpx 0 4rpx;
}

.emap-tools__btns {
  display: flex;
  gap: 10rpx;
}

.emap-mini {
  font-size: 22rpx;
  padding: 6rpx 18rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--line);
  color: var(--ink-2, #5a6a78);
}

.emap-hide-done {
  display: flex;
  align-items: center;
  gap: 4rpx;
  font-size: 22rpx;
  color: var(--ink-2, #5a6a78);
}

.emap-layers {
  margin-top: 8rpx;
}

.emap-cat__row {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 12rpx 6rpx;
  border-radius: 12rpx;
}

.emap-cat__arrow {
  width: 24rpx;
  font-size: 20rpx;
  color: var(--ink-3, #8a97a5);
}

.emap-cat__check {
  width: 30rpx;
  height: 30rpx;
  border-radius: 8rpx;
  border: 2rpx solid #888;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20rpx;
}

.emap-cat__name {
  flex: 1;
  font-size: 26rpx;
}

.emap-cat__count {
  font-size: 22rpx;
  color: var(--ink-3, #8a97a5);
}

.emap-subs {
  padding: 0 0 8rpx 46rpx;
}

.emap-sub {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 8rpx 6rpx;
}

.emap-sub__check {
  width: 26rpx;
  height: 26rpx;
}

.emap-sub__name {
  flex: 1;
  font-size: 24rpx;
  color: var(--ink-2, #5a6a78);
}

.emap-sub__count {
  font-size: 22rpx;
  color: var(--ink-3, #8a97a5);
}

.emap-hit {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 12rpx 6rpx;
  border-bottom: 1rpx dashed var(--line);
}

.emap-hit__name {
  flex: 1;
  font-size: 25rpx;
}

.emap-hit__cat {
  font-size: 20rpx;
  color: var(--ink-3, #8a97a5);
}

.emap-hit__coord {
  font-size: 20rpx;
  color: var(--ink-3, #8a97a5);
}
</style>

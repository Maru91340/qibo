<template>
  <view class="page hatch" :class="{ 'theme-dark': isDark }">
    <!-- 视图切换：孵化概率（默认，查询式） / 全部奇波蛋（图鉴式） -->
    <view class="seg">
      <view class="seg__btn" :class="{ 'seg__btn--on': view === 'prob' }" hover-class="tap-hover" @tap="setView('prob')">孵化概率</view>
      <view class="seg__btn" :class="{ 'seg__btn--on': view === 'all' }" hover-class="tap-hover" @tap="setView('all')">全部奇波蛋</view>
    </view>

    <!-- 筛选区（吸顶） -->
    <view class="filters">
      <view class="search">
        <text class="search__icon">🔍</text>
        <input class="search__input" :value="q" placeholder="搜蛋名 / 奇波名" placeholder-class="search__ph" @input="onSearch" />
        <text v-if="q" class="search__clear" @tap="clearQ">✕</text>
        <view v-if="view === 'all'" class="sorticon" hover-class="tap-hover" @tap="toggleSort">{{ sortDesc ? '↓' : '↑' }}</view>
      </view>
      <template v-if="view === 'prob'">
        <view class="chiprow">
          <view class="eggchip" hover-class="tap-hover" @tap="openSheet">
            <image v-if="selectedEgg" class="eggchip__img" :src="eggIconSrc(selectedEgg)" mode="aspectFit" @error="onEggError(selectedEgg, 'icon')" />
            <text class="eggchip__label" :class="{ 'eggchip__label--hint': !selectedEgg }">{{ selectedEgg ? selectedEgg.name : '选择蛋' }}</text>
            <text v-if="selectedEgg" class="eggchip__clear" @tap.stop="clearEgg">✕</text>
            <text class="eggchip__arrow">▾</text>
          </view>
          <scroll-view scroll-x class="chipscroll">
            <view class="chipsline">
              <view v-for="opt in starOpts" :key="opt.v" class="chip" :class="{ 'chip--on': star === opt.v }" hover-class="tap-hover" @tap="setStar(opt.v)">{{ opt.t }}</view>
            </view>
          </scroll-view>
        </view>
      </template>
      <template v-else>
        <view class="chiprow chiprow--stack">
          <text class="rowlabel">星级</text>
          <scroll-view scroll-x class="chipscroll">
            <view class="chipsline">
              <view v-for="opt in starOpts" :key="opt.v" class="chip" :class="{ 'chip--on': star === opt.v }" hover-class="tap-hover" @tap="setStar(opt.v)">{{ opt.t }}</view>
            </view>
          </scroll-view>
        </view>
        <view class="chiprow chiprow--stack">
          <text class="rowlabel">类别</text>
          <scroll-view scroll-x class="chipscroll">
            <view class="chipsline">
              <view v-for="opt in catOpts" :key="opt.v" class="chip" :class="{ 'chip--on': cat === opt.v }" hover-class="tap-hover" @tap="setCat(opt.v)">{{ opt.t }}</view>
            </view>
          </scroll-view>
        </view>
      </template>
    </view>

    <!-- A：孵化概率（查询式） -->
    <template v-if="view === 'prob'">
      <view v-if="!eggs.length" class="hintcard">数据加载中…若长时间为空，请稍后重进小程序。</view>
      <template v-else-if="!selectedEgg">
        <view class="hintcard">选择蛋或直接搜索，查看每颗蛋的孵化概率与获取途径；下方为全部蛋，按「多种结果 / 必得」分板块。</view>
        <view v-for="section in probSections" :key="section.key" class="sec">
          <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__t">{{ section.title }}</text><text class="sec-head__n">按稀有度 · {{ section.eggs.length }} 颗</text></view>
          <view class="egglist">
            <view v-for="egg in section.eggs" :key="egg.id" class="eggrow" hover-class="tap-hover" @tap="selectEgg(egg.id)">
              <view class="eggrow__iconbox"><image class="eggrow__img" :src="eggIconSrc(egg)" mode="aspectFit" @error="onEggError(egg, 'icon')" /></view>
              <view class="eggrow__body">
                <text class="eggrow__nm">{{ egg.name }}</text>
                <text class="eggrow__out">{{ candNote(egg) || egg.outcome }}</text>
              </view>
              <text class="eggrow__rar">{{ egg.rarity }}</text>
              <text class="eggrow__chev">›</text>
            </view>
          </view>
        </view>
        <view v-if="!probSections.length" class="empty">没有匹配的蛋</view>
      </template>
      <template v-else>
        <!-- 蛋信息卡 -->
        <view class="hero">
          <view class="hero__fav" hover-class="tap-hover" @tap="clearEgg">✕</view>
          <view class="hero__iconbox"><image class="hero__img" :src="eggIconSrc(selectedEgg)" mode="aspectFit" @error="onEggError(selectedEgg, 'icon')" /></view>
          <view class="hero__meta">
            <view class="hero__nm">{{ selectedEgg.name }}</view>
            <view class="hero__stars"><text class="hero__star">{{ '★'.repeat(selectedEgg.stars) }}</text><text class="hero__star-num">{{ selectedEgg.rarity }}</text></view>
            <view class="hero__chips">
              <text v-if="selectedEgg.elementName" class="hero__chip">{{ selectedEgg.elementName === '元素未解析' ? '元素随机' : selectedEgg.elementName + '属性' }}</text>
              <text class="hero__chip">{{ selectedEgg.category }}</text>
              <text v-if="selectedEgg.hatchTime" class="hero__chip">孵化 {{ selectedEgg.hatchTime }}</text>
              <text v-if="selectedEgg.hatchCost" class="hero__chip">{{ selectedEgg.hatchCost }}</text>
            </view>
            <view class="hero__outcome">{{ selectedEgg.outcome }}</view>
          </view>
        </view>

        <!-- 蛋内切换：概率一览（默认）/ 蛋档案 -->
        <view class="minitabs">
          <view class="minitab" :class="{ 'minitab--on': eggTab === 'prob' }" hover-class="tap-hover" @tap="setEggTab('prob')">概率一览</view>
          <view class="minitab" :class="{ 'minitab--on': eggTab === 'profile' }" hover-class="tap-hover" @tap="setEggTab('profile')">蛋档案</view>
        </view>

        <template v-if="eggTab === 'prob'">
          <view v-for="branch in selectedBranches" :key="branch.key + '-' + branch.poolId">
            <!-- 单候选且池 100%：分支头与「最高」徽章都是噪音，直接一行必得 -->
            <view v-if="!(branch.rows.length === 1 && branch.percent === 100)" class="branch-head"><text class="branch-head__lb">{{ branch.label || '孵化池' }} · {{ branch.rows.length }} 候选</text><text class="branch-head__pp">该池 {{ pctText(branch.percent) }}</text></view>
            <view class="cands">
              <view v-for="cand in branch.rows" :key="branch.key + '-' + cand.id + '-' + cand.name" class="cand" :class="{ 'cand--top': cand.percent === branch.top && branch.rows.length > 1 }" hover-class="tap-hover" @tap="goQibo(cand.name)">
                <image v-if="candIconSrc(cand.name)" class="cand__img" :src="candIconSrc(cand.name)" mode="aspectFit" lazy-load @error="onCandError(cand.name)" />
                <text v-else class="cand__glyph">{{ (cand.name || '?').slice(0, 1) }}</text>
                <view class="cand__body">
                  <view class="cand__nm">{{ cand.name }}</view>
                  <view v-if="!branch.single" class="cand__sub">池内占比 {{ pctText(cand.within) }}</view>
                  <view class="cand__bar"><view class="cand__fill" :style="{ width: cand.width + '%' }" /></view>
                </view>
                <text class="cand__pct">{{ pctText(cand.percent) }}</text>
                <text v-if="cand.percent === branch.top && branch.rows.length > 1" class="cand__badge">最高</text>
              </view>
            </view>
          </view>
          <view class="ht-note">点击候选奇波可查看图鉴详情。</view>
        </template>

        <template v-else>
          <view class="psec">
            <view class="psec-head"><view class="psec-head__bar" /><text class="psec-head__t">获取途径</text><text class="psec-head__en">SOURCES</text></view>
            <template v-if="selectedEgg.sources && selectedEgg.sources.length">
              <view v-for="(source, index) in selectedEgg.sources" :key="index" class="src">
                <view class="src__head"><text class="src__kind">{{ source.kind || '来源' }}</text><text class="src__title">{{ source.title }}</text></view>
                <view v-if="source.desc" class="src__desc">{{ source.desc }}</view>
              </view>
            </template>
            <view v-else class="src"><view class="src__desc">暂无获取途径数据</view></view>
          </view>
          <view class="psec">
            <view class="psec-head"><view class="psec-head__bar" /><text class="psec-head__t">图鉴描述</text><text class="psec-head__en">DESCRIPTION</text></view>
            <view v-if="selectedEgg.summary" class="eggsum">{{ selectedEgg.summary }}</view>
            <view v-if="descBody" class="eggdesc">{{ descBody }}</view>
          </view>
          <view class="psec">
            <view class="psec-head"><view class="psec-head__bar" /><text class="psec-head__t">候选速览</text><text class="psec-head__en">CANDIDATES</text></view>
            <view class="qgrid">
              <view v-for="cand in quickCands.list" :key="cand.label + '-' + cand.name" class="qcard" :class="{ 'qcard--top': cand.isTop }" hover-class="tap-hover" @tap="goQibo(cand.name)">
                <image v-if="candIconSrc(cand.name)" class="qcard__img" :src="candIconSrc(cand.name)" mode="aspectFit" lazy-load @error="onCandError(cand.name)" />
                <text v-else class="qcard__glyph">{{ (cand.name || '?').slice(0, 1) }}</text>
                <view class="qcard__nm">{{ cand.name }}</view>
                <view class="qcard__sub">{{ quickCands.multiBranch ? cand.label : '池内 ' + pctText(cand.within) }}</view>
                <view class="qcard__pp">{{ pctText(cand.percent) }}</view>
                <text v-if="cand.isTop" class="qcard__badge">最高</text>
              </view>
            </view>
          </view>
        </template>

        <view class="legal">
          <text class="legal__notice">{{ notice }}</text>
          <text v-if="dataVersion" class="legal__version">数据版本：{{ dataVersion }}</text>
        </view>
      </template>
    </template>

    <!-- B：全部奇波蛋（图鉴式） -->
    <template v-else>
      <view v-if="allEggs.length" class="grid">
        <view v-for="egg in allEggs" :key="egg.id" class="gcard" hover-class="tap-hover" @tap="selectFromGrid(egg.id)">
          <view class="gcard__iconbox"><image class="gcard__img" :src="eggIconSrc(egg)" mode="aspectFit" @error="onEggError(egg, 'icon')" /></view>
          <view class="gcard__nm">{{ egg.name }}</view>
          <view class="gcard__rar">{{ '★'.repeat(starsOf(egg)) }}</view>
          <view class="gcard__cat">{{ egg.category }}</view>
          <view v-if="String(egg.outcome || '').indexOf('必得') !== 0" class="gcard__out">{{ egg.outcome }}</view>
        </view>
      </view>
      <view v-else class="empty">没有匹配的蛋</view>
    </template>

    <!-- 蛋选择弹层（两板块，含选中态 + 清除选择） -->
    <view v-if="sheetOpen" class="mask" @tap="closeSheet">
      <view class="sheet" @tap.stop>
        <view class="sheet__head">
          <text class="sheet__title">选择奇波蛋</text>
          <text v-if="eggId" class="sheet__clear" @tap="clearEggFromSheet">清除选择</text>
          <text class="sheet__x" @tap="closeSheet">✕</text>
        </view>
        <scroll-view scroll-y class="sheet__scroll">
          <view v-for="section in probSections" :key="section.key" class="sec sec--sheet">
            <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__t">{{ section.title }}</text><text class="sec-head__n">按稀有度 · {{ section.eggs.length }} 颗</text></view>
            <view class="egglist">
              <view v-for="egg in section.eggs" :key="egg.id" class="eggrow" :class="{ 'eggrow--on': egg.id === eggId }" hover-class="tap-hover" @tap="selectEgg(egg.id)">
                <view class="eggrow__iconbox"><image class="eggrow__img" :src="eggIconSrc(egg)" mode="aspectFit" @error="onEggError(egg, 'icon')" /></view>
                <view class="eggrow__body">
                  <text class="eggrow__nm">{{ egg.name }}</text>
                  <text class="eggrow__out">{{ candNote(egg) || egg.outcome }}</text>
                </view>
                <text class="eggrow__rar">{{ egg.rarity }}</text>
                <text v-if="egg.id === eggId" class="eggrow__on">✓</text>
                <text class="eggrow__chev">›</text>
              </view>
            </view>
          </view>
          <view v-if="!probSections.length" class="empty">没有匹配的蛋</view>
        </scroll-view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue';
import { onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { useTheme } from '@/utils/theme.js';
import { useImageSources } from '@/utils/image-source.js';
import { goDetail } from '@/utils/nav.js';

const { isDark } = useTheme();
const view = ref('prob');
const eggId = ref('');
const eggTab = ref('prob');
const star = ref(0);
const cat = ref('');
const sortDesc = ref(true);
const q = ref('');
const sheetOpen = ref(false);

// getCatalog 读本地存储、非响应式：云端目录同步（catalog:updated）到达时强制重读，
// 否则首帧早于 prefetch 完成时 computed 永不重算，页面会一直停在空态
const catalogTick = ref(0);
const unsubscribeCatalog = onCatalogUpdate(() => { catalogTick.value += 1; });
onUnmounted(() => unsubscribeCatalog());

const data = computed(() => {
  catalogTick.value;
  return getCatalog('egg').data || {};
});
const eggs = computed(() => data.value.items || []);
const notice = computed(() => data.value.notice || '');
const dataVersion = computed(() => data.value.version || '');

const CATS = ['指定宠蛋', '地区蛋', '元素蛋', '闪耀蛋', '保底蛋'];
const starOpts = [
  { v: 0, t: '全部' },
  { v: 5, t: '5星' },
  { v: 4, t: '4星' },
  { v: 3, t: '3星' }
];
const catOpts = [{ v: '', t: '全部' }].concat(CATS.map((c) => ({ v: c, t: c })));

const { srcOf, onError: nextImageSource } = useImageSources();
function eggIconSrc(egg) { return egg ? srcOf(egg, 'egg', 'icon') : ''; }
function onEggError(egg, role) { nextImageSource(egg, role); }

// 候选奇波 join qibo 目录（collect 端核对 100% 覆盖；缺失渲染首字占位、不可跳转）
function normName(value) { return String(value || '').replace(/[\s「」『』]+/g, '').toLowerCase(); }
const qiboByName = computed(() => {
  const map = new Map();
  ((getCatalog('qibo').data || {}).items || []).forEach((entry) => {
    if (entry.name && !map.has(normName(entry.name))) map.set(normName(entry.name), entry);
  });
  return map;
});
function qiboOf(name) { return qiboByName.value.get(normName(name)) || null; }
function candIconSrc(name) {
  const entry = qiboOf(name);
  return entry ? srcOf(entry, 'qiboWiki', 'icon', { fallback: entry.icon || '' }) : '';
}
function onCandError(name) {
  const entry = qiboOf(name);
  if (entry) nextImageSource(entry, 'icon');
}
function goQibo(name) {
  const entry = qiboOf(name);
  if (!entry) return;
  goDetail('/pkg-qibo/detail?id=' + entry.id);
}

function eggHit(egg, kw) {
  if (!kw) return true;
  if (normName(egg.name).includes(kw) || normName(egg.outcome).includes(kw) || normName(egg.elementName).includes(kw)) return true;
  return (egg.branches || []).some((b) => (b.candidates || []).some((c) => normName(c.name).includes(kw)));
}
// 数字星级：新数据带 stars；旧云端/兜底数据只有 rarity 字符串，parseInt 兜底
function starsOf(egg) { return Number(egg.stars) || parseInt(String(egg.rarity || ''), 10) || 0; }
function candNote(egg) {
  const kw = normName(q.value);
  if (!kw) return '';
  const hits = [];
  (egg.branches || []).forEach((b) => (b.candidates || []).forEach((c) => {
    if (normName(c.name).includes(kw) && hits.indexOf(c.name) < 0) hits.push(c.name);
  }));
  return hits.length ? '含候选：' + hits.slice(0, 2).join('、') : '';
}
function inSection(egg) {
  return (star.value === 0 || starsOf(egg) === star.value) && eggHit(egg, normName(q.value));
}
function byRarity(a, b) { return (starsOf(b) - starsOf(a)) || a.name.localeCompare(b.name, 'zh'); }

// 两板块：多种结果的蛋 / 必得的蛋（板块内稀有度降序）
const probSections = computed(() => {
  const list = eggs.value.filter((egg) => inSection(egg)).sort(byRarity);
  const multi = list.filter((egg) => (egg.branches || []).some((b) => (b.candidates || []).length > 1));
  const fixed = list.filter((egg) => !(egg.branches || []).some((b) => (b.candidates || []).length > 1));
  return [
    { key: 'multi', title: '多种结果的蛋', eggs: multi },
    { key: 'fixed', title: '必得的蛋', eggs: fixed }
  ].filter((section) => section.eggs.length);
});

// 全部奇波蛋：星级+类别+搜索，排序方向可切换
const allEggs = computed(() => eggs.value
  .filter((egg) => (star.value === 0 || starsOf(egg) === star.value)
    && (!cat.value || egg.category === cat.value)
    && eggHit(egg, normName(q.value)))
  .sort((a, b) => (sortDesc.value ? byRarity(a, b) : (starsOf(a) - starsOf(b)) || a.name.localeCompare(b.name, 'zh'))));

const selectedEgg = computed(() => eggs.value.filter((entry) => entry.id === eggId.value)[0] || null);

// 分支候选：池内降序 + 概率条宽度（以分支最大值为满格）
const selectedBranches = computed(() => (selectedEgg.value?.branches || []).map((branch) => {
  const list = (branch.candidates || []).slice().sort((a, c) => c.percent - a.percent);
  const top = list.length ? list[0].percent : 0;
  const max = Math.max(...list.map((c) => Number(c.percent) || 0), 1);
  return {
    key: branch.key,
    poolId: branch.poolId,
    label: branch.label,
    percent: branch.percent,
    single: list.length === 1,
    top,
    rows: list.map((cand) => ({ ...cand, width: Math.max(12, Math.round(((Number(cand.percent) || 0) / max) * 100)) }))
  };
}));

// 蛋档案：描述拆分（body 首段与 summary 重复，去重）+ 候选速览（跨分支合并降序，最高并列全标）
const descBody = computed(() => {
  const raw = String(selectedEgg.value?.desc || '');
  const summary = String(selectedEgg.value?.summary || '').trim();
  return summary && raw.startsWith(summary) ? raw.slice(summary.length).trim() : raw;
});
const quickCands = computed(() => {
  const branches = selectedEgg.value?.branches || [];
  const all = [];
  branches.forEach((branch) => (branch.candidates || []).forEach((cand) => all.push({
    name: cand.name, percent: cand.percent, within: cand.within, label: branch.label || '孵化池'
  })));
  all.sort((a, b) => b.percent - a.percent);
  const top = all.length ? all[0].percent : 0;
  return { list: all.map((cand) => ({ ...cand, isTop: cand.percent === top })), multiBranch: branches.length > 1 };
});

function pctText(value) {
  const num = Math.round((Number(value) || 0) * 100) / 100;
  return num.toFixed(2).replace(/\.?0+$/, '') + '%';
}

function setView(v) { view.value = v; }
function setStar(v) { star.value = star.value === v ? 0 : v; }
function setCat(v) { cat.value = cat.value === v ? '' : v; }
function toggleSort() { sortDesc.value = !sortDesc.value; }
function onSearch(event) { q.value = (event.detail.value || '').trim(); }
function clearQ() { q.value = ''; }
function openSheet() { sheetOpen.value = true; }
function closeSheet() { sheetOpen.value = false; }
function selectEgg(id) {
  eggId.value = id;
  eggTab.value = 'prob';
  sheetOpen.value = false;
  uni.pageScrollTo({ scrollTop: 0, duration: 260 });
}
// 全部奇波蛋网格点卡：选中并切回孵化概率视图（此前只设 eggId 不切视图，看起来没反应）
function selectFromGrid(id) {
  eggId.value = id;
  eggTab.value = 'prob';
  view.value = 'prob';
  uni.pageScrollTo({ scrollTop: 0, duration: 260 });
}
function clearEgg() { eggId.value = ''; eggTab.value = 'prob'; }
function clearEggFromSheet() { clearEgg(); closeSheet(); }
function setEggTab(t) { eggTab.value = t; }

onShareAppMessage(() => shareCard(
  selectedEgg.value ? selectedEgg.value.name + ' · 孵化查询' : '孵化查询 · 奇波小助手',
  selectedEgg.value ? '/pages/hatch/detail?id=' + selectedEgg.value.id : '/pages/hatch/list'
));
onShareTimeline(() => ({ title: '孵化查询 · 奇波小助手' }));
</script>

<style>
.hatch { padding-bottom: 40rpx; }

/* 视图切换 */
.seg {
  display: flex; gap: 8rpx; margin: 16rpx 32rpx 20rpx;
  padding: 8rpx; background: var(--soft); border-radius: 999rpx;
}
.seg__btn {
  flex: 1; height: 72rpx; border-radius: 999rpx;
  display: flex; align-items: center; justify-content: center;
  color: var(--ink-2); font-size: 26rpx; font-weight: 600;
}
.seg__btn--on { background: #e0553f; color: #fff; font-weight: 700; }

/* 筛选区（吸顶）：背景必须实色，透明会让滚动内容从底下透出 */
.filters {
  position: sticky; top: 0; z-index: 5;
  padding: 16rpx 32rpx 16rpx;
  background: var(--bg, #f4f2ec);
  border-bottom: 1rpx solid var(--line);
}
.search {
  display: flex; align-items: center; gap: 16rpx;
  height: 80rpx; padding: 0 28rpx;
  background: var(--card-bg, #fff); border: 1rpx solid var(--line); border-radius: 999rpx;
}
.search__icon { font-size: 26rpx; }
.search__input { flex: 1; min-width: 0; font-size: 26rpx; color: var(--ink); }
.search__ph { color: var(--ink-3); }
.search__clear { color: var(--ink-3); font-size: 24rpx; padding: 0 8rpx; }
.sorticon {
  flex: none; width: 60rpx; height: 60rpx; border-radius: 999rpx;
  display: flex; align-items: center; justify-content: center;
  border: 1rpx solid var(--line); background: var(--soft); color: var(--ink-2);
  font-size: 28rpx; font-weight: 700;
}
.chiprow { display: flex; align-items: center; gap: 12rpx; margin-top: 16rpx; }
.chiprow--stack { margin-top: 16rpx; }
.eggchip {
  align-self: flex-start;
  display: flex; align-items: center; gap: 12rpx;
  height: 80rpx; padding: 0 24rpx; max-width: 100%;
  background: var(--card-bg, #fff); border: 1rpx solid var(--line); border-radius: 999rpx;
}
.eggchip__img { width: 48rpx; height: 48rpx; }
.eggchip__label { font-size: 26rpx; font-weight: 700; color: var(--ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.eggchip__label--hint { font-weight: 400; color: var(--ink-3); }
.eggchip__clear { color: var(--ink-3); font-size: 22rpx; padding: 0 4rpx; }
.eggchip__arrow { color: var(--ink-3); font-size: 24rpx; }
/* chip 行横向滑动：单行不换行，超出左右滑 */
.chipscroll { flex: 1; min-width: 0; white-space: nowrap; }
.chipsline { display: inline-flex; gap: 12rpx; padding-right: 16rpx; }
.chipsline .chip { flex-shrink: 0; }
.chip {
  height: 60rpx; padding: 0 24rpx; border-radius: 999rpx;
  display: flex; align-items: center;
  background: var(--card-bg, #fff); border: 1rpx solid var(--line);
  color: var(--ink-2); font-size: 22rpx;
}
.chip--on { background: #e0553f; border-color: #e0553f; color: #fff; font-weight: 700; }
.rowlabel { flex: none; width: 60rpx; font-size: 22rpx; color: var(--ink-3); }

/* 板块 + 蛋行（默认列表/弹层共用） */
.sec { margin: 20rpx 32rpx 0; }
.sec--sheet { margin: 12rpx 32rpx 0; }
.sec-head { display: flex; align-items: center; gap: 12rpx; height: 56rpx; }
.sec-head__bar { width: 8rpx; height: 30rpx; border-radius: 4rpx; background: #e0553f; }
.sec-head__t { font-size: 24rpx; font-weight: 700; color: var(--ink); }
.sec-head__n { font-size: 20rpx; color: var(--ink-3); }
.egglist { margin-top: 12rpx; }
.eggrow {
  display: flex; align-items: center; gap: 20rpx;
  height: 96rpx; padding: 0 24rpx; margin-bottom: 12rpx;
  background: var(--card-bg, #fff); border: 1rpx solid var(--line); border-radius: 20rpx;
}
.eggrow__iconbox {
  width: 64rpx; height: 64rpx; flex: none; border-radius: 12rpx;
  background: var(--soft); display: flex; align-items: center; justify-content: center;
}
.eggrow__img { width: 64rpx; height: 64rpx; }
.eggrow__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.eggrow__nm { font-size: 26rpx; font-weight: 600; color: var(--ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.eggrow__out { font-size: 20rpx; color: var(--ink-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.eggrow__rar { flex: none; font-size: 20rpx; font-weight: 700; color: #d9a514; }
.eggrow__chev { color: var(--ink-3); font-size: 26rpx; }
.eggrow--on { border-color: #e0553f; background: rgba(224, 85, 63, 0.08); }
.eggrow__on { color: #e0553f; font-size: 24rpx; font-weight: 700; }

.hintcard {
  margin: 8rpx 32rpx 0; padding: 24rpx; border-radius: 24rpx;
  background: rgba(224, 85, 63, 0.12); color: #c04232;
  font-size: 24rpx; line-height: 1.6;
}
.empty { margin: 48rpx 32rpx; text-align: center; color: var(--ink-3); font-size: 24rpx; }

/* 全部奇波蛋网格 */
.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20rpx; padding: 20rpx 32rpx 0; }
.gcard {
  background: var(--card-bg, #fff); border: 1rpx solid var(--line); border-radius: 24rpx;
  padding: 20rpx 16rpx 16rpx; text-align: center;
}
.gcard__iconbox {
  height: 128rpx; display: flex; align-items: center; justify-content: center;
  background: var(--soft); border-radius: 16rpx; margin-bottom: 8rpx;
}
.gcard__img { width: 128rpx; height: 128rpx; }
.gcard__nm { font-size: 24rpx; font-weight: 600; color: var(--ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.gcard__rar { font-size: 20rpx; color: #d9a514; }
.gcard__cat { font-size: 20rpx; color: var(--ink-3); }
.gcard__out { margin-top: 4rpx; font-size: 20rpx; color: var(--ink-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

/* 蛋信息卡 */
.hero {
  position: relative;
  display: flex; gap: 24rpx; align-items: center;
  margin: 8rpx 32rpx 0; padding: 24rpx;
  background: linear-gradient(135deg, #e0553f 0%, rgba(255, 255, 255, 0.08) 130%);
  border-radius: var(--radius-lg); color: #fff;
}
.hero__fav {
  position: absolute; top: 12rpx; right: 16rpx;
  width: 52rpx; height: 52rpx; line-height: 50rpx; text-align: center;
  border: 1rpx solid rgba(255, 255, 255, 0.55); border-radius: 50%;
  background: rgba(255, 255, 255, 0.14); color: #fff; font-size: 24rpx;
}
.hero__iconbox {
  width: 160rpx; height: 160rpx; flex: none;
  border: 2rpx solid rgba(255, 255, 255, 0.4); border-radius: 20rpx;
  background: rgba(255, 255, 255, 0.16);
  display: flex; align-items: center; justify-content: center;
}
.hero__img { width: 160rpx; height: 160rpx; }
.hero__meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10rpx; }
.hero__nm { font-size: 34rpx; font-weight: 700; overflow-wrap: anywhere; }
.hero__stars { display: flex; align-items: center; gap: 4rpx; }
.hero__star { color: #ffd76e; font-size: 24rpx; }
.hero__star-num { margin-left: 6rpx; color: rgba(255, 255, 255, 0.85); font-size: 20rpx; }
.hero__chips { display: flex; flex-wrap: wrap; gap: 8rpx; }
.hero__chip { padding: 2rpx 16rpx; border-radius: 999rpx; background: rgba(255, 255, 255, 0.2); font-size: 20rpx; }
.hero__outcome { padding: 10rpx 18rpx; border-radius: 12rpx; background: rgba(255, 255, 255, 0.14); font-size: 24rpx; font-weight: 700; }

/* 蛋内切换 */
.minitabs { display: flex; gap: 16rpx; margin: 24rpx 32rpx 0; }
.minitab {
  flex: 1; height: 68rpx; border-radius: 20rpx;
  display: flex; align-items: center; justify-content: center;
  border: 1rpx solid var(--line); background: var(--card-bg, #fff); color: var(--ink-2);
  font-size: 24rpx; font-weight: 600;
}
.minitab--on { background: #e0553f; border-color: #e0553f; color: #fff; }

/* 分支候选 */
.branch-head { display: flex; align-items: baseline; gap: 16rpx; margin: 24rpx 32rpx 12rpx; }
.branch-head__lb { font-size: 24rpx; font-weight: 700; color: var(--ink-2); }
.branch-head__pp { font-size: 20rpx; color: var(--ink-3); }
.cands { margin: 0 32rpx; }
.cand {
  position: relative;
  display: flex; align-items: center; gap: 20rpx;
  padding: 16rpx 24rpx; margin-bottom: 16rpx;
  border: 1rpx solid var(--line); border-radius: 20rpx; background: var(--card-bg, #fff);
}
.cand--top { border: 2rpx solid #e0553f; background: #fff8f6; }
.theme-dark .cand--top { background: rgba(224, 85, 63, 0.14); }
.cand__img { width: 72rpx; height: 72rpx; flex: none; border-radius: 12rpx; background: var(--soft); }
.cand__glyph {
  width: 72rpx; height: 72rpx; flex: none; border-radius: 12rpx;
  display: flex; align-items: center; justify-content: center;
  background: var(--soft); color: var(--ink-2); font-size: 34rpx; font-weight: 800;
}
.cand__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.cand__nm { font-size: 26rpx; font-weight: 600; color: var(--ink); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.cand__sub { font-size: 20rpx; color: var(--ink-3); }
.cand__bar { height: 14rpx; border-radius: 999rpx; background: rgba(224, 85, 63, 0.14); overflow: hidden; }
.cand__fill { height: 100%; border-radius: 999rpx; background: linear-gradient(90deg, #e88a6a, #e0553f); }
.cand__pct { flex: none; font-size: 28rpx; font-weight: 800; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.cand--top .cand__pct { color: #c04232; }
.cand__badge {
  position: absolute; top: -14rpx; right: 20rpx;
  height: 36rpx; line-height: 36rpx; padding: 0 16rpx;
  border-radius: 999rpx; background: #e0553f; color: #fff;
  font-size: 20rpx; font-weight: 700;
}
.ht-note { margin: 4rpx 32rpx 0; color: var(--ink-3); font-size: 20rpx; }

/* 蛋档案 */
.psec { margin: 20rpx 32rpx 0; }
.psec-head { display: flex; align-items: center; gap: 12rpx; height: 52rpx; }
.psec-head__bar { width: 8rpx; height: 28rpx; border-radius: 4rpx; background: #e0553f; }
.psec-head__t { font-size: 24rpx; font-weight: 700; color: var(--ink); }
.psec-head__en { padding: 2rpx 14rpx; border-radius: 999rpx; background: rgba(224, 85, 63, 0.14); color: #c04232; font-size: 18rpx; font-weight: 600; letter-spacing: 2rpx; }
.src { padding: 16rpx 20rpx; margin-top: 12rpx; border-radius: 16rpx; background: var(--soft); border: 1rpx solid var(--line); }
.src__head { display: flex; align-items: center; gap: 16rpx; }
.src__kind { flex: none; padding: 2rpx 16rpx; border-radius: 999rpx; background: rgba(224, 85, 63, 0.14); color: #c04232; font-size: 20rpx; font-weight: 700; }
.src__title { font-size: 24rpx; font-weight: 600; color: var(--ink); }
.src__desc { margin-top: 8rpx; font-size: 20rpx; color: var(--ink-2); line-height: 1.6; }
.eggsum { margin-top: 12rpx; font-size: 24rpx; font-weight: 600; color: var(--ink); }
.eggdesc { margin-top: 8rpx; font-size: 22rpx; color: var(--ink-2); line-height: 1.7; white-space: pre-wrap; }

/* 候选速览（一行 3~4 个自适应） */
.qgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(172rpx, 1fr)); gap: 16rpx; margin-top: 12rpx; }
.qcard {
  position: relative; padding: 16rpx 8rpx 14rpx;
  background: var(--card-bg, #fff); border: 1rpx solid var(--line); border-radius: 20rpx;
  text-align: center;
}
.qcard--top { border: 2rpx solid #e0553f; background: #fff8f6; }
.theme-dark .qcard--top { background: rgba(224, 85, 63, 0.14); }
.qcard__img { width: 80rpx; height: 80rpx; border-radius: 16rpx; background: var(--soft); }
.qcard__glyph {
  width: 80rpx; height: 80rpx; margin: 0 auto; border-radius: 16rpx;
  display: flex; align-items: center; justify-content: center;
  background: var(--soft); color: var(--ink-2); font-size: 32rpx; font-weight: 800;
}
.qcard__nm { font-size: 20rpx; font-weight: 600; color: var(--ink); margin-top: 8rpx; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.qcard__sub { font-size: 18rpx; color: var(--ink-3); margin-top: 2rpx; }
.qcard__pp { font-size: 22rpx; font-weight: 800; color: var(--ink-2); margin-top: 4rpx; font-variant-numeric: tabular-nums; }
.qcard--top .qcard__pp { color: #c04232; }
.qcard__badge {
  position: absolute; top: -12rpx; right: 8rpx;
  height: 32rpx; line-height: 32rpx; padding: 0 12rpx;
  border-radius: 999rpx; background: #e0553f; color: #fff;
  font-size: 18rpx; font-weight: 700;
}

/* 免责页脚 */
.legal { margin: 32rpx 32rpx 0; display: flex; flex-direction: column; gap: 8rpx; }
.legal__notice { color: var(--ink-3); font-size: 20rpx; line-height: 1.6; }
.legal__version { color: var(--ink-3); font-size: 20rpx; }

/* 蛋选择弹层 */
.mask {
  position: fixed; inset: 0; z-index: 20;
  background: rgba(0, 0, 0, 0.45);
  display: flex; align-items: flex-end; justify-content: center;
}
.sheet {
  width: 100%; max-height: 72vh; overflow: hidden;
  background: var(--bg, #f4f2ec); border-radius: 32rpx 32rpx 0 0;
  padding-bottom: calc(24rpx + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
}
.sheet__head { display: flex; align-items: center; padding: 24rpx 32rpx 8rpx; }
.sheet__title { font-size: 30rpx; font-weight: 700; color: var(--ink); }
.sheet__clear { margin-left: auto; font-size: 24rpx; color: #c04232; padding: 8rpx 16rpx; }
.sheet__x { font-size: 30rpx; color: var(--ink-3); padding: 8rpx 0 8rpx 16rpx; }
/* MP scroll-view 需要显式高度才会滚动，max-height 无效 */
.sheet__scroll { height: calc(72vh - 130rpx); }
</style>

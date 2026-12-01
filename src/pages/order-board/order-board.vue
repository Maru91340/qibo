<template>
  <view class="page" :class="{ 'theme-dark': isDark }">
    <!-- 日期栏（页面最顶部）：徽章直接标明是今日还是截止某日，避免把旧行情误认成当天 -->
    <view class="ob-datebar">
      <text class="ob-datebar__label">行情日期 · {{ dateLabel }}</text>
      <text v-if="remote" class="ob-datebar__badge" :class="isForecast ? 'ob-datebar__badge--forecast' : (isToday ? 'ob-datebar__badge--today' : 'ob-datebar__badge--stale')">{{ isForecast ? '今日预告' : (isToday ? '今日行情' : '数据截止 ' + dateLabel) }}</text>
    </view>

    <!-- 刷新倒计时：压成一行，不抢三卡的视觉重心 -->
    <view class="ob-refresh">
      <text class="ob-refresh__clock">◷</text>
      <text class="ob-refresh__title">距下次刷新</text>
      <text class="ob-refresh__dur">{{ refreshH }}:{{ refreshM }}</text>
      <text class="ob-refresh__next">每日更新 · 下次 {{ refreshNext }}</text>
    </view>

    <!-- 三卡概览：字体/配色/顶边线严格对齐 HTML 原型；加载失败时隐藏，避免半空空壳 -->
    <view v-if="remote" class="ob-cards">
      <view class="ob-card ob-card--red">
        <view class="ob-card__k">{{ isForecast ? '今日预告商品' : '今日最高涨幅' }}</view>
        <view v-if="isForecast" class="ob-card__v ob-card__v--name">{{ forecastTop ? forecastTop.name : '--' }}</view>
        <view v-else class="ob-card__v">+{{ maxRise }}%</view>
        <view class="ob-card__u">{{ isForecast ? forecastCount + ' 款 · 涨幅待公布' : todayCount + ' 种货物涨价' }}</view>
        <view v-if="!isForecast" class="ob-card__spark">
          <view class="ob-card__spark-bar" v-for="(h, i) in sparkBars" :key="i" :style="{ height: h + 'rpx' }"></view>
        </view>
      </view>
      <view class="ob-card ob-card--gold">
        <view class="ob-card__k">{{ eventCardLabel }}</view>
        <view class="ob-card__v">{{ nextEvent }}</view>
        <view class="ob-card__u">{{ eventCardSub }}</view>
      </view>
      <view class="ob-card ob-card--blue ob-card--goods">
        <view class="ob-card__k">收益最高商品</view>
        <view v-if="topAll.length" class="ob-card__goods">
          <image class="ob-card__goods-img" :src="topAll[0].image" mode="aspectFit" />
          <view class="ob-card__goods-info">
            <text class="ob-card__goods-name">{{ topAll[0].name }}</text>
            <text class="ob-card__goods-price">{{ topAll[0].price }}<text class="ob-card__goods-unit">硬币</text></text>
          </view>
        </view>
        <view v-else class="ob-card__v">--</view>
        <view class="ob-card__u">{{ isForecast ? '今日预告' : (isToday ? '今日' : dateLabel) }} · {{ isForecast ? '按基础价' : '按收购价' }}</view>
      </view>
    </view>

    <view v-if="!remote" class="ob-empty">
      <text class="ob-empty__title">行情暂时没能加载</text>
      <text class="ob-empty__text">{{ loadError || '稍后再试一次吧' }}</text>
      <text class="ob-empty__retry" hover-class="ob-empty__retry--hover" @tap="reload">重新加载</text>
    </view>

    <template v-else>
      <!-- 四个分页：今日主题 / 明日预告 / 收益最高 / 售价表 -->
      <view class="ob-tabs">
        <view v-for="tab in visibleTabs" :key="tab.key" class="ob-tab" :class="{ 'ob-tab--on': activeTab === tab.key }" hover-class="ob-tab--hover" @tap="switchTab(tab.key)">
          {{ tab.label }}
        </view>
      </view>

      <!-- 今日主题 -->
      <view v-if="activeTab === 'today'" class="ob-panel">
        <view class="ob-flash">
          <view class="ob-flash__tag">今日主题 · {{ todayTheme }}</view>
          <text class="ob-flash__text">{{ todayDesc }}</text>
        </view>
        <view class="ob-sec-h">
          <text class="ob-sec-h__title">{{ isForecast ? '今日预告涨价货物' : '今日涨价货物' }}</text>
          <text class="ob-sec-h__hint">{{ isForecast ? todayRows.length + ' 款 · 涨幅待公布' : todayRows.length + ' 种 · 最高 +' + maxRise + '%' }}</text>
        </view>
        <scroll-view class="ob-chips" scroll-x>
          <view
            v-for="opt in gradeOptions"
            :key="opt.key"
            class="ob-chip"
            :class="{ 'ob-chip--on': todayGrade === opt.key }"
            hover-class="ob-chip--hover"
            @tap="setTodayGrade(opt.key)"
          >{{ opt.label }}</view>
        </scroll-view>
        <view class="ob-filter-state">当前筛选：{{ gradeLabel(todayGrade) }} · 匹配 {{ todayRows.length }} 种</view>
        <view v-if="isForecast" class="ob-legend ob-legend--top">
          <text>今日预告名单来自昨日快照，涨幅暂未公布</text>
          <text>基础价 = 平时售价；官方公布涨幅后再更新收益</text>
        </view>
        <view v-else class="ob-legend ob-legend--top">
          <text>收购价 = 今天卖能拿到的硬币</text>
          <text>基础价 = 平时售价（划线数字）</text>
          <text>涨幅 = 相对基础价的上涨比例</text>
        </view>
        <view class="ob-rows">
          <view v-for="(row, i) in todayRows" :key="'t' + i" class="orow">
            <image class="orow__img" :src="row.image" mode="aspectFit" />
            <view class="orow__main">
              <view class="orow__name">
                <text class="orow__name-text">{{ row.name }}</text>
                <text class="orow__badge" :class="row.grade === '单品' ? 'orow__badge--blue' : 'orow__badge--gold'">{{ row.grade }}</text>
              </view>
              <text class="orow__meta">{{ tagText(row.event) }}</text>
              <view v-if="!isForecast" class="orow__grades">
                <text class="orow__g">涨幅 <text class="orow__g-up">+{{ row.rise }}%</text></text>
                <text class="orow__g">基础 {{ row.base }}</text>
              </view>
            </view>
            <view class="orow__price">
              <text v-if="isForecast" class="orow__now orow__now--base">{{ row.base }}</text>
              <text v-if="isForecast" class="orow__flat">基础价</text>
              <template v-else>
                <text class="orow__now">{{ row.price }}</text>
                <text class="orow__up">▲ +{{ row.rise }}%</text>
                <text class="orow__base">{{ row.base }}</text>
              </template>
            </view>
          </view>
        </view>
        <view class="ob-legend">
          <text>{{ isForecast ? '今日预告涨幅' : '收购行情涨幅' }}</text>
          <text>{{ isForecast ? '涨幅以游戏内公布为准，不推测百分比' : '售价为客户端公式计算值，非成交回执' }}</text>
        </view>
      </view>

      <!-- 明日预告 -->
      <view v-else-if="activeTab === 'next'" class="ob-panel">
        <view class="ob-flash">
          <view class="ob-flash__tag">明日事件 · {{ nextTheme }}</view>
          <text class="ob-flash__text">{{ nextDesc }}</text>
        </view>
        <view class="ob-sec-h">
          <text class="ob-sec-h__title">明日收购名单</text>
          <text class="ob-sec-h__hint">{{ nextRows.length }} 款 · 按配置列出</text>
        </view>
        <scroll-view class="ob-chips" scroll-x>
          <view
            v-for="opt in gradeOptions"
            :key="opt.key"
            class="ob-chip"
            :class="{ 'ob-chip--on': nextGrade === opt.key }"
            hover-class="ob-chip--hover"
            @tap="setNextGrade(opt.key)"
          >{{ opt.label }}</view>
        </scroll-view>
        <view class="ob-filter-state">当前筛选：{{ gradeLabel(nextGrade) }} · 匹配 {{ nextRows.length }} 种</view>
        <view class="ob-rows">
          <view v-for="(row, i) in nextRows" :key="'n' + i" class="orow">
            <image class="orow__img" :src="row.image" mode="aspectFit" />
            <view class="orow__main">
              <view class="orow__name">
                <text class="orow__name-text">{{ row.name }}</text>
                <text class="orow__badge" :class="row.grade === '单品' ? 'orow__badge--blue' : 'orow__badge--gold'">{{ row.grade }}</text>
              </view>
              <text class="orow__meta">{{ tagText(row.event) || '待更新' }}</text>
            </view>
            <view class="orow__price">
              <text class="orow__flat">涨幅未公布</text>
            </view>
          </view>
        </view>
        <view class="ob-note ob-note--inner">
          <text class="ob-note__title">备料思路</text>
          <text class="ob-note__line">· 明日涨幅未公布，页面只展示名单，不虚构百分比。</text>
          <text class="ob-note__line">· 按名单提前准备基础材料，等今日收盘后确认涨幅再决定投放量。</text>
          <text class="ob-note__line">· 订单可积攒，留意出货箱午夜 12 点打包、次日 4 点结算。</text>
        </view>
      </view>

      <!-- 收益最高 -->
      <view v-else-if="activeTab === 'rec'" class="ob-panel">
        <view class="ob-flash">
          <view class="ob-flash__tag">收益最高 · {{ isForecast ? '今日预告' : (isToday ? '今日' : dateLabel) }}行情</view>
          <text class="ob-flash__text">{{ isForecast ? '按基础价取今日预告名单中价值最高的货物；涨幅暂未公布，不做收益推算。' : ('按收购价取收益最高的货物；' + (isToday ? '今日行情已更新，直接展示涨价后收购价。' : '今日行情未更新，展示最近一日（' + dateLabel + '）基础价。')) }}</text>
        </view>
        <view class="ob-sec-h">
          <text class="ob-sec-h__title">{{ isForecast ? '预告价值最高货物' : '收益最高货物' }}</text>
          <text class="ob-sec-h__hint">按{{ isForecast ? '基础价' : '收购价' }}降序 · 取前 {{ topRows.length }}</text>
        </view>
        <scroll-view class="ob-chips" scroll-x>
          <view
            v-for="opt in gradeOptions"
            :key="opt.key"
            class="ob-chip"
            :class="{ 'ob-chip--on': recGrade === opt.key }"
            hover-class="ob-chip--hover"
            @tap="setRecGrade(opt.key)"
          >{{ opt.label }}</view>
        </scroll-view>
        <view class="ob-filter-state">当前筛选：{{ gradeLabel(recGrade) }} · 匹配 {{ recFilteredCount }} 种</view>
        <view class="ob-rows">
          <view v-for="(row, i) in topRows" :key="'r' + i" class="orow">
            <view class="orow__rank" :class="{ 'orow__rank--top': i < 3 }">{{ i + 1 }}</view>
            <image class="orow__img" :src="row.image" mode="aspectFit" />
            <view class="orow__main">
              <view class="orow__name">
                <text class="orow__name-text">{{ row.name }}</text>
                <text class="orow__badge" :class="row.grade === '单品' ? 'orow__badge--blue' : 'orow__badge--gold'">{{ row.grade }}</text>
                <text class="orow__badge" :class="isForecast || isToday ? 'orow__badge--today' : 'orow__badge--yest'">{{ isForecast ? '今日预告' : (isToday ? '今日' : dateLabel) }}</text>
              </view>
              <text class="orow__meta">{{ isForecast ? '基础价 · 涨幅待公布' : (isToday ? '涨价后收购价' : '基础价') }} · 基础 {{ row.base }}<text v-if="!isForecast && isToday"> · 涨幅 +{{ row.rise }}%</text></text>
            </view>
            <view class="orow__price">
              <text class="orow__now" :class="isForecast ? 'orow__now--base' : 'orow__now--earn'">{{ row.price }}</text>
              <text class="orow__flat">{{ isForecast ? '基础价' : '硬币' }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 售价表 -->
      <view v-else class="ob-panel">
        <view class="ob-flash">
          <view class="ob-flash__tag">基础数据</view>
          <text class="ob-flash__text">交易站基础售价（未涨价口径），用于计算涨价后收益。</text>
        </view>
        <view class="ob-sec-h">
          <text class="ob-sec-h__title">料理基础售价</text>
          <text class="ob-sec-h__hint">{{ shelfRows.length }} 款 · 基础售价</text>
        </view>
        <scroll-view class="ob-chips" scroll-x>
          <view
            v-for="opt in shelfOptions"
            :key="opt.key"
            class="ob-chip"
            :class="{ 'ob-chip--on': shelfGrade === opt.key }"
            hover-class="ob-chip--hover"
            @tap="setShelfGrade(opt.key)"
          >{{ opt.label }}</view>
        </scroll-view>
        <view class="ob-filter-state">当前筛选：{{ shelfLabel }} · 匹配 {{ shelfRows.length }} 款</view>
        <view class="ob-rows">
          <view v-for="(row, i) in shelfRows" :key="'a' + i" class="orow">
            <image class="orow__img" :src="row.image" mode="aspectFit" />
            <view class="orow__main">
              <view class="orow__name">
                <text class="orow__name-text">{{ row.name }}</text>
                <text class="orow__badge orow__badge--blue">{{ row.rarity || row.category }}</text>
              </view>
              <text class="orow__meta">{{ row.category || '料理' }}</text>
            </view>
            <view class="orow__price">
              <text class="orow__now">{{ row.priceText }}</text>
              <text class="orow__flat">硬币</text>
            </view>
          </view>
        </view>
      </view>
    </template>

    <view class="ob-note">
      <text class="ob-note__title">说明</text>
      <text class="ob-note__line">· 每日 04:00 更新，收购价以游戏内「行商手记」为准。</text>
      <text class="ob-note__line">· 顶部日期为当前行情日期；当日数据未就绪时展示「今日预告」，来源是昨日快照中的明日名单。</text>
      <text class="ob-note__line">· 预告阶段只有基础价、没有涨幅，页面不推测百分比；官方公布后自动切换为真实行情。</text>
      <text v-if="!isForecast" class="ob-note__line">· 收购价 = 基础价 ×（1 + 涨幅），为客户端公式计算值，非成交回执。</text>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onShow, onUnload, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { useTheme } from '@/utils/theme.js';
import { fetchOrderBoard } from '@/services/order-board.js';

const { isDark } = useTheme();

// 订单看板刷新倒计时：每日 04:00 重置
const refreshH = ref('00');
const refreshM = ref('00');
const refreshNext = ref('');
let refreshTimer = null;
function tickRefresh() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(4, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  const mins = Math.floor(Math.max(0, next - now) / 60000);
  const p = (n) => String(n).padStart(2, '0');
  refreshH.value = p(Math.floor(mins / 60));
  refreshM.value = p(mins % 60);
  refreshNext.value = p(next.getMonth() + 1) + '/' + p(next.getDate()) + ' 04:00';
}

const tabs = [
  { key: 'today', label: '今日主题' },
  { key: 'next', label: '明日预告' },
  { key: 'rec', label: '收益最高' },
  { key: 'all', label: '售价表' }
];
const gradeOptions = [
  { key: 'all', label: '全部品质' },
  { key: '普通', label: '普通' },
  { key: '优质', label: '优质' },
  { key: '卓越', label: '卓越' },
  { key: '完美', label: '完美' },
  { key: '臻品', label: '臻品' },
  { key: '单品', label: '单品' }
];
const activeTab = ref('today');
// 四个分页各自独立的筛选状态，互不干扰
const todayGrade = ref('all');
const nextGrade = ref('all');
const recGrade = ref('all');
const shelfGrade = ref('all');
function switchTab(key) { activeTab.value = key; }
function setTodayGrade(key) { todayGrade.value = key; }
function setNextGrade(key) { nextGrade.value = key; }
function setRecGrade(key) { recGrade.value = key; }
function setShelfGrade(key) { shelfGrade.value = key; }
function gradeLabel(key) {
  const opt = gradeOptions.find((x) => x.key === key);
  return opt ? opt.label : '全部品质';
}

const curDay = ref('today');
const isToday = computed(() => curDay.value === 'today');
// 预告态：源站当日行情未更新，用昨日快照里的「明日预告」顶上——那份名单本来就是今天的数据。
const isForecast = computed(() => Boolean(remote.value && remote.value.forecast));
const statDate = ref('');
const displayDate = computed(() => (isForecast.value && remote.value.forecastDate ? remote.value.forecastDate : statDate.value));
const dateLabel = computed(() => (displayDate.value ? displayDate.value.slice(5) : '--'));
// 预告态没有真正的「明日预告」（快照里只有对今天的预告），隐藏该 tab；
// 源站转正、今日行情入库后自动恢复四个 tab。
const visibleTabs = computed(() => (isForecast.value ? tabs.filter((t) => t.key !== 'next') : tabs));
const updatedAt = ref('');
// 依赖 seed：SQL 是唯一数据源，拉取失败显示空列表 + 重试按钮，不用静态兜底
const remote = ref(null);
const loadError = ref('');
const loading = ref(false);

// 全部从云端拉取的行情派生，无写死值
const todayCount = computed(() => (remote.value ? remote.value.today.length : 0));
const maxRise = computed(() => {
  if (!remote.value || !remote.value.today.length) return '--';
  return Math.max.apply(null, remote.value.today.map((x) => Number(x.rise) || 0));
});
// 预告态：快照的 next 行就是对今天的预告，拿它当 today tab 的数据源；涨幅未公布，按基础价排。
const forecastCount = computed(() => (remote.value ? remote.value.next.length : 0));
const forecastTop = computed(() => {
  if (!remote.value || !remote.value.next.length) return null;
  return remote.value.next.slice().sort((a, b) => (Number(b.base) || 0) - (Number(a.base) || 0))[0];
});
const todayRows = computed(() => {
  if (!remote.value) return [];
  if (isForecast.value) {
    return remote.value.next
      .filter((x) => todayGrade.value === 'all' || x.grade === todayGrade.value)
      .slice()
      .sort((a, b) => (Number(b.base) || 0) - (Number(a.base) || 0));
  }
  return remote.value.today
    .filter((x) => todayGrade.value === 'all' || x.grade === todayGrade.value)
    .slice()
    .sort((a, b) => (Number(b.rise) || 0) - (Number(a.rise) || 0) || (Number(b.price) || 0) - (Number(a.price) || 0));
});
const nextRows = computed(() => {
  if (!remote.value) return [];
  return remote.value.next
    .filter((x) => nextGrade.value === 'all' || x.grade === nextGrade.value)
    .slice();
});
// 收益最高：先按筛选过滤，再排序取前 6；三卡仍用全量 topAll。
// 预告态用 next 名单 + 基础价（源站未公布涨幅，不能把昨日收购价冒充今日收益）。
function sortedTop(grade) {
  if (!remote.value) return [];
  const src = isForecast.value ? remote.value.next : remote.value.today;
  return src
    .filter((x) => grade === 'all' || x.grade === grade)
    .map((x) => ({
      name: x.name, image: x.image, grade: x.grade,
      base: Number(x.base) || 0, rise: Number(x.rise) || 0,
      price: isForecast.value ? (Number(x.base) || 0) : (Number(x.price) || Number(x.base) || 0)
    }))
    .sort((a, b) => b.price - a.price);
}
const topAll = computed(() => sortedTop('all').slice(0, 6));
const recFilteredCount = computed(() => sortedTop(recGrade.value).length);
const topRows = computed(() => sortedTop(recGrade.value).slice(0, 6));
// 售价表：按商品聚合今日行情的基础价，图标/稀有度取商品底库
const allRows = computed(() => {
  if (!remote.value) return [];
  const map = {};
  remote.value.today.forEach((x) => {
    const key = x.name;
    if (!map[key]) map[key] = { name: key, image: x.image, rarity: '', category: '', sort: 9999, min: Infinity, max: 0 };
    const b = Number(x.base) || 0;
    if (b < map[key].min) map[key].min = b;
    if (b > map[key].max) map[key].max = b;
  });
  remote.value.goods.forEach((g) => {
    if (!map[g.name]) map[g.name] = { name: g.name, image: g.icon, rarity: g.rarity, category: g.category, sort: g.sort, min: 0, max: 0 };
    else {
      map[g.name].image = g.icon || map[g.name].image;
      map[g.name].rarity = g.rarity;
      map[g.name].category = g.category;
      map[g.name].sort = g.sort;
    }
  });
  return Object.values(map)
    .sort((a, b) => (Number(a.sort) || 9999) - (Number(b.sort) || 9999) || String(a.name).localeCompare(String(b.name), 'zh'))
    .map((x) => Object.assign({}, x, {
      priceText: x.min === x.max || !x.min ? String(x.max || x.min || 0) : (x.min + '~' + x.max)
    }));
});
// 售价表按稀有度/分类筛选：选项从底库实际值生成，不写死
const shelfOptions = computed(() => {
  const set = new Set();
  allRows.value.forEach((x) => { if (x.rarity) set.add(x.rarity); });
  return [{ key: 'all', label: '全部' }].concat(Array.from(set).sort().map((x) => ({ key: x, label: x })));
});
const shelfRows = computed(() => allRows.value.filter((x) => shelfGrade.value === 'all' || x.rarity === shelfGrade.value));
const shelfLabel = computed(() => {
  const opt = shelfOptions.value.find((x) => x.key === shelfGrade.value);
  return opt ? opt.label : '全部';
});

// 主题与说明：从行情 event_name 聚合，运营改库即生效，不写死文案
function eventParts(rows) {
  const set = new Set();
  (rows || []).forEach((r) => {
    String(r.event || '').split(/[、,，]/).forEach((s) => { const t = s.trim(); if (t) set.add(t); });
  });
  return Array.from(set);
}
const todayParts = computed(() => eventParts(remote.value ? remote.value.today : []));
const nextParts = computed(() => eventParts(remote.value ? remote.value.next : []));
const nextTheme = computed(() => nextParts.value.join('、') || '明日清单');
// 预告态：今日主题取快照里的明日预告事件（金麦、金沙南瓜、矿），不拿昨日主题冒充今天。
const todayTheme = computed(() => (isForecast.value ? nextTheme.value : (todayParts.value.join('、') || '今日行情')));
const todayDesc = computed(() => {
  if (isForecast.value) {
    const parts = nextParts.value.map((x) => '「' + x + '」').join('');
    return (parts ? '受 ' + parts + ' 相关货物带动，' : '') + '今日共 ' + forecastCount.value + ' 款货物列入涨价名单；涨幅暂未公布，页面只展示基础价，不虚构百分比。';
  }
  const parts = todayParts.value.map((x) => '「' + x + '」').join('');
  return parts
    ? '受 ' + parts + ' 相关货物带动，今日共 ' + todayCount.value + ' 档行情上涨，最高 +' + maxRise.value + '%。'
    : '今日共 ' + todayCount.value + ' 档行情上涨，最高 +' + maxRise.value + '%。';
});
const nextDesc = computed(() => {
  const parts = nextParts.value.map((x) => '「' + x + '」').join('');
  return (parts ? '明日清单涉及 ' + parts + ' 等原料，共 ' : '明日清单共 ') + nextRows.value.length + ' 档候选；具体涨幅待游戏内公布。';
});
// 明日预告主事件：取 next 行里出现最多的事件首个词作为大字
const nextEvent = computed(() => nextParts.value[0] || (remote.value && remote.value.next.length ? '即将公布' : '--'));
const nextEventSub = computed(() => nextParts.value.slice(0, 3).join(' · ') || '明日清单待公布');
// 第二张卡在预告态叫「今日主题」；非预告态仍叫「明日涨价预告」。
const eventCardLabel = computed(() => (isForecast.value ? '今日主题' : '明日涨价预告'));
const eventCardSub = computed(() => (isForecast.value ? nextTheme.value : nextEventSub.value));
function tagText(event) {
  return String(event || '').split(/[、,，]/).map((s) => '#' + s.trim()).filter((s) => s.length > 1).join(' ');
}
// 折线小图：固定 7 根柱的高度，纯装饰（对齐 HTML 的 sparkline 视觉）
const sparkBars = [12, 18, 15, 26, 22, 34, 42];

async function load() {
  loading.value = true;
  loadError.value = '';
  const res = await fetchOrderBoard();
  loading.value = false;
  if (!res || !res.ok) {
    remote.value = null;
    loadError.value = (res && res.error) || '数据加载失败，请稍后重试';
    return;
  }
  const data = res.data;
  remote.value = data;
  statDate.value = data.statDate || '';
  updatedAt.value = data.updatedAt || '';
  curDay.value = data.isToday ? 'today' : 'yesterday';
  todayGrade.value = 'all';
  nextGrade.value = 'all';
  recGrade.value = 'all';
  shelfGrade.value = 'all';
  activeTab.value = 'today';
}
function reload() { load(); }

function startRefreshTimer() {
  tickRefresh();
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(tickRefresh, 30000);
}
onLoad(() => {
  startRefreshTimer();
  load(); // 唯一数据源：SQL（getOrderBoard）；失败显示空列表 + 重试
});
onShow(startRefreshTimer); // 从后台切回时立即重算，跨过 04:00 不显示旧倒计时
onUnload(() => { if (refreshTimer) clearInterval(refreshTimer); });
onShareAppMessage(() => shareCard('订单看板 · 奇波小助手', '/pages/order-board/order-board'));
onShareTimeline(() => ({ title: '订单看板 · 奇波小助手' }));
</script>

<style>
.ob-datebar {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 20rpx 24rpx;
  margin-bottom: 16rpx;
  border: 1rpx dashed var(--brand, #2f6bff);
  border-radius: 16rpx;
  background: var(--card-bg, #fff);
}
.ob-datebar__label { font-size: 28rpx; font-weight: 600; color: var(--ink, #1a2340); }
.ob-datebar__badge {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 20rpx;
  white-space: nowrap;
}
.ob-datebar__badge--today { color: #17a673; background: rgba(23, 166, 115, 0.12); }
.ob-datebar__badge--forecast { color: #2f6bff; background: rgba(47, 107, 255, 0.12); }
.ob-datebar__badge--stale { color: #d9820b; background: rgba(245, 184, 46, 0.16); }

/* 刷新倒计时：单行紧凑条 */
.ob-refresh {
  display: flex;
  align-items: center;
  gap: 12rpx;
  padding: 16rpx 24rpx;
  margin-bottom: 16rpx;
  border: 1rpx solid var(--line, #e8ebf2);
  border-radius: 16rpx;
  background: var(--card-bg, #fff);
}
.ob-refresh__clock { font-size: 26rpx; color: #ff9d3d; line-height: 1; }
.ob-refresh__title { font-size: 24rpx; color: var(--ink-2, #5a6784); white-space: nowrap; }
.ob-refresh__dur { font-size: 30rpx; font-weight: 700; color: #ff9d3d; white-space: nowrap; }
.ob-refresh__next { margin-left: auto; font-size: 22rpx; color: var(--ink-3, #98a2b8); white-space: nowrap; }

/* 三卡概览 */
.ob-cards { display: flex; gap: 12rpx; margin-bottom: 20rpx; }
.ob-card {
  position: relative;
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  overflow: hidden;
  padding: 20rpx 16rpx 18rpx;
  border: 1rpx solid var(--line, #e8ebf2);
  border-radius: 18rpx;
  background: linear-gradient(160deg, var(--card2, #f7f9ff), var(--card-bg, #fff));
}
.ob-card::after {
  content: '';
  position: absolute;
  left: 0; right: 0; top: 0;
  height: 4rpx;
  background: var(--accent, #2f6bff);
  opacity: 0.85;
}
.ob-card--red { --accent: #f05252; }
.ob-card--gold { --accent: #f5b82e; }
.ob-card--blue { --accent: #2f6bff; }
.ob-card__k { margin-bottom: 14rpx; font-size: 22rpx; color: var(--ink-3, #98a2b8); white-space: nowrap; }
.ob-card__v { font-size: 50rpx; font-weight: 800; line-height: 1; letter-spacing: -1rpx; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ob-card__v--name { font-size: 28rpx; line-height: 1.4; letter-spacing: 0; }
.ob-card--red .ob-card__v { color: #f05252; }
.ob-card--gold .ob-card__v { color: #f5b82e; }
.ob-card--blue .ob-card__v { color: #2f6bff; }
.ob-card__u { margin-top: 12rpx; font-size: 20rpx; color: var(--ink-3, #98a2b8); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ob-card__spark { position: absolute; right: 12rpx; bottom: 12rpx; display: flex; align-items: flex-end; gap: 3rpx; height: 42rpx; opacity: 0.55; }
.ob-card__spark-bar { width: 5rpx; background: #f05252; border-radius: 3rpx; }
.ob-card__goods { display: flex; align-items: center; gap: 8rpx; }
.ob-card__goods-img { width: 64rpx; height: 64rpx; flex: 0 0 64rpx; border-radius: 10rpx; background: var(--soft, rgba(47, 107, 255, 0.08)); }
.ob-card__goods-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.ob-card__goods-name { display: block; font-size: 24rpx; font-weight: 700; line-height: 1.2; color: #2f6bff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ob-card__goods-price { display: block; font-size: 28rpx; font-weight: 800; line-height: 1; color: #2f6bff; white-space: nowrap; }
.ob-card__goods-unit { margin-left: 4rpx; font-size: 17rpx; font-weight: 400; color: var(--ink-3, #98a2b8); white-space: nowrap; }

/* 四个分页标签 */
.ob-tabs {
  display: flex;
  gap: 6rpx;
  padding: 6rpx;
  margin-bottom: 20rpx;
  border: 1rpx solid var(--line, #e8ebf2);
  border-radius: 18rpx;
  background: var(--card-bg, #fff);
}
.ob-tab {
  flex: 1;
  min-width: 0;
  padding: 16rpx 4rpx;
  text-align: center;
  font-size: 24rpx;
  color: var(--ink-2, #5a6784);
  white-space: nowrap;
  border-radius: 12rpx;
}
.ob-tab--on { color: #fff; font-weight: 700; background: var(--brand, #2f6bff); }

/* 主题说明卡（蓝底） */
.ob-flash {
  padding: 22rpx 24rpx;
  margin-bottom: 20rpx;
  border-left: 6rpx solid var(--brand, #2f6bff);
  border-radius: 14rpx;
  background: var(--brand-soft, #eaf0ff);
}
.ob-flash__tag { margin-bottom: 12rpx; font-size: 26rpx; font-weight: 700; color: var(--brand-text, #2f6bff); }
.ob-flash__text { font-size: 24rpx; line-height: 1.7; color: var(--ink, #1a2340); }

/* 小标题 + 右侧统计（累计数据） */
.ob-sec-h { display: flex; align-items: baseline; justify-content: space-between; min-height: 60rpx; }
.ob-sec-h__title { font-size: 30rpx; font-weight: 700; color: var(--ink, #1a2340); }
.ob-sec-h__hint { font-size: 22rpx; color: var(--ink-3, #98a2b8); }

/* 品质筛选 chips */
.ob-chips { width: 100%; box-sizing: border-box; padding-right: 24rpx; white-space: nowrap; margin-bottom: 16rpx; }
.ob-chip {
  display: inline-block;
  padding: 10rpx 24rpx;
  margin-right: 12rpx;
  border: 1rpx solid var(--line, #e8ebf2);
  border-radius: 999rpx;
  font-size: 24rpx;
  color: var(--ink-2, #5a6784);
  background: var(--card-bg, #fff);
}
.ob-chip--on { color: #fff; font-weight: 600; border-color: var(--brand, #2f6bff); background: var(--brand, #2f6bff); }
.ob-chip--hover { opacity: 0.75; }
.ob-tab--hover { opacity: 0.75; }
.ob-filter-state { margin: -4rpx 0 16rpx; font-size: 22rpx; color: var(--brand-text, #2f6bff); }

/* 数据行：图标 + 主信息 + 价格 */
.ob-rows { display: flex; flex-direction: column; gap: 12rpx; }
.orow {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 16rpx;
  width: 100%;
  min-height: 148rpx;
  padding: 16rpx 20rpx;
  border: 1rpx solid var(--line, #e8ebf2);
  border-radius: 18rpx;
  background: var(--card-bg, #fff);
}
.orow__rank { width: 32rpx; flex: 0 0 32rpx; text-align: center; font-size: 26rpx; font-weight: 700; color: var(--ink-3, #98a2b8); }
.orow__rank--top { color: #ff8a3d; }
.orow__img { width: 88rpx; height: 88rpx; flex: 0 0 88rpx; border-radius: 14rpx; background: var(--soft, #f2f4f9); }
.orow__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; }
.orow__name { display: flex; align-items: center; flex-wrap: wrap; gap: 8rpx; }
.orow__name-text { flex: 0 1 auto; min-width: 0; max-width: 100%; font-size: 28rpx; font-weight: 600; color: var(--ink, #1a2340); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.orow__badge { flex: 0 0 auto; padding: 2rpx 10rpx; border-radius: 8rpx; font-size: 20rpx; line-height: 1.4; white-space: nowrap; }
.orow__badge--blue { color: #2f6bff; background: rgba(47, 107, 255, 0.12); }
.orow__badge--gold { color: #b9820b; background: rgba(245, 184, 46, 0.16); }
.orow__badge--today { color: #17a673; background: rgba(23, 166, 115, 0.12); }
.orow__badge--yest { color: var(--ink-2, #5a6784); background: var(--soft, #f2f4f9); }
.orow__meta { font-size: 22rpx; color: var(--ink-3, #98a2b8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.orow__grades { display: flex; gap: 16rpx; }
.orow__g { font-size: 20rpx; color: var(--ink-3, #98a2b8); }
.orow__g-up { color: #f05252; font-weight: 700; }
.orow__price { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 4rpx; }
.orow__now { font-size: 32rpx; font-weight: 700; color: #f05252; }
.orow__now--earn { color: #ff8a3d; }
.orow__now--base { color: var(--brand-text, #2f6bff); }
.orow__up { font-size: 20rpx; color: #f05252; }
.orow__base { font-size: 20rpx; color: var(--ink-3, #98a2b8); text-decoration: line-through; }
.orow__flat { font-size: 22rpx; color: var(--ink-3, #98a2b8); }

.ob-legend { display: flex; flex-wrap: wrap; gap: 8rpx 24rpx; margin-top: 16rpx; font-size: 20rpx; color: var(--ink-3, #98a2b8); }
.ob-legend--top {
  flex-direction: column;
  gap: 6rpx;
  margin: -2rpx 0 16rpx;
  padding: 14rpx 18rpx;
  border-radius: 12rpx;
  background: var(--soft, rgba(47, 107, 255, 0.06));
  line-height: 1.5;
}

.ob-empty { display: flex; flex-direction: column; align-items: center; gap: 10rpx; padding: 60rpx 24rpx; border-radius: 18rpx; background: var(--card-bg, #fff); }
.ob-empty__title { font-size: 30rpx; font-weight: 600; color: var(--ink, #1a2340); }
.ob-empty__text { font-size: 24rpx; color: var(--ink-3, #98a2b8); text-align: center; line-height: 1.6; }
.ob-empty__retry { margin-top: 12rpx; padding: 14rpx 48rpx; border-radius: 999rpx; font-size: 26rpx; font-weight: 600; color: #fff; background: var(--brand, #2f6bff); }
.ob-empty__retry--hover { opacity: 0.85; }

.ob-note {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  margin-top: 24rpx;
  padding: 24rpx;
  border-radius: 18rpx;
  background: var(--card-bg, #fff);
}
.ob-note--inner { margin-top: 20rpx; }
.ob-note__title { font-size: 28rpx; font-weight: 600; color: var(--ink, #1a2340); }
.ob-note__line { font-size: 22rpx; line-height: 1.6; color: var(--ink-3, #98a2b8); }
</style>

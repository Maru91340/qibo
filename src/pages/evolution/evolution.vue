<template>
  <view class="page" :class="{ 'theme-dark': isDark }">
    <view class="page-hero" :style="{ background: 'linear-gradient(132deg, #262c54 0%, #7f5bff 58%, #7f5bff 100%)' }">
      <view class="page-hero__inner">
        <text class="page-hero__eyebrow">信息查询</text>
        <view class="page-hero__title">进化图谱</view>
        <view class="page-hero__sub">按元素、种族和阶数查看进化链，点击任意形态进入对应详情。</view>
        <view class="page-hero__meta">
          <text class="page-hero__tag">{{ totalCount }} 个系列</text>
          <text class="page-hero__tag">图鉴收录</text>
        </view>
      </view>
    </view>


    <view class="ev-filter-row">
      <text class="ev-filter-label">元素</text>
      <scroll-view class="ev-filter-scroll" scroll-x>
        <view class="ev-filter-track">
          <view
            v-for="option in elementOptions"
            :key="option.key"
            class="ev-filter-chip" hover-class="facet-chip--hover"
            :class="{ 'ev-filter-chip--active': option.key === element }"
            :style="option.key !== 'all' ? { '--ev-filter-color': option.color } : {}"
            @tap="element = option.key"
          >
            <image v-if="option.key !== 'all' && elementIcons[option.key] && !brokenElementIcons[option.key]" class="ev-filter-chip__icon" :src="elementIcons[option.key]" mode="aspectFit" @error="brokenElementIcons[option.key] = true" />
            <text v-else-if="option.key !== 'all'" class="ev-filter-chip__dot" :style="{ background: option.color }" />
            {{ elementDisplayName(option) }}
          </view>
        </view>
      </scroll-view>
    </view>

    <view class="ev-filter-row">
      <text class="ev-filter-label">种族</text>
      <scroll-view class="ev-filter-scroll" scroll-x>
        <view class="ev-filter-track">
          <view v-for="option in raceOptions" :key="option.key" class="ev-filter-chip" :class="{ 'ev-filter-chip--active': option.key === race }" hover-class="facet-chip--hover" @tap="race = option.key">{{ option.label }}</view>
        </view>
      </scroll-view>
    </view>

    <view class="ev-filter-row">
      <text class="ev-filter-label">阶数</text>
      <scroll-view class="ev-filter-scroll" scroll-x>
        <view class="ev-filter-track">
          <view v-for="option in stageCountOptions" :key="option.key" class="ev-filter-chip" :class="{ 'ev-filter-chip--active': option.key === stageCount }" hover-class="facet-chip--hover" @tap="stageCount = option.key">{{ option.label }}</view>
        </view>
      </scroll-view>
    </view>

    <view v-for="group in list" :key="group.key" class="panel card ev-series-card" :style="{ '--ev-color': group.color, '--ev-tint': group.tint }">
      <view class="panel__title">
        <image v-if="group.icon && !brokenElementIcons[group.element]" class="ev-title-icon" :src="group.icon" mode="aspectFit" @error="brokenElementIcons[group.element] = true" />
        <view v-else class="ev-dot" :style="{ background: group.color }" />
        {{ group.label }}
        <text class="ev-count">{{ group.total }} 阶</text>
      </view>
      <view class="ev-chain">
        <view v-for="(row, ri) in group.rows" :key="ri" class="chain-row">
          <template v-for="(member, idx) in row" :key="member.id">
            <view class="chain-member" hover-class="tap-hover" @tap.stop="goQibo(member.id)">
              <image
                v-if="srcOf(member, 'qiboWiki', 'icon', { widths: [120] })"
                class="chain-member__img"
                :src="srcOf(member, 'qiboWiki', 'icon', { widths: [120] })"
                mode="aspectFit"
                lazy-load
                @error="onError(member, 'icon')"
              />
              <view v-else class="chain-member__img chain-member__img--ph">{{ member.name.slice(0, 1) }}</view>
              <text class="chain-member__name">{{ member.name }}</text>
              <text class="chain-member__stage">{{ member.stage || '阶段待补充' }}</text>
              <text v-if="!member.verified" class="mini-tag mini-tag--warn">待补充</text>
            </view>
            <view v-if="idx < row.length - 1 || ri < group.rows.length - 1" class="chain-arrow">
              <text class="chain-arrow__lv">{{ member.toLv ? 'Lv.' + member.toLv : '' }}</text>
              <text class="chain-arrow__icon">→</text>
            </view>
          </template>
        </view>
      </view>
    </view>

    <view v-if="shownCount < filteredCount" class="cl-more">上拉加载更多系列（{{ shownCount }} / {{ filteredCount }}）</view>
    <view v-if="!list.length" class="ev-empty">没有匹配的进化链</view>
    <view class="footnote">{{ notice }}</view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { computed, ref, watch } from 'vue';
import { onReachBottom, onShareAppMessage, onUnload } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { createElementToolkit } from '@/data/element.js';
import { ELEMENT_ICONS } from '@/data/element-icons.js';
import { useImageSources } from '@/utils/image-source.js';

const element = ref('all');
const race = ref('all');
const stageCount = ref('all');
const brokenElementIcons = ref({});
const elementIcons = ELEMENT_ICONS;
// P2：进化链头像走统一图片候选链（wiki 云图优先，patchwiki 缩略图/热链仅兜底），失败自动降档
const { srcOf, onError: nextImageSource } = useImageSources();
function onError(item, role) { nextImageSource(item, role); }
const catalog = ref({ items: [], notice: '' });
const toolkit = ref(createElementToolkit(getCatalog('element').data));

const notice = computed(() => catalog.value.notice || '');

const elementOptions = computed(() => [
  { key: 'all', label: '全部元素', color: '#5a6480' },
  ...toolkit.value.elements.map((option) => ({ ...option, tint: option.tint || '#f2f4f9' }))
]);

// 筛选 chip 用单字元素名（火/风…），与奇波图鉴页一致；'?' 显示为「未知」。
const elementDisplayName = (option) => (option.key === 'all' ? option.label : (option.name === '?' ? '无' : option.name));

const RACE_ORDER = ['异生类', '幻生类', '普生类', '特殊类'];
const raceOptions = computed(() => [{ key: 'all', label: '全部种族' }, ...RACE_ORDER.map((key) => ({ key, label: key }))]);

// 增量渲染：每系先显示 12 条，避免 212 条进化链一次铺满
const limit = ref(12);
const fieldOf = (item, label) => {
  const hit = (item.fields || []).find((field) => field.label === label);
  return hit ? hit.value : '';
};
// 将种族字段归一为四个筛选大类，缺失字段归入特殊类。
function raceOf(item) {
  const raw = String(fieldOf(item, '种族') || '').trim();
  return RACE_ORDER.find((key) => raw === key || raw.startsWith(`${key}·`) || raw.startsWith(`${key} `)) || '特殊类';
}
// 读取当前形态的阶段字段，筛选和节点展示共用同一数据来源。
function stageOf(item) {
  return String(fieldOf(item, '阶段') || '').trim();
}
// 按「进化系列」分组（BWIKI fields），链内按进化下级等级排序
const allSeries = computed(() => {
  const bySeries = new Map();
  (catalog.value.items || []).forEach((item) => {
    const series = fieldOf(item, '进化系列');
    if (!series) return;
    if (!bySeries.has(series)) bySeries.set(series, { key: series, label: series, color: '#5a6480', members: [] });
    const group = bySeries.get(series);
    const toLvText = fieldOf(item, '进化下级等级');
    const elementKey = item.elements && item.elements.length ? item.elements[0] : item.element;
    group.members.push({
      id: item.id,
      name: item.name,
      icon: item.icon,
      element: elementKey,
      race: raceOf(item),
      stage: stageOf(item),
      verified: item.verified,
      toLv: toLvText ? parseInt(toLvText, 10) || null : null
    });
  });
  return [...bySeries.values()]
    .map((group) => {
      group.members.sort((a, b) => (a.toLv ?? Infinity) - (b.toLv ?? Infinity));
      group.total = group.members.length;
      const eleInfo = toolkit.value.elementMap[group.members[0].element];
      group.color = (eleInfo && eleInfo.color) || '#5a6480';
      group.tint = (eleInfo && eleInfo.tint) || '#f2f4f9';
      group.element = group.members[0].element;
      group.icon = elementIcons[group.element] || '';
      return group;
    })
    .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key, 'zh'));
});
const totalCount = computed(() => allSeries.value.length);
const stageCountOptions = computed(() => {
  const counts = [...new Set(allSeries.value.map((group) => group.total))].sort((a, b) => a - b);
  return [{ key: 'all', label: '全部阶数' }, ...counts.map((count) => ({ key: String(count), label: `${count} 阶` }))];
});
const filteredSeries = computed(() =>
  allSeries.value
    .filter((group) => element.value === 'all' || group.members.some((member) => member.element === element.value))
    .filter((group) => race.value === 'all' || group.members.some((member) => member.race === race.value))
    .filter((group) => stageCount.value === 'all' || String(group.total) === stageCount.value)
);
const filteredCount = computed(() => filteredSeries.value.length);
// 进化链按每行最多 3 个形态切行，节点纵向排列（图/名/阶段），名字单行省略。
const list = computed(() =>
  filteredSeries.value.slice(0, limit.value).map((group) => ({ ...group, rows: chunkRows(group.members) }))
);

function chunkRows(members, size = 3) {
  const rows = [];
  for (let i = 0; i < members.length; i += size) rows.push(members.slice(i, i + size));
  return rows;
}
const shownCount = computed(() => list.value.length);
watch([element, race, stageCount], () => {
  limit.value = 12;
});

// 触底自动加载更多（替代手动点击按钮）
onReachBottom(() => {
  if (limit.value < filteredSeries.value.length) limit.value += 12;
});

function reload() {
  catalog.value = getCatalog('qibo').data || { items: [], notice: '' };
  toolkit.value = createElementToolkit(getCatalog('element').data);
}

function goQibo(id) {
  uni.navigateTo({ url: `/pkg-qibo/detail?id=${id}` });
}

reload();
const unsubscribe = onCatalogUpdate(reload);
onUnload(() => unsubscribe && unsubscribe());

onShareAppMessage(() => shareCard('进化图谱 · 奇波小助手', '/pages/evolution/evolution'));
</script>

<style>
.ev-elements {
  padding: 4rpx 0;
}

/* 筛选行：左侧小灰标签固定，右侧选项横向滑动；轻量小胶囊（28px 高 / 12px 字） */
.ev-filter-row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 12rpx;
}

.ev-filter-label {
  flex: none;
  width: 72rpx;
  color: #999999;
  font-size: 24rpx;
}

.page.theme-dark .ev-filter-label {
  color: var(--ink-3);
}

.ev-filter-scroll {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}

.ev-filter-track {
  display: inline-flex;
  align-items: center;
  gap: 12rpx;
  padding: 2rpx 0;
}

.ev-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  min-height: 56rpx;
  padding: 0 20rpx;
  border-radius: 999rpx;
  background: var(--soft);
  color: var(--ink-2);
  font-size: 24rpx;
  white-space: nowrap;
}

.page.theme-dark .ev-filter-chip {
  background: var(--soft);
}

/* 选中态：品牌蓝（或元素主题色）底 + 白字，无边框 */
.ev-filter-chip--active {
  background: var(--ev-filter-color, var(--brand));
  color: #ffffff;
  font-weight: 600;
}

.ev-filter-chip__icon,
.ev-filter-chip__dot {
  width: 32rpx;
  height: 32rpx;
  flex: none;
}

.ev-filter-chip__dot {
  display: inline-block;
  border-radius: 50%;
}

.ev-series-card {
  overflow: hidden;
  border-left: 6rpx solid var(--ev-color);
  background: linear-gradient(135deg, var(--card-bg) 0%, var(--ev-tint) 180%);
}

.ev-title-icon {
  width: 30px;
  height: 30px;
  margin-right: 8rpx;
}


.ev-dot {
  display: inline-block;
  width: 18rpx;
  height: 18rpx;
  border-radius: 50%;
  margin-right: 12rpx;
  vertical-align: middle;
}

.ev-count {
  margin-left: 12rpx;
  font-size: 22rpx;
  font-weight: 400;
  color: var(--ink-3);
}

.ev-chain {
  padding: 18rpx 0;
  border-bottom: 1rpx solid var(--line);
}

.ev-chain:last-child {
  border-bottom: none;
}

.ev-chain__top {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 14rpx;
}

.ev-chain__img {
  flex: none;
  width: 56rpx;
  height: 56rpx;
  border-radius: 16rpx;
  background: var(--soft);
}

.ev-chain__name {
  font-size: 27rpx;
  font-weight: 600;
  color: var(--ink);
}

.mini-tag {
  padding: 2rpx 12rpx;
  border-radius: 8rpx;
  background: var(--warn-soft);
  color: var(--warn-ink);
  font-size: 20rpx;
}

.ev-chain__arrow {
  margin-left: auto;
  color: var(--ink-3);
  font-size: 30rpx;
}

.stages {
  display: flex;
  align-items: flex-start;
}

.stage {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.stage:not(:last-child)::after {
  content: "";
  position: absolute;
  top: 24rpx;
  left: calc(50% + 32rpx);
  width: calc(100% - 64rpx);
  height: 2rpx;
  background: linear-gradient(90deg, var(--ink-3), var(--line));
}

.stage__dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 50rpx;
  height: 50rpx;
  border-radius: 50%;
  background: var(--brand-soft);
  color: var(--brand-deep);
  font-size: 23rpx;
  font-weight: 600;
}

.stage__name {
  color: var(--ink-2);
  font-size: 21rpx;
}

.ev-forms {
  margin-top: 12rpx;
}

.ev-empty {
  padding: 80rpx 0;
  text-align: center;
  color: var(--ink-3);
  font-size: 25rpx;
}

/* 进化链：每行最多 3 个形态节点（纵向：图/名/阶段），箭头与图片中心对齐 */
.chain-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  width: 100%;
  gap: 8rpx;
  padding: 12rpx 0;
}

.chain-member {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
  min-width: 0;
  text-align: center;
}

/* 56px 固定图位，contain 居中，浅灰底 */
.chain-member__img {
  width: 112rpx;
  height: 112rpx;
  border-radius: 24rpx;
  background: var(--soft);
}

.page.theme-dark .chain-member__img {
  background: var(--soft);
}

.chain-member__img--ph {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #8a93a8;
  font-size: 28rpx;
}

/* 名字 14px 加粗，单行省略防换行 */
.chain-member__name {
  width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: center;
  color: var(--ink);
  font-size: 28rpx;
  font-weight: 700;
}

/* 阶段 11px 灰字 */
.chain-member__stage {
  color: var(--ink-3);
  font-size: 22rpx;
}

.chain-member .mini-tag {
  margin-top: 2rpx;
}

/* 箭头：垂直对齐 112rpx 图片中心（56rpx - 半个箭头高） */
.chain-arrow {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 2rpx;
  margin-top: 28rpx;
}

.chain-arrow__lv {
  font-size: 20rpx;
  color: #d9841f;
}

.chain-arrow__icon {
  font-size: 24rpx;
  color: #8a93a8;
}

/* 横幅压缩约 40%：留白收紧，副标题单行省略，把首屏让给筛选和进化链 */
.page .page-hero {
  padding: 24rpx 32rpx;
}

.page .page-hero__title {
  margin-top: 8rpx;
  font-size: 36rpx;
}

.page .page-hero__sub {
  margin-top: 6rpx;
  overflow: hidden;
  font-size: 22rpx;
  line-height: 1.6;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.page .page-hero__meta {
  margin-top: 14rpx;
}
</style>

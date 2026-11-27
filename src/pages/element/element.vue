<template>
  <view class="page" :class="{ 'theme-dark': isDark }">
    <view class="page-hero" :style="{ background: 'linear-gradient(132deg, #262c54 0%, #00b3a4 58%, #7f5bff 100%)' }">
      <view class="page-hero__inner">
        <text class="page-hero__eyebrow">信息查询</text>
        <view class="page-hero__title">元素克制速查</view>
        <view class="page-hero__sub">选择一个元素，查看它克制与被克制的关系；表格为全元素两两倍率。</view>
      </view>
    </view>

    <view class="element-row element-row--pick">
      <view
        v-for="option in toolkit.elements"
        :key="option.key"
        class="element-pill" hover-class="tap-hover"
        :class="{ 'element-pill--active': option.key === current }"
        @tap="current = option.key"
      >
        <!-- 与奇波图鉴页同款：属性图标 + 属性名（无图标时彩色首字兜底） -->
        <image v-if="elementIcons[option.key]" class="element-pill__icon" :src="elementIcons[option.key]" mode="aspectFit" />
        <view v-else class="element-pill__dot" :style="{ background: option.color }">{{ option.name }}</view>
        <text>{{ option.label }}</text>
      </view>
    </view>

    <view class="panel card">
      <view class="panel__title">
        <text>{{ currentElement.label }}的相克关系</text>
        <text class="text-muted">倍率 {{ STRONG_RATIO }}x / {{ WEAK_RATIO }}x</text>
      </view>
      <view class="rel">
        <view class="rel__col">
          <text class="rel__label">克制</text>
          <view class="rel__list">
            <view
              v-for="item in strongList"
              :key="item.key"
              class="rel__item"
              :style="{ background: item.tint, color: item.color }"
            >
              <image v-if="elementIcons[item.key]" class="rel__item__icon" :src="elementIcons[item.key]" mode="aspectFit" />
              <text>{{ item.label }}</text>
            </view>
            <text v-if="!strongList.length" class="rel__item rel__item--none">无</text>
          </view>
        </view>
        <view class="rel__col">
          <text class="rel__label">被克制</text>
          <view class="rel__list">
            <view
              v-for="item in weakList"
              :key="item.key"
              class="rel__item"
              :style="{ background: item.tint, color: item.color }"
            >
              <image v-if="elementIcons[item.key]" class="rel__item__icon" :src="elementIcons[item.key]" mode="aspectFit" />
              <text>{{ item.label }}</text>
            </view>
            <text v-if="!weakList.length" class="rel__item rel__item--none">无</text>
          </view>
        </view>
      </view>
    </view>

    <view class="panel card">
      <view class="panel__title">克制矩阵</view>
      <view class="matrix">
        <view class="matrix__row matrix__row--head">
          <view class="matrix__corner">攻\防</view>
          <view
            v-for="col in toolkit.elements"
            :key="col.key"
            class="matrix__cell matrix__cell--head"
            :style="{ color: col.color }"
          >
            {{ col.name }}
          </view>
        </view>
        <view v-for="row in matrix" :key="row.key" class="matrix__row">
          <view class="matrix__label" :style="{ color: row.color }">{{ row.name }}</view>
          <view
            v-for="cell in row.cells"
            :key="cell.id"
            class="matrix__cell"
            :class="'matrix__cell--' + cell.key"
          >
            {{ cell.key === 'self' ? '—' : cell.ratio }}
          </view>
        </view>
      </view>
      <view class="legend">
        <text class="legend__item"><text class="legend__swatch legend__swatch--strong" />克制 {{ STRONG_RATIO }}</text>
        <text class="legend__item"><text class="legend__swatch legend__swatch--neutral" />中立 1</text>
        <text class="legend__item"><text class="legend__swatch legend__swatch--weak" />被克 {{ WEAK_RATIO }}</text>
      </view>
    </view>

    <view v-if="teamView.elements.length" class="panel card">
      <view class="panel__title">当前队伍对「{{ currentElement.label }}」目标</view>
      <view class="team-line">
        <text v-for="item in teamView.elements" :key="item.key" class="team-line__name">{{ item.label }}</text>
      </view>
      <view class="panel__desc panel__desc--first">
        队伍中 {{ teamView.strongCount }} 名可克制该目标，{{ teamView.weakCount }} 名会被反制。
      </view>
    </view>

    <view class="panel card">
      <view class="panel__title">双属性克制查询</view>
      <view class="panel__desc">选择攻击方的两个元素，查看对九系防守方的叠加倍率（官方双属性表口径）。</view>
      <view class="dual-picker">
        <text class="dual-picker__label">攻击位一</text>
        <view class="dual-picker__chips">
          <view
            v-for="option in nineElements"
            :key="'a' + option.key"
            class="facet-chip"
            :class="{ 'facet-chip--active': dualA === option.key }"
            hover-class="facet-chip--hover"
            hover-stay-time="90"
            @tap="dualA = option.key"
          >
            {{ option.label }}
          </view>
        </view>
      </view>
      <view class="dual-picker">
        <text class="dual-picker__label">攻击位二</text>
        <view class="dual-picker__chips">
          <view
            v-for="option in nineElements"
            :key="'b' + option.key"
            class="facet-chip"
            :class="{ 'facet-chip--active': dualB === option.key }"
            hover-class="facet-chip--hover"
            hover-stay-time="90"
            @tap="dualB = option.key"
          >
            {{ option.label }}
          </view>
        </view>
      </view>
      <view v-if="dualRow" class="dual-result">
        <view v-for="cell in dualRow" :key="cell.key" class="dual-cell" :class="cell.cls">
          <text class="dual-cell__def">{{ cell.defLabel }}</text>
          <text class="dual-cell__val">{{ cell.val }}x</text>
        </view>
      </view>
      <view v-else class="panel__desc">请选择两个不同的攻击元素。</view>
    </view>

    <view class="panel card">
      <view class="panel__title">战斗职业（5 类）</view>
      <view class="panel__desc panel__desc--first">每个角色拥有 1 个职业定位，口径以游戏内实际为准。</view>
      <view v-for="role in combatRoles" :key="role.key" class="role-line">
        <text class="role-line__name">{{ role.name }}</text>
        <text class="role-line__desc">{{ role.desc }}</text>
      </view>
    </view>

    <view class="footnote">{{ notice }}</view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { computed, ref, watch } from 'vue';
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app';
import { getCatalog, onCatalogUpdate } from '@/services/content.js';
import { createElementToolkit, dualCounters, STRONG_RATIO, WEAK_RATIO, combatRoles } from '@/data/element.js';
import { ELEMENT_ICONS } from '@/data/element-icons.js';
import { load, summarize } from '@/utils/team.js';

const toolkit = ref(createElementToolkit(getCatalog('element').data));
const elementIcons = ELEMENT_ICONS;

const nineElements = computed(() => toolkit.value.elements.filter((e) => e.key !== 'unknown'));
const dualA = ref('flame');
const dualB = ref('wind');
const dualRow = computed(() => {
  const defList = toolkit.value.elements.filter((e) => e.key !== 'unknown');
  if (!dualA.value || !dualB.value || dualA.value === dualB.value) return null;
  const key = [dualA.value, dualB.value].sort().join('+');
  const vals = dualCounters[key];
  if (!vals) return null;
  return defList.map((def, i) => ({
    key: def.key,
    defLabel: def.label,
    val: vals[i],
    cls: vals[i] > 1 ? 'dual-cell--strong' : vals[i] < 1 ? 'dual-cell--weak' : ''
  }));
});
const current = ref((toolkit.value.elements[0] || {}).key);
const teamElements = ref([]);

const notice = computed(() => toolkit.value.notice);
const currentElement = computed(
  () => toolkit.value.elementMap[current.value] || { key: '', name: '—', label: '未选择元素', color: '#5a6480', tint: '#f2f4f9' }
);
const strongList = computed(() =>
  (toolkit.value.counters[current.value] || []).map((key) => toolkit.value.elementMap[key]).filter(Boolean)
);
const weakList = computed(() =>
  (toolkit.value.counteredBy[current.value] || []).map((key) => toolkit.value.elementMap[key]).filter(Boolean)
);
const matrix = computed(() => toolkit.value.matrix());

const teamView = computed(() => {
  let strongCount = 0;
  let weakCount = 0;
  teamElements.value.forEach((element) => {
    const relation = toolkit.value.relation(element.key, current.value);
    if (relation.key === 'strong') strongCount += 1;
    if (relation.key === 'weak') weakCount += 1;
  });
  return { elements: teamElements.value, strongCount, weakCount };
});

function reloadTeam() {
  const team = load();
  const index = (items) =>
    (items || []).reduce((acc, item) => {
      acc[item.id] = item;
      return acc;
    }, {});
  const characters = getCatalog('character').data || {};
  const qibos = getCatalog('qibo').data || {};
  teamElements.value = summarize(
    team,
    index(characters.items),
    index(qibos.items),
    toolkit.value.elementMap
  ).elements;
}

function reload() {
  toolkit.value = createElementToolkit(getCatalog('element').data);
  if (!toolkit.value.elementMap[current.value]) current.value = (toolkit.value.elements[0] || {}).key;
  reloadTeam();
}

let unsubscribe = null;
onLoad(reload);
onShow(reloadTeam);
watch(current, reloadTeam);
unsubscribe = onCatalogUpdate(reload);
onUnload(() => unsubscribe && unsubscribe());
</script>

<style>
.tip {
  margin-bottom: 24rpx;
  padding: 36rpx 40rpx;
}

.tip__title {
  font-size: 36rpx;
  font-weight: 700;
}

.tip__desc {
  margin-top: 12rpx;
  font-size: 24rpx;
  line-height: 1.65;
  opacity: 0.88;
}

.element-row--pick {
  margin-bottom: 24rpx;
}

.rel {
  display: flex;
  gap: 20rpx;
}

.rel__col {
  flex: 1;
}

.rel__label {
  color: var(--ink-3);
  font-size: 22rpx;
}

.rel__list {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  margin-top: 14rpx;
}

.rel__item {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 22rpx;
  border-radius: 999rpx;
  font-size: 24rpx;
  font-weight: 600;
}

/* 属性图标（与奇波图鉴页同源素材） */
.element-pill__icon {
  width: 44rpx;
  height: 44rpx;
  flex: none;
}

.rel__item__icon {
  width: 30rpx;
  height: 30rpx;
  flex: none;
}

.rel__item--none {
  background: var(--soft);
  color: var(--ink-3);
  font-weight: 400;
}

.matrix {
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--soft);
}

.matrix__row {
  display: flex;
}

.matrix__row--head {
  background: var(--brand-soft);
}

.matrix__corner,
.matrix__label {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 92rpx;
  height: 72rpx;
  font-size: 24rpx;
  font-weight: 600;
}

.matrix__corner {
  color: var(--ink-3);
  font-size: 20rpx;
}

.matrix__cell {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  height: 72rpx;
  border-left: 1rpx solid #fff;
  border-top: 1rpx solid #fff;
  font-size: 22rpx;
  color: var(--ink-3);
}

.matrix__cell--head {
  border-top: none;
  font-size: 26rpx;
  font-weight: 700;
}

.matrix__cell--strong {
  background: var(--ok-soft);
  color: var(--ok);
  font-weight: 600;
}

.matrix__cell--weak {
  background: var(--danger-soft);
  color: var(--danger);
  font-weight: 600;
}

.matrix__cell--self {
  background: var(--brand-soft);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 26rpx;
  margin-top: 20rpx;
  color: var(--ink-2);
  font-size: 22rpx;
}

.legend__item {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.legend__swatch {
  width: 22rpx;
  height: 22rpx;
  border-radius: 6rpx;
}

.legend__swatch--strong {
  background: var(--ok-soft);
}

.legend__swatch--neutral {
  background: var(--soft);
}

.legend__swatch--weak {
  background: var(--danger-soft);
}

.team-line {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.role-line {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
  padding: 14rpx 0;
  border-bottom: 1rpx solid rgba(128, 128, 128, 0.12);
}
.role-line:last-child { border-bottom: none; }
.role-line__name {
  flex: none;
  font-size: 26rpx;
  font-weight: 700;
  color: #8a5a1f;
}
.role-line__desc {
  flex: 1;
  font-size: 24rpx;
  color: inherit;
  opacity: 0.78;
  line-height: 1.6;
}
.theme-dark .role-line__name { color: #e8b56a; }
.team-line__name {
  padding: 8rpx 22rpx;
  border-radius: 999rpx;
  background: var(--brand-soft);
  color: var(--brand-deep);
  font-size: 24rpx;
}
.dual-picker {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
  margin-top: 18rpx;
}

.dual-picker__label {
  flex-shrink: 0;
  width: 120rpx;
  color: var(--ink-2);
  font-size: 23rpx;
  padding-top: 14rpx;
}

.dual-picker__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}

.dual-result {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14rpx;
  margin-top: 22rpx;
}

.dual-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  padding: 16rpx 0;
  border-radius: var(--radius-md);
  background: var(--soft);
}

.dual-cell--strong {
  background: var(--ok-soft);
}

.dual-cell--weak {
  background: var(--danger-soft);
}

.dual-cell__def {
  color: var(--ink-2);
  font-size: 22rpx;
}

.dual-cell__val {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--ink);
}

.dual-cell--strong .dual-cell__val {
  color: var(--ok);
}

.dual-cell--weak .dual-cell__val {
  color: var(--danger);
}
</style>

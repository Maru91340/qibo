<template>
  <tool-shell
    title="保底计算"
    sub="输入当前垫抽数与目标抽数，只做「还差多少抽」的减法估算。"
    :tags="['本地记录', '只做减法', '规则未证实']"
    hero="linear-gradient(135deg, #1f3d9e 0%, #2f6bff 55%, #ff5b7f 100%)"
    note="保底与概率规则未经官方证实，仅供参考；本页只计算抽数差，不预测出货概率，实际以游戏内公示为准。"
  >
    <view class="tool-panel">
      <view class="tool-panel__head">
        <text class="tool-panel__title">抽数输入</text>
        <text class="tool-panel__hint">点 ± 调整</text>
      </view>

      <view class="tool-field">
        <view class="tool-field__label">
          <text>当前已垫抽数</text>
          <view class="tool-stepper" :class="{ 'tool-stepper--disabled': current <= 0 }">
            <view class="tool-stepper__btn" hover-class="tool-stepper__btn--hover" hover-stay-time="90" @tap="step('current', -1)">−</view>
            <text class="tool-stepper__num">{{ current }}</text>
            <view class="tool-stepper__btn" hover-class="tool-stepper__btn--hover" hover-stay-time="90" @tap="step('current', 1)">＋</view>
          </view>
        </view>
      </view>

      <view class="tool-field">
        <view class="tool-field__label">
          <text>目标抽数（示例）</text>
          <view class="tool-stepper">
            <view class="tool-stepper__btn" hover-class="tool-stepper__btn--hover" hover-stay-time="90" @tap="step('target', -10)">−</view>
            <text class="tool-stepper__num">{{ target }}</text>
            <view class="tool-stepper__btn" hover-class="tool-stepper__btn--hover" hover-stay-time="90" @tap="step('target', 10)">＋</view>
          </view>
        </view>
      </view>

      <view class="tool-bar">
        <view class="ct-btn ct-btn--ghost" hover-class="ct-btn--hover" @tap="reset">重置为示例值</view>
        <view class="ct-btn ct-btn--ghost" hover-class="ct-btn--hover" @tap="saveAsTarget">把当前值设为目标</view>
      </view>
    </view>

    <view class="tool-panel">
      <view class="tool-panel__head">
        <text class="tool-panel__title">计算结果</text>
        <text class="tool-panel__hint">本地保存</text>
      </view>

      <view v-if="remaining > 0" class="tool-result">
        <text class="tool-result__label">距离目标还需</text>
        <text class="tool-result__hero">{{ remaining }} 抽</text>
        <text class="tool-result__text">按「目标 {{ target }} − 当前 {{ current }}」估算，未计入任何官方保底机制。</text>
        <view class="tool-progress">
          <view class="tool-progress__bar" :style="{ width: percent + '%' }" />
        </view>
        <text class="tool-result__label">当前进度 {{ percent }}%</text>
      </view>

      <view v-else class="tool-empty">
        <view class="tool-empty__icon">✓</view>
        <view class="tool-empty__title">已达到目标抽数</view>
        <view class="tool-empty__text">当前垫抽 {{ current }}，目标 {{ target }}；可以调高目标，或重置后重新估算。</view>
        <view class="ct-actions">
          <view class="ct-btn" hover-class="ct-btn--hover" @tap="reset">重置为示例值</view>
        </view>
      </view>

      <view class="tool-result__row">
        <text class="tool-result__key">当前垫抽</text>
        <text class="tool-result__value">{{ current }} 抽</text>
      </view>
      <view class="tool-result__row">
        <text class="tool-result__key">目标抽数（示例）</text>
        <text class="tool-result__value">{{ target }} 抽</text>
      </view>
      <view class="tool-result__row">
        <text class="tool-result__key">单抽概率 / 软保底</text>
        <text class="tool-result__value">70 抽内 {{ ruleNow('within70') }}，之后递增{{ ruleNow('ramp') }}</text>
      </view>
      <view class="tool-result__row">
        <text class="tool-result__key">保底是否继承</text>
        <text class="tool-result__value">{{ ruleNow('inherit') }}</text>
      </view>
    </view>
    <view class="tool-panel">
      <view class="tool-panel__head">
        <text class="tool-panel__title">UP 保底速算</text>
        <text class="tool-panel__hint">限定池 90 抽必得当期 UP · 无「大保底」</text>
      </view>

      <view class="tool-field">
        <view class="tool-field__label">
          <text>计划再抽</text>
          <view class="pity-quick">
            <view v-for="delta in [-90, -10, 0, 10, 90]" :key="delta" class="pity-quick__btn" :class="{ 'pity-quick__btn--on': plan === delta }" hover-class="tap-hover" @tap="plan = delta">
              {{ delta > 0 ? '+' + delta : delta }}
            </view>
          </view>
        </view>
      </view>

      <view class="tool-result__row">
        <text class="tool-result__key">距下次 UP 保底</text>
        <text class="tool-result__value">还差 {{ Math.max(90 - current, 0) }} 抽</text>
      </view>
      <view class="tool-result__row">
        <text class="tool-result__key">计划 {{ plan }} 抽后</text>
        <text class="tool-result__value">累计垫 {{ Math.min(current + Math.max(plan, 0), 89) }} 抽</text>
      </view>
      <view class="tool-result__row">
        <text class="tool-result__key">必得 UP 次数</text>
        <text class="tool-result__value">{{ guaranteedUps }} 次</text>
      </view>
    </view>

    <view class="tool-panel">
      <view class="tool-panel__head">
        <text class="tool-panel__title">规则说明</text>
        <text class="tool-panel__hint">三测 → 新版</text>
      </view>
      <view class="pity-rules">
        <view class="pity-table">
          <view class="pity-table__row pity-table__row--head">
            <text class="pity-table__cell pity-table__cell--label">规则项</text>
            <text class="pity-table__cell">三测</text>
            <text class="pity-table__cell">新版</text>
          </view>
          <view v-for="rule in pityRules" :key="rule.key" class="pity-table__row">
            <text class="pity-table__cell pity-table__cell--label">{{ rule.label }}</text>
            <text class="pity-table__cell">{{ rule.before }}</text>
            <text class="pity-table__cell pity-table__cell--now">{{ rule.after }}</text>
          </view>
        </view>
        <text class="pity-rules__item">· 新版出金集中在 71~85 抽，在这个区间出金属于正常情况</text>
        <text class="pity-rules__item">· 三测口径：限定池 90 抽必得当期 UP，无「歪常驻」大保底机制</text>
        <text class="pity-rules__item">· 三测期间限定池：5星涂山小玉（90 抽保底）、5星阿妮玛（80 抽保底）</text>
        <text class="pity-rules__item">· 测试期充值消费，200% 返还付费货币（单账号上限 2000 元）</text>
        <text class="pity-rules__item">· 以上规则未经官方证实，具体以游戏内公示为准</text>
      </view>
    </view>
  </tool-shell>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { pityDefaults, pityRules } from '@/data/tools.js';

const STORAGE_KEY = 'qbxzs:pity';
const MIN_TARGET = 10;
const MAX_TARGET = 300;
const MAX_CURRENT = 300;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function readState() {
  const stored = uni.getStorageSync(STORAGE_KEY) || {};
  const current = Number(stored.current);
  const target = Number(stored.target);
  return {
    current: Number.isFinite(current) ? clamp(current, 0, MAX_CURRENT) : pityDefaults.current,
    target: Number.isFinite(target) ? clamp(target, MIN_TARGET, MAX_TARGET) : pityDefaults.target
  };
}

const state = ref(readState());
const current = computed(() => state.value.current);
const target = computed(() => state.value.target);
const plan = ref(0);
const guaranteedUps = computed(() => Math.floor((current.value + Math.max(plan.value, 0)) / 90));
const remaining = computed(() => Math.max(target.value - current.value, 0));
const percent = computed(() => (target.value ? clamp(Math.round((current.value / target.value) * 100), 0, 100) : 0));
const ruleNow = (key) => pityRules.find((rule) => rule.key === key).after;

function save(next) {
  state.value = next;
  uni.setStorageSync(STORAGE_KEY, next);
}

function step(field, delta) {
  const next = Object.assign({}, state.value);
  if (field === 'current') next.current = clamp(next.current + delta, 0, MAX_CURRENT);
  else next.target = clamp(next.target + delta, MIN_TARGET, MAX_TARGET);
  if (field === 'target' && next.target < next.current) next.current = next.target;
  save(next);
}

function reset() {
  save({ current: pityDefaults.current, target: pityDefaults.target });
  uni.showToast({ title: '已重置', icon: 'none' });
}

function saveAsTarget() {
  const nextTarget = clamp(Math.max(current.value, MIN_TARGET), MIN_TARGET, MAX_TARGET);
  save({ current: current.value, target: nextTarget });
  uni.showToast({ title: '目标已更新', icon: 'none' });
}

onShareAppMessage(() => shareCard('保底计算 · 奇波小助手', '/pages/pity/pity'));
</script>

<style>
.pity-rules {
  display: flex;
  flex-direction: column;
  gap: 14rpx;
  margin-top: 12rpx;
}

.pity-rules__item {
  color: var(--ink-2);
  font-size: 23rpx;
  line-height: 1.7;
}

.pity-table {
  overflow: hidden;
  border: 1rpx solid var(--line);
  border-radius: var(--radius-md);
}

.pity-table__row {
  display: flex;
  align-items: center;
  border-bottom: 1rpx solid var(--line);
  color: var(--ink-2);
  font-size: 23rpx;
}

.pity-table__row:last-child {
  border-bottom: none;
}

.pity-table__row--head {
  background: var(--soft);
  color: var(--ink-3);
  font-size: 22rpx;
}

.pity-table__cell {
  flex: 4;
  padding: 14rpx 10rpx;
  text-align: center;
}

.pity-table__cell--label {
  flex: 5;
  color: var(--ink);
  text-align: left;
}

.pity-table__cell--now {
  color: var(--brand-text);
  font-weight: 600;
}
</style>

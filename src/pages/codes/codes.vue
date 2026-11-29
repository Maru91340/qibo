<template>
  <view class="page" :class="{ 'theme-dark': isDark }">
    <view class="page-hero codes-hero">
      <view class="page-hero__inner">
        <text class="page-hero__eyebrow">内容与运营</text>
        <view class="page-hero__title">兑换码</view>
        <view class="page-hero__sub">只收录官方发布且能验证的兑换码。</view>
        <view class="page-hero__meta">
          <text class="page-hero__tag">已核实 {{ codeEntries.length }} 条</text>
          <text class="page-hero__tag">11 月 26 日起可兑</text>
          <text v-if="remoteUpdatedAt" class="page-hero__tag">数据更新 {{ remoteUpdatedAt }}</text>
          <text class="page-hero__tag">订阅开码提醒</text>
        </view>
      </view>
    </view>

    <view class="guide-entry" hover-class="guide-entry--hover" @tap="openGuide">
      <view class="guide-entry__badge">
        <image class="guide-entry__icon" src="/static/icons/codes.png" mode="aspectFit" />
      </view>
      <view class="guide-entry__body">
        <text class="guide-entry__title">查看兑换方法</text>
        <text class="guide-entry__desc">官网地址 · 游戏内详细路径 · 实机图示</text>
      </view>
      <view class="guide-entry__arrow">›</view>
    </view>

    <view v-if="codeEntries.length" class="code-note card">
      <text class="code-note__text">有效期：渠道码 11/26 公测开启 ~ 12/31 23:59（通用福利码截止以官方公告为准）。渠道码之间可能互斥，同一账号一般只能使用其中一条，建议选择自己下载渠道对应的码复制使用；通用福利码与渠道码是否互斥未验证。</text>
    </view>

    <view v-if="codeEntries.length" class="entry-list">
      <view v-for="code in codeEntries" :key="code.code" class="panel card">
        <view class="panel__title">
          <text class="code-value">{{ code.code }}</text>
          <text class="ct-tag ct-tag--ok">{{ code.status }}</text>
        </view>
        <view class="panel__desc panel__desc--first">{{ code.reward }}</view>
        <view v-if="code.source" class="code-entry__source">来源：{{ code.source }}</view>
        <view class="ct-actions">
          <view class="ct-btn" hover-class="ct-btn--hover" @tap="copyCode(code.code)">复制兑换码</view>
        </view>
      </view>
    </view>

    <view v-else class="ct-empty card">
      <view class="ct-empty__icon">⌘</view>
      <view class="ct-empty__title">暂无可核实的兑换码</view>
      <view class="ct-empty__text">官方发布新口令后会在这里更新；订阅提醒可以第一时间收到。</view>
      <view class="ct-actions">
        <view class="ct-btn" hover-class="ct-btn--hover" @tap="goSubscribe">订阅开码提醒</view>
        <view class="ct-btn ct-btn--ghost" hover-class="ct-btn--hover" @tap="copyGuide">复制兑换步骤</view>
      </view>
    </view>

    <view class="ct-source code-source" hover-class="ct-btn--hover" @tap="copySource">来源：官方渠道公告与社区实测汇总（游侠网 / TapTap / 巴哈姆特 / B站，点击复制巴哈姆特集中串链接，内容略有整理）</view>
    <view class="ct-source">不要向任何第三方提供账号、验证码或支付信息；本页不收录需要付费或拉新的「兑换码」。</view>

    <view v-if="guideVisible" class="cx-overlay" @tap="closeGuide">
      <view class="cx-sheet guide-sheet" @tap.stop>
        <view class="guide-sheet__head">
          <view class="guide-sheet__headings">
            <text class="guide-sheet__eyebrow">官方兑换路径 · 图文指引</text>
            <text class="guide-sheet__title">游戏内兑换方法</text>
          </view>
          <text class="guide-sheet__close" hover-class="guide-sheet__btn--hover" @tap="closeGuide">✕</text>
        </view>

        <scroll-view class="guide-sheet__scroll" scroll-y>
          <view class="redeem-guide__site">
            <text class="redeem-guide__site-label">游戏官网</text>
            <text class="redeem-guide__site-url" user-select>{{ officialSite }}</text>
            <view class="redeem-guide__site-copy" hover-class="redeem-guide__site-copy--hover" @tap="copyOfficialSite">复制</view>
          </view>
          <text class="redeem-guide__intro">礼包在游戏内激活兑换；官网用于下载客户端与查看公告。按下列路径操作即可领取奖励。</text>

          <view class="redeem-guide__steps">
            <view v-for="step in codesGuideSteps" :key="step.n" class="guide-step">
              <text class="guide-step__num">{{ step.n }}</text>
              <view class="guide-step__body">
                <text class="guide-step__title">{{ step.title }}</text>
                <text class="guide-step__text">{{ step.text }}</text>
              </view>
            </view>
          </view>

          <view v-if="guideShotsOpen" class="redeem-guide__shots">
            <view v-for="step in codesGuideSteps" :key="step.image" class="guide-shot">
              <image class="guide-shot__img" :src="codesGuideAsset(step.image)" mode="widthFix" />
              <text class="guide-shot__cap">{{ step.n }}. {{ step.title }}</text>
            </view>
          </view>
        </scroll-view>

        <view class="guide-sheet__footer">
          <view class="guide-sheet__btn" hover-class="guide-sheet__btn--hover" @tap="toggleGuideShots">
            {{ guideShotsOpen ? '收起图示' : '查看实机图示' }}
          </view>
          <view class="guide-sheet__btn guide-sheet__btn--ghost" hover-class="guide-sheet__btn--hover" @tap="copyGuide">复制步骤</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { onMounted, ref } from 'vue';
import { onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { codeEntries as builtinCodeEntries } from '@/data/content.js';
import { fetchCodes } from '@/services/codes-config.js';
import { OFFICIAL_SITE, codesGuideSteps, codesGuideAsset } from '@/data/codes-guide.js';

// 兜底：内置静态表；onMounted 后若 getCodes 云函数返回数据则整表替换（云端动态更新）。
const codeEntries = ref(builtinCodeEntries);
const remoteUpdatedAt = ref('');

onMounted(async () => {
  const remote = await fetchCodes();
  if (remote && remote.codes.length) {
    codeEntries.value = remote.codes;
    remoteUpdatedAt.value = remote.updatedAt;
  }
});

const guideVisible = ref(false);
const guideShotsOpen = ref(false);

function openGuide() {
  guideShotsOpen.value = false;
  guideVisible.value = true;
}

function closeGuide() {
  guideVisible.value = false;
}

function toggleGuideShots() {
  guideShotsOpen.value = !guideShotsOpen.value;
}

function copyOfficialSite() {
  uni.setClipboardData({ data: OFFICIAL_SITE });
}

function copyCode(code) {
  uni.setClipboardData({ data: code });
}

function copySource() {
  uni.setClipboardData({ data: 'https://forum.gamer.com.tw/C.php?bsn=79865&snA=625' });
}

function copyGuide() {
  const steps = codesGuideSteps.map((step) => `${step.n}. ${step.title}：${step.text}`).join('\n');
  uni.setClipboardData({ data: `游戏官网：${OFFICIAL_SITE}\n\n游戏内兑换详细路径：\n${steps}` });
}

function goSubscribe() {
  uni.navigateTo({ url: '/pages/subscribe/subscribe' });
}

onShareAppMessage(() => shareCard('兑换码 · 奇波小助手', '/pages/codes/codes'));
</script>

<style>
.codes-hero {
  background: linear-gradient(135deg, #4a2a10 0%, #b96a00 55%, #f2b50c 100%);
}

/* 兑换方法入口卡片：图标 + 文字，点开弹框看详细路径（微信审核要求官网链接 + 详细路径） */
.guide-entry {
  display: flex;
  align-items: center;
  gap: 22rpx;
  margin-bottom: 20rpx;
  padding: 24rpx;
  border: 1rpx solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--card-bg);
  box-shadow: var(--shadow-card);
}

.guide-entry--hover {
  opacity: 0.82;
}

.guide-entry__badge {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 88rpx;
  height: 88rpx;
  border-radius: 24rpx;
  background: linear-gradient(135deg, var(--brand-soft) 0%, var(--soft) 100%);
}

.guide-entry__icon {
  width: 52rpx;
  height: 52rpx;
}

.guide-entry__body {
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  flex: 1;
}

.guide-entry__title {
  color: var(--ink);
  font-size: 32rpx;
  font-weight: 700;
}

.guide-entry__desc {
  color: var(--ink-2);
  font-size: 23rpx;
}

.guide-entry__arrow {
  flex-shrink: 0;
  color: var(--ink-3);
  font-size: 44rpx;
  line-height: 1;
}

/* 兑换方法弹框：默认只展示文字路径，图示按需展开 */
.guide-sheet {
  display: flex;
  flex-direction: column;
  max-height: 78vh;
}

.guide-sheet__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  padding-bottom: 20rpx;
  border-bottom: 1rpx solid var(--line);
}

.guide-sheet__headings {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.guide-sheet__eyebrow {
  color: var(--brand-text);
  font-size: 22rpx;
  font-weight: 600;
}

.guide-sheet__title {
  color: var(--ink);
  font-size: 34rpx;
  font-weight: 700;
}

.guide-sheet__close {
  flex-shrink: 0;
  padding: 8rpx 12rpx;
  color: var(--ink-3);
  font-size: 30rpx;
}

.guide-sheet__scroll {
  flex: 1;
  min-height: 0;
  max-height: 54vh;
}

.guide-sheet__footer {
  display: flex;
  gap: 16rpx;
  padding-top: 20rpx;
  border-top: 1rpx solid var(--line);
}

.guide-sheet__btn {
  flex: 1;
  padding: 20rpx 0;
  border-radius: 999rpx;
  background: var(--brand);
  color: #fff;
  text-align: center;
  font-size: 26rpx;
  font-weight: 600;
}

.guide-sheet__btn--ghost {
  background: var(--soft);
  color: var(--ink-2);
}

.guide-sheet__btn--hover {
  opacity: 0.8;
}

.redeem-guide__site {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12rpx;
  margin-top: 22rpx;
  padding: 16rpx 18rpx;
  border-radius: var(--radius-md);
  background: var(--soft);
}

.redeem-guide__site-label {
  flex-shrink: 0;
  color: var(--ink-2);
  font-size: 24rpx;
  font-weight: 600;
}

.redeem-guide__site-url {
  flex: 1;
  min-width: 300rpx;
  color: var(--brand-text);
  font-size: 24rpx;
  word-break: break-all;
}

.redeem-guide__site-copy {
  flex-shrink: 0;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  background: var(--brand);
  color: #fff;
  font-size: 22rpx;
}

.redeem-guide__site-copy--hover {
  opacity: 0.8;
}

.redeem-guide__intro {
  display: block;
  margin: 20rpx 0 8rpx;
  color: var(--ink-2);
  font-size: 24rpx;
  line-height: 1.7;
}

.redeem-guide__steps {
  margin-top: 8rpx;
}

.guide-step {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
  padding: 16rpx 0;
  border-bottom: 1rpx solid var(--line);
}

.guide-step:last-child {
  border-bottom: none;
}

.guide-step__num {
  flex-shrink: 0;
  width: 40rpx;
  height: 40rpx;
  border-radius: 50%;
  background: var(--brand-soft);
  color: var(--brand-text);
  text-align: center;
  line-height: 40rpx;
  font-size: 24rpx;
  font-weight: 700;
}

.guide-step__body {
  display: flex;
  flex-direction: column;
  gap: 6rpx;
  flex: 1;
}

.guide-step__title {
  color: var(--ink);
  font-size: 26rpx;
  font-weight: 600;
}

.guide-step__text {
  color: var(--ink-2);
  font-size: 24rpx;
  line-height: 1.65;
}

.redeem-guide__shots {
  margin-top: 20rpx;
  padding-top: 20rpx;
  border-top: 1rpx dashed var(--line);
}

.guide-shot {
  margin-bottom: 24rpx;
}

.guide-shot:last-child {
  margin-bottom: 0;
}

.guide-shot__img {
  display: block;
  width: 100%;
  border-radius: var(--radius-md);
  background: var(--soft);
}

.guide-shot__cap {
  display: block;
  margin-top: 10rpx;
  color: var(--ink-2);
  font-size: 22rpx;
}

.code-value {
  color: var(--ink);
  font-size: 32rpx;
  font-weight: 700;
  letter-spacing: 2rpx;
}

.code-entry__source {
  margin-top: 10rpx;
  font-size: 22rpx;
  color: #8893a4;
}

.code-note {
  margin-bottom: 20rpx;
  padding: 20rpx 24rpx;
}

.code-note__text {
  display: block;
  color: var(--ink-2);
  font-size: 24rpx;
  line-height: 1.7;
}

.code-source {
  margin-bottom: -16rpx;
}

</style>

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

    <view class="panel card">
      <view class="panel__title">兑换步骤</view>
      <view class="ct-step">
        <text class="ct-step__num">1</text>
        <text class="ct-step__text">进入游戏，在主界面或设置里找到「兑换码 / 礼包码」入口。</text>
      </view>
      <view class="ct-step">
        <text class="ct-step__num">2</text>
        <text class="ct-step__text">输入或粘贴兑换码，注意大小写与前后空格。</text>
      </view>
      <view class="ct-step">
        <text class="ct-step__num">3</text>
        <text class="ct-step__text">奖励通常发送到游戏内邮件，以实际提示为准。</text>
      </view>
    </view>

    <view class="section-title">
      <text>常见问题</text>
      <text class="section-title__more">防骗提示</text>
    </view>

    <view class="ct-accordion card">
      <view v-for="faq in codeFaq" :key="faq.q" class="code-faq">
        <view class="ct-accordion__head" hover-class="facet-chip--hover" @tap="toggleFaq(faq.q)">
          <text class="ct-accordion__title">{{ faq.q }}</text>
          <text class="ct-accordion__arrow" :class="{ 'ct-accordion__arrow--open': openFaq === faq.q }">›</text>
        </view>
        <view v-if="openFaq === faq.q" class="ct-accordion__body">
          <text class="faq-text">{{ faq.a }}</text>
        </view>
      </view>
    </view>

    <view class="ct-source code-source" hover-class="ct-btn--hover" @tap="copySource">来源：官方渠道公告与社区实测汇总（游侠网 / TapTap / 巴哈姆特 / B站，点击复制巴哈姆特集中串链接，内容略有整理）</view>
    <view class="ct-source">不要向任何第三方提供账号、验证码或支付信息；本页不收录需要付费或拉新的「兑换码」。</view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { onMounted, ref } from 'vue';
import { onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { codeEntries as builtinCodeEntries, codeFaq } from '@/data/content.js';
import { fetchCodes } from '@/services/codes-config.js';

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

const openFaq = ref(codeFaq[0].q);

function toggleFaq(key) {
  openFaq.value = openFaq.value === key ? '' : key;
}

function copyCode(code) {
  uni.setClipboardData({ data: code });
}

function copySource() {
  uni.setClipboardData({ data: 'https://forum.gamer.com.tw/C.php?bsn=79865&snA=625' });
}

function copyGuide() {
  uni.setClipboardData({
    data: '兑换步骤：游戏内找到兑换码入口 → 输入兑换码（注意大小写与空格）→ 奖励发送到游戏内邮件。入口位置以游戏内实际提示为准。'
  });
}

function goSubscribe() {
  uni.navigateTo({ url: '/pages/subscribe/subscribe' });
}

onShareAppMessage(shareCard('兑换码 · 奇波小助手', '/pages/codes/codes'));
</script>

<style>
.codes-hero {
  background: linear-gradient(135deg, #4a2a10 0%, #b96a00 55%, #f2b50c 100%);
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

.code-faq {
  border-bottom: 1rpx solid var(--line);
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

.code-faq:last-child {
  border-bottom: none;
}

.faq-text {
  display: block;
  color: var(--ink-2);
  font-size: 24rpx;
  line-height: 1.7;
}
</style>

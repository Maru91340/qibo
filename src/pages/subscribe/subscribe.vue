<template>
  <view class="page" :class="{ 'theme-dark': isDark }">
    <view class="page-hero subscribe-hero">
      <view class="page-hero__inner">
        <text class="page-hero__eyebrow">内容与运营</text>
        <view class="page-hero__title">订阅提醒</view>
        <view class="page-hero__sub">选择你关心的更新类型；当前只做本机记录，消息模板配置后才会真正推送。</view>
        <view class="page-hero__meta">
          <text class="page-hero__tag">已开启 {{ enabledCount }} / {{ topics.length }}</text>
          <text class="page-hero__tag">本地保存</text>
        </view>
      </view>
    </view>

    <view class="sub-list card">
      <view
        v-for="topic in topics"
        :key="topic.id"
        class="sub-row"
        hover-class="sub-row--hover"
        hover-stay-time="90"
        @tap="toggle(topic.id)"
      >
        <view class="sub-row__text">
          <view class="sub-row__title">
            <text>{{ topic.title }}</text>
            <text class="ct-tag ct-tag--ghost">{{ topic.cadence }}</text>
          </view>
          <view class="sub-row__desc">{{ topic.desc }}</view>
          <view v-if="topic.entry" class="sub-row__entry">入口：{{ topic.entry }}</view>
        </view>
        <view class="sub-switch" :class="{ 'sub-switch--on': active[topic.id] }">
          <view class="sub-switch__knob" />
        </view>
      </view>
    </view>

    <view class="ct-actions">
      <view class="ct-btn" hover-class="ct-btn--hover" @tap="setAll(true)">全部开启</view>
      <view class="ct-btn ct-btn--ghost" hover-class="ct-btn--hover" @tap="setAll(false)">全部关闭</view>
    </view>

    <view class="panel card">
      <view class="panel__title">当前状态</view>
      <view class="panel__desc panel__desc--first">{{ statusText }}</view>
      <view class="kv__row">
        <text class="kv__key">保存位置</text>
        <text class="kv__value">本机小程序存储</text>
      </view>
      <view class="kv__row">
        <text class="kv__key">推送方式</text>
        <text class="kv__value">{{ pushStatusText }}</text>
      </view>
    </view>

    <view class="panel card">
      <view class="panel__title">为什么还没收到推送</view>
      <view class="panel__desc panel__desc--first">
        小程序订阅消息需要在微信后台配置模板 ID，并在用户授权后由服务端下发。当前版本先把订阅项和本地记录做好，模板配置完成后即可接入。
      </view>
    </view>

    <view class="ct-source">订阅偏好只保存在本机，不上传云端；清理小程序缓存会重置。</view>
  </view>
</template>

<script setup>
import { useTheme } from '@/utils/theme.js';

const { isDark } = useTheme();
import { computed, ref } from 'vue';
import { onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { subscribeTopics } from '@/data/content.js';

const STORAGE_KEY = 'qbxzs:subscribe';
const topics = subscribeTopics;
// ============================================================================
// 订阅消息推送 · 现状与实施备忘（2026-12-01 分析，功能暂搁置，待审核版发布后再做）
// ----------------------------------------------------------------------------
// 【一、身份机制：为什么不能照抄普通小程序的 openid 写法】
// 本项目的云开发环境是「跨应用共享」模式：
//   - 使用方（本小程序）：wx76c07a501ca942a0
//   - 资源方（云环境宿主）：wx175a2a7772b2640c，环境 cloud1-d7gx1tocd9762a9ba
//   - 证据：src/config/cloud.js 的 CLOUD_RESOURCE_APP_ID / CLOUD_ENV_ID，
//     src/services/cloud.js 用 new Cloud({ resourceAppid, resourceEnv }) 跨应用调用（wx 云服务）。
// 微信官方机制（跨账号环境共享下的云调用）：
//   - 资源方云函数里 getWXContext().OPENID 拿不到「使用方用户」的 openid（为空或属于资源方体系）；
//   - 使用方真实身份在 getWXContext().FROM_OPENID，使用方 appid 在 FROM_APPID；
//   - 下发订阅消息必须以使用方身份调用：
//       cloud.openapi({ appid: 'wx76c07a501ca942a0' }).subscribeMessage.send({
//         touser: cloud.getWXContext().FROM_OPENID, templateId, data, page,
//         miniprogram_state: 'developer' | 'trial' | 'formal'
//       })
//     不指定 appid 会用资源方身份发，报 40003 invalid openid（社区已验证的坑）。
//   - ocrGacha 早就踩过这个坑：index.js:587 用 openid || clientAnonId 做限额，
//     analysis.vue:296 的 getClientAnonId() 是本地 anon-<时间戳>-<随机> 匿名安装 ID，
//     只按「安装」维度稳定（清缓存/换设备会变），不是系统设备号，也不是按人。
//     订阅消息不能用这种兜底：touser 必须是真实 openid，否则接口直接拒绝。
//   - 定时触发器（syncOrderBoard 那类）没有用户调用上下文，FROM_OPENID 是空的，
//     所以「定时推送」不能靠触发时取身份，必须在用户授权那一刻把 openid 存进库。
//
// 【二、一次性订阅的硬约束】
// 后台模板是一次性订阅：用户点一次 requestSubscribeMessage 授权 = 1 条下发额度。
// 没有授权记录，云函数也发不出去（43101）。额度在微信服务端，本项目的库只能做辅助计数。
// 因此「不进小程序页面、纯后台发测试消息」做不到——至少要有一个用户点授权的入口。
//
// 【三、当前状态 / 缺什么】
//   - SUBSCRIBE_TEMPLATE_IDS 为空：请求授权的接口现在点也不会生效，只是本地记录。
//   - 没有订阅关系表：服务端不知道谁订阅了什么，无法下发。
//   - 没有下发云函数：全项目搜不到 subscribeMessage.send 调用。
//   - 没有用户 openid 的入库链路（授权时拿 FROM_OPENID 存库）。
//   - config.json 的 openapi 权限目前只有 ocr.printedText，下发函数要加 subscribeMessage.send。
//
// 【四、测试计划（等用户给模板 ID + 字段 key/类型后执行）】
//   1) 用户从公众平台「订阅消息 → 我的模板」复制可用的模板 ID（确认是在 wx76c07a501ca942a0 申请的）；
//      同时抄下每个字段的 key 和类型（thing1 / number2 / date3 / phrase4 等），data 的 key 必须一字不差。
//   2) 新建 sendTestSubscribe 云函数：
//      cloud.openapi({ appid: 'wx76c07a501ca942a0' }).subscribeMessage.send({
//        touser: FROM_OPENID, templateId, data, page: 'pages/index/index',
//        miniprogram_state: 'developer'（真机预览）/ 'trial'（体验版）/ 'formal'（正式版）
//      })
//   3) 建一个独立的临时测试页（不挂正式导航、测完删除），一个按钮调
//      requestSubscribeMessage({ tmplIds: [模板ID] }) 授权，再调测试云函数发送。
//   4) 开发者工具真机预览扫码 → 点按钮授权 → 消息进微信「服务通知」。
//      授权一次只能发一条，再测要再点一次授权。
//
// 【五、正式接入建议（审核版发布后再做）】
//   - 先做最小闭环：只接「涨幅变动通知」一个模板 + 「今日主题日报」一个订阅项，
//     跑通 授权 → 上云 → 定时下发 → 扣额度，再考虑「指定商品到价」第二个模板。
//   - 订阅关系表字段：openid（FROM_OPENID）、模板 ID、订阅项、关注商品、期望价、
//     剩余额度（本地估算，真实额度在微信侧）、updatedAt。
//   - 下发时机挂在 syncOrderBoard 之后：同步完读订阅表，匹配主题变化/商品价格，有额度就发。
//   - 订阅页要显示剩余额度，为 0 时引导用户重新授权（参考洛克精灵工坊的做法）。
//   - 文案避开「金币自由」这类诱导话术，用「今日行情，仅供参考」；微信内不做转发领福利。
// ============================================================================
// P2-2 订阅消息接线（2026-11-04）：在微信公众平台-订阅消息申请模板后，把模板 ID 填入
// 该数组即可（最多 3 条/次请求），无需再改任何逻辑；为空时保持「本地记录」优雅降级。
const SUBSCRIBE_TEMPLATE_IDS = [];
const pushStatusText = SUBSCRIBE_TEMPLATE_IDS.length
  ? '微信订阅消息（已接入）'
  : '订阅消息（模板待配置，先本地记录）';

function requestSubscribe() {
  // #ifdef MP-WEIXIN
  if (!SUBSCRIBE_TEMPLATE_IDS.length) {
    uni.showToast({ title: '订阅消息模板待配置，已先本地记录', icon: 'none' });
    return;
  }
  uni.requestSubscribeMessage({
    tmplIds: SUBSCRIBE_TEMPLATE_IDS.slice(0, 3),
    fail: () => uni.showToast({ title: '未获得订阅授权，仍保留本地记录', icon: 'none' })
  });
  // #endif
  // #ifndef MP-WEIXIN
  uni.showToast({ title: '当前端仅本地记录，小程序端可接收订阅消息', icon: 'none' });
  // #endif
}

function readActive() {
  const stored = uni.getStorageSync(STORAGE_KEY);
  const base = {};
  topics.forEach((topic) => {
    base[topic.id] = Boolean(stored && stored[topic.id]);
  });
  return base;
}

const active = ref(readActive());

const enabledCount = computed(() => topics.filter((topic) => active.value[topic.id]).length);

const statusText = computed(() => {
  if (!enabledCount.value) return '还没有开启任何提醒，点上方开关选择关注的内容。';
  const names = topics.filter((topic) => active.value[topic.id]).map((topic) => topic.title);
  return `已记录 ${enabledCount.value} 项：${names.join('、')}。`;
});

function save() {
  uni.setStorageSync(STORAGE_KEY, active.value);
}

function toggle(id) {
  const turningOn = !active.value[id];
  active.value = Object.assign({}, active.value, { [id]: !active.value[id] });
  save();
  if (turningOn) requestSubscribe();
}

function setAll(value) {
  const wasOff = enabledCount.value === 0;
  const next = {};
  topics.forEach((topic) => {
    next[topic.id] = value;
  });
  active.value = next;
  save();
  if (value && wasOff) {
    requestSubscribe();
  } else {
    uni.showToast({ title: value ? '已全部开启' : '已全部关闭', icon: 'none' });
  }
}

onShareAppMessage(() => shareCard('订阅提醒 · 奇波小助手', '/pages/subscribe/subscribe'));
</script>

<style>
.subscribe-hero {
  background: linear-gradient(135deg, #1f3d9e 0%, #2f6bff 55%, #00b3a4 100%);
}

.sub-list {
  padding: 6rpx 26rpx;
}

.sub-row {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 24rpx 0;
  border-bottom: 1rpx solid var(--line);
  transition: transform 0.16s ease;
}

.sub-row:last-child {
  border-bottom: none;
}

.sub-row--hover {
  transform: scale(0.99);
}

.sub-row__text {
  flex: 1;
  min-width: 0;
}

.sub-row__title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
  color: var(--ink);
  font-size: 27rpx;
  font-weight: 600;
}

.sub-row__desc {
  margin-top: 6rpx;
  color: var(--ink-3);
  font-size: 22rpx;
  line-height: 1.6;
}

.sub-switch {
  position: relative;
  flex: none;
  width: 88rpx;
  height: 48rpx;
  border-radius: 999rpx;
  background: var(--soft);
  border: 1rpx solid var(--line);
  transition: background 0.2s ease;
}

.sub-switch--on {
  background: var(--brand);
  border-color: var(--brand);
}

.sub-switch__knob {
  position: absolute;
  top: 4rpx;
  left: 4rpx;
  width: 38rpx;
  height: 38rpx;
  border-radius: 50%;
  background: var(--card-bg);
  box-shadow: 0 2rpx 6rpx rgba(17, 21, 44, 0.2);
  transition: transform 0.2s ease;
}

.sub-switch--on .sub-switch__knob {
  transform: translateX(40rpx);
}

.sub-row__entry {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #a8aeb9;
}
</style>

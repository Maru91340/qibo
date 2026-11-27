// 微信激励视频广告（2026-11-26 流量主已开通，广告位「模拟抽卡加次」）。
// 产品规则：①完整观看才发奖（onClose res.isEnded 为真）②发奖立即 +AD_BONUS（本地记账）。
// 无填充/未加载/不支持 → 返回失败原因且不发奖，禁止任何"确认即加次"的兜底（审核风险）。
//
// 2026-11-26 防重入改造：
// - onClose/onError 全局只绑定一次（重复绑定会多次回调 → 一次看广告 +300×2）；
// - 展示中（session 非空）拒绝重复拉起，连点只回调一次「广告正在展示中」；
// - show 失败的 load→show 重试期间挂起 onError 终结（retrying 标志），
//   避免重试成功后用户看完广告却因 session 已清空而拿不到奖励。
export const AD_UNIT_ID = 'adunit-f0fac10aaf939d30';

let rewarded = null;
let bound = false;
let session = null; // 当前会话槽：{ onResult }；展示中非空，回调后清空防重放
let retrying = false; // show 失败后的 load→show 重试进行中（期间忽略 onError）

/** 激励视频单例：wx.createRewardedVideoAd 全局只应创建一次。 */
function getRewardedAd() {
  // #ifdef MP-WEIXIN
  if (!rewarded) rewarded = wx.createRewardedVideoAd({ adUnitId: AD_UNIT_ID });
  return rewarded;
  // #endif
  // #ifndef MP-WEIXIN
  return null;
  // #endif
}

/** 结束当前会话：清槽防重放，再把结果交给调用侧回调。 */
function finish(result) {
  retrying = false;
  const current = session;
  session = null;
  if (current) current.onResult(result);
}

/** 全局只绑一次回调：handler 只读 session 槽分发，重复 show 不再叠加绑定。 */
function ensureBound(ad) {
  if (bound) return;
  bound = true;
  ad.onClose((res) => {
    finish(res && res.isEnded === true
      ? { ok: true }
      : { ok: false, reason: '需完整观看广告才能获得加次' });
  });
  ad.onError(() => {
    // load→show 重试期间 onError 会被触发（无填充等），此时交给重试路径收尾
    if (!retrying) finish({ ok: false, reason: '广告暂时不可用，请稍后再试' });
  });
}

/**
 * 拉起激励视频，结果经 onResult 回调返回：
 * - { ok:true }                          完整观看，可发奖
 * - { ok:false, reason }                 中途关闭 / 广告不可用 / 展示中重复拉起（reason 直接可 toast）
 * - { ok:false, reason:'unsupported' }   非微信小程序环境（调用方自行决定兜底）
 */
export function showRewardedAd({ onResult }) {
  // #ifdef MP-WEIXIN
  if (session) {
    onResult({ ok: false, reason: '广告正在展示中，请稍候' });
    return;
  }
  const ad = getRewardedAd();
  if (!ad) {
    onResult({ ok: false, reason: '广告暂时不可用，请稍后再试' });
    return;
  }
  ensureBound(ad);
  session = { onResult };
  retrying = false;
  ad.show().catch(() => {
    // 首次 show 失败（常见无填充）：load 后重试一次，再失败按不可用降级
    if (!session) return; // onError 已终结会话
    retrying = true;
    ad.load()
      .then(() => {
        if (!session) return undefined; // 会话已被终结，放弃重试
        return ad.show();
      })
      .catch(() => {
        retrying = false;
        finish({ ok: false, reason: '广告暂时不可用，请稍后再试' });
      });
  });
  // #endif
  // #ifndef MP-WEIXIN
  onResult({ ok: false, reason: 'unsupported' });
  // #endif
}

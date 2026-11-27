/**
 * 横屏恢复（仅微信端）：激励视频广告关闭后，微信会把固定横屏页打回竖屏（社区已知 bug）。
 * wx.setPageOrientation 没有对应的 uni.* 封装，且本项目 check.mjs 禁止页面 .vue 直接调用 wx.*，
 * 因此收敛到本模块统一调用。
 */

/** 强制转回横屏：立即 + 两次延迟重设（部分机型需等系统完成竖屏回弹后再设才生效）。 */
export function restoreLandscape() {
  // #ifdef MP-WEIXIN
  const apply = () => {
    if (typeof wx !== 'undefined' && wx.setPageOrientation) {
      wx.setPageOrientation({ orientation: 'landscape', fail: () => {} });
    }
  };
  apply();
  setTimeout(apply, 150);
  setTimeout(apply, 450);
  // #endif
}

'use strict';

// 首页运营配置（云控开关）。
// 工作流：审核版本保持 enabled: false 部署 → 小程序过审发布后，把 enabled 改为 true
// → 在开发者工具右键本云函数「上传并部署：云端安装依赖」即可生效，无需发小程序新版本。
// 安全默认：客户端拉取失败/超时一律视为隐藏，不会因云函数异常而意外展示。
const HOME_CONFIG = {
  // 首页顶部 banner（hero 图）：crop-home-banner.py 裁剪的公测宣传图，已上传云存储
  // （images/home/home-hero-tushan-xiaoyu.webp）。纯展示图无交互风险；如需临时隐藏
  // （例如审核版），把 enabled 改为 false 重新部署本云函数即可，客户端自动退回内置图。
  banner: {
    enabled: true,
    fileID: 'cloud://cloud1-d7gx1tocd9762a9ba.636c-cloud1-d7gx1tocd9762a9ba-1485155108/images/home/home-hero-tushan-xiaoyu.webp'
  },
  qqGroup: {
    enabled: true, // 2026-11-29 审核通过后开启（首页「玩家交流群」卡片）
    title: '玩家交流群',
    desc: '开荒组队、攻略讨论、抽卡战报，欢迎来群里一起聊',
    number: '243471845'
  }
};

function response(data) {
  return { code: 0, message: 'success', data };
}

exports.main = async () => response(HOME_CONFIG);

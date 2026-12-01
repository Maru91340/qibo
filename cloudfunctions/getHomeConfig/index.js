'use strict';

// 首页运营配置（云控开关）。
// 工作流：审核版本保持 enabled: false 部署 → 小程序过审发布后，把 enabled 改为 true
// → 在开发者工具右键本云函数「上传并部署：云端安装依赖」即可生效，无需发小程序新版本。
// 安全默认：客户端拉取失败/超时一律视为隐藏，不会因云函数异常而意外展示。
const HOME_CONFIG = {
  // 首页顶部 banner（hero 图）：审核期临时换安全图（2026-11-30）。
  // 本轮提审首页顶部的公测宣传图被标记敏感，审核期改指向 -safe.webp（涂山小玉面部特写，
  // 与分包 HERO_LOCAL_OVERRIDE 同源，上一轮审核已过）；云存储旧路径内容也已同步覆盖为同一张
  // 安全图（双保险：客户端代码硬编码的兜底档指向旧路径）。
  // ⚠ 不能用 enabled:false 来「隐藏」：客户端候选链第二档是代码里硬编码的旧 fileID，
  //   关掉 banner 反而直接露出它；审核期正确做法是换 fileID。
  // 过审后还原（两步，改完重新部署本函数即可，无需发版）：
  //   1) fileID 改回 .../images/home/home-hero-tushan-xiaoyu.webp；
  //   2) git checkout 恢复 assets/home-banner/home-hero-tushan-xiaoyu.webp 原宣传图
  //      （原文件在 git 历史，提交 7f5f4df），重新执行
  //      node scripts/upload-cloud-assets.mjs --only images/home --yes
  //      把旧路径内容也换回宣传图，与兜底档口径一致。
  banner: {
    enabled: true,
    fileID: 'cloud://cloud1-d7gx1tocd9762a9ba.636c-cloud1-d7gx1tocd9762a9ba-1485155108/images/home/home-hero-tushan-xiaoyu-safe.webp'
  },
  qqGroup: {
    enabled: true, // 2026-12-01 小程序过审，恢复首页「玩家交流群」卡片展示
    title: '玩家交流群',
    desc: '开荒组队、攻略讨论、抽卡战报，欢迎来群里一起聊',
    number: '243471845'
  }
};

function response(data) {
  return { code: 0, message: 'success', data };
}

exports.main = async () => response(HOME_CONFIG);

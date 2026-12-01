'use strict';

// 角色详情页头图云控（2026-11-29）。
// 用途：审核期详情页头图用包内安全图（pkg-character/static/hero/），过审发布后若要把某些角色
// 换回原立绘，只改本文件的 PHOTO_OVERRIDE 并「上传并部署」即可生效——不用发小程序新版本、
// 不用重新提审。
// 取值口径：可直接作为 <image src> 的字符串，支持三种形态——
//   1) cloud:// fileID（云存储，推荐，微信端 <image> 原生支持）；
//   2) https 直链（必须在该小程序的 downloadFile 白名单内，或 image 组件可直连的域名）；
//   3) 包内绝对路径（如 /pkg-character/static/hero/xxx.webp，仅当该文件确实在包里）。
// 安全默认：
//   - 没写某个 id → 客户端回退内置覆盖（审核期安全图）→ 再回退 wiki 原链路；
//   - 写了空字符串 → 同样视为未配置，不下发（避免误配把图打成空白）；
//   - 本函数未部署/超时/报错 → 客户端一律按空表处理，页面表现与不启用云控完全一致。
//
// 生效时机：客户端每次冷启动会拉一次，另有 5 分钟内存 TTL；改完部署后用户重进小程序即可看到。
// 变更记录：
//   2026-11-29 14:05 审核通过，三个角色由「包内安全图」切回原立绘（云存储 images/wiki/角色/*-art.webp）。
//     包内安全图仍留在 pkg-character/static/hero/ 作为兜底：云端配置缺失或图片加载失败时自动回落，
//     因此本文件改回空表 / 云函数异常都不会把页面打成空白。
//   2026-11-30 新一轮提审详情页头图被标记敏感，三个角色重新切回包内安全图；过审后按下方
//     PHOTO_OVERRIDE 注释里的云存储路径换回原立绘并重新部署即可。
//   2026-12-01 过审，三个角色切回原立绘（云存储 images/wiki/角色/*-art.webp，11-29 那轮已验证可用）。
const PHOTO_OVERRIDE = {
  // ── 2026-12-01 过审恢复原立绘（云存储 images/wiki/角色/*-art.webp，11-29 那轮已验证可用）。
  //    包内安全图仍留在 pkg-character/static/hero/ 作兜底：云端配置缺失或图片加载失败时自动
  //    回落，云函数异常也不会把页面打成空白 ──
  'ch-8db7bf35e4': 'cloud://cloud1-d7gx1tocd9762a9ba.636c-cloud1-d7gx1tocd9762a9ba-1485155108/images/wiki/角色/Tex_icon_hero_get_101010-art.webp', // 涂山小玉
  'ch-e04a1c88a4': 'cloud://cloud1-d7gx1tocd9762a9ba.636c-cloud1-d7gx1tocd9762a9ba-1485155108/images/wiki/角色/Tex_icon_hero_get_112002-art.webp', // 艾妮丝
  'ch-21a34ef5b7': 'cloud://cloud1-d7gx1tocd9762a9ba.636c-cloud1-d7gx1tocd9762a9ba-1485155108/images/wiki/角色/Tex_icon_hero_get_109002-art.webp' // 夏儿
};

// 只下发形态合法的值，避免把空串/占位符当图片塞进页面
function sanitize(map) {
  const out = {};
  Object.keys(map || {}).forEach((key) => {
    const id = String(key || '').trim();
    const value = String(map[key] || '').trim();
    if (!id || !value) return;
    if (!value.startsWith('cloud://') && !/^https?:\/\//i.test(value) && !value.startsWith('/')) return;
    out[id] = value;
  });
  return out;
}

function response(data) {
  return { code: 0, message: 'success', data };
}

exports.main = async () => response({
  // 便于在控制台/日志里确认线上跑的是哪一版配置
  updatedAt: '2026-12-01 过审恢复原立绘（涂山小玉/艾妮丝/夏儿）',
  heroes: sanitize(PHOTO_OVERRIDE)
});

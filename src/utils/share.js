// 统一分享卡片构建。
// 默认封面走云存储 cloud:// fileID（微信端分享卡片原生支持 fileID，见 onShareAppMessage 文档），
// 不占主包体积，换图无需发版（控制台覆盖同路径文件即可，注意分享卡片有 CDN 缓存）。
// 详情页可传入第三个参数覆盖为条目立绘（传入 srcOf/heroIcon 等解析后的地址，H5 端无用、微信端生效）。
// 审核整改（2026-11-24）：原 default-cover.webp 为官方公测 KV 原图（含官方 LOGO/立绘/版权署名），
// 触发「混淆官方服务」3.2 判定，已弃用。新封面为 AI 原创插画合成的品牌卡片（5:4，无任何官方素材）。
// 采用新文件名绕开分享卡片 CDN 缓存；旧文件需在云存储控制台删除。
export const DEFAULT_SHARE_IMAGE =
  'cloud://cloud1-d7gx1tocd9762a9ba.636c-cloud1-d7gx1tocd9762a9ba-1485155108/images/share/default-cover-v2.webp';

export function shareCard(title, path, imageUrl) {
  return { title, path, imageUrl: imageUrl || DEFAULT_SHARE_IMAGE };
}

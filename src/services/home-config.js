import { callCloudFunction } from './cloud.js';

// 首页运营配置（云控）：由 getHomeConfig 云函数返回。
// 安全默认：拉取失败 / 超时 / enabled 为 false，一律返回空配置（不渲染）。
// 审核版本 = 云函数 enabled:false；过审后改云函数配置重新部署即可显示，无需发版。
const EMPTY = { qqGroup: null, banner: null };

// banner（首页顶部 hero 图）：仅接受 cloud:// 前缀的 fileID（微信端 image 组件直显），
// 其余任何异常配置（未启用/路径不对/类型不对）一律视为未启用，由页面候选链兜底。
function parseBanner(raw) {
  if (!raw || !raw.enabled) return null;
  const fileID = typeof raw.fileID === 'string' ? raw.fileID : '';
  if (fileID.indexOf('cloud://') !== 0) return null;
  return { fileID };
}

function parseConfig(data) {
  const banner = parseBanner(data && data.banner);
  const group = data && data.qqGroup;
  if (!group || !group.enabled || !group.number) return { qqGroup: null, banner };
  return {
    qqGroup: {
      title: String(group.title || '玩家交流群'),
      desc: String(group.desc || ''),
      number: String(group.number)
    },
    banner
  };
}

export async function fetchHomeConfig() {
  try {
    const result = await callCloudFunction('getHomeConfig', {}, 6000);
    return parseConfig(result);
  } catch (error) {
    return EMPTY;
  }
}

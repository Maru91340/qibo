import { callCloudFunction } from './cloud.js';

// 兑换码云控：getCodes 云函数（数据库 codes 集合）下发。
// 安全默认：拉取失败 / 超时 / 未部署 / 返回空列表，一律返回 null，
// 页面回退 src/data/content.js 的内置 codeEntries，不会开天窗。
// 动态更新方式：云开发控制台 → 数据库 → codes 集合改记录，无需发版。

function parseRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const code = String(raw.code || '').trim();
      if (!code) return null;
      return {
        code,
        status: String(raw.status || '可兑换'),
        reward: String(raw.reward || ''),
        source: String(raw.source || ''),
        note: String(raw.note || '')
      };
    })
    .filter(Boolean);
}

function parseCodes(data) {
  const codes = parseRows(data && data.codes);
  if (!codes.length) return null;
  return {
    codes,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : ''
  };
}

export async function fetchCodes() {
  try {
    const result = await callCloudFunction('getCodes', {}, 6000);
    return parseCodes(result);
  } catch (error) {
    return null;
  }
}

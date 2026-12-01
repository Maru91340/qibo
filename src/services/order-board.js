import { callCloudFunction } from './cloud.js';

// 订单看板云控：getOrderBoard 云函数（SQL 表 order_market / order_goods / order_meta）下发。
// 依赖 seed：SQL 是唯一数据源——拉取失败 / 超时 / 未部署 / 返回空列表，
// 一律返回 { ok:false, error }，由页面展示空列表 + 重试按钮，不用静态兜底冒充实时行情。
// 动态更新方式：DBX / 控制台 SQL 编辑器改 order_market 对应行即可生效，无需发版。
// 日期筛选（预留）：传 date 'YYYY-MM-DD' 查询指定日；无记录时云函数自动回退最近一日并标 isToday=false。

function parseRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const name = String(raw.name || '').trim();
      if (!name) return null;
      return {
        name,
        grade: String(raw.grade || '普通'),
        base: Number(raw.base) || 0,
        price: Number(raw.price) || 0,
        rise: Number(raw.rise) || 0,
        event: String(raw.event || ''),
        note: String(raw.note || ''),
        image: String(raw.image || ''),
        rarity: String(raw.rarity || '')
      };
    })
    .filter(Boolean);
}

function parseBoard(data) {
  if (!data || typeof data !== 'object') return null;
  const today = parseRows(data.today);
  const next = parseRows(data.next);
  if (!today.length && !next.length) return null;
  return {
    statDate: String(data.statDate || ''),
    isToday: Boolean(data.isToday),
    // 预告态标记：源站当日行情未更新时，云函数用昨日快照的明日名单整形为今日口径。
    // 前端据此显示「今日预告」而不是拿昨日涨幅冒充今日。
    forecast: Boolean(data.forecast),
    forecastDate: String(data.forecastDate || ''),
    updatedAt: String(data.updatedAt || ''),
    source: String(data.source || ''),
    today,
    next,
    goods: Array.isArray(data.goods) ? data.goods : []
  };
}

/**
 * 拉取订单看板数据。
 * @returns {Promise<{ok:boolean, data?:object, error?:string}>}
 */
export async function fetchOrderBoard(date) {
  try {
    const payload = date ? { date } : {};
    // callCloudFunction 已校验 code 并返回解包后的 result.data，这里不要再判 code
    const result = await callCloudFunction('getOrderBoard', payload, 65000);
    const data = parseBoard(result);
    if (!data) return { ok: false, error: '暂无行情数据' };
    return { ok: true, data };
  } catch (error) {
    // 透传云函数 message（含环境变量缺失/SQL 错误/表空的具体原因），便于定位；超时则给通用提示
    const msg = String((error && error.message) || '');
    const isTimeout = msg.indexOf('超时') >= 0 || msg.indexOf('timeout') >= 0;
    return { ok: false, error: isTimeout ? '数据加载超时，请稍后重试' : (msg || '数据加载失败，请稍后重试') };
  }
}

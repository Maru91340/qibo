'use strict';

// 订单看板数据云控（2026-11-30）。
// 数据源：SQL 数据库 order_market / order_goods / order_meta（运营在 DBX/Navicat 改行即生效）。
// 依赖 seed：SQL 是唯一数据源——未配置 / 报错 / 无数据一律返回失败状态，
// 由客户端展示空列表 + 重试按钮，不用静态兜底冒充实时行情。
//
// 事件入参：{ date: 'YYYY-MM-DD' }（可选，日期筛选预留；缺省取今日）。
// 部署：开发者工具右键本云函数「上传并部署：云端安装依赖」。
// 环境变量：SQL_HOST / SQL_PORT / SQL_USER / SQL_PASSWORD / SQL_DB（可选 SQL_SSL=1），
//   凭证只存控制台，不入仓库不入日志。
// 建表/播种：docs/sql/order-board-sql-schema.sql 与 order-board-seed.sql。

const sqlLayer = require('./sql.js');

function fail(message) {
  return { code: 1, message: String(message || '数据加载失败').slice(0, 120), data: null };
}

exports.main = async (event = {}) => {
  try {
    const result = await sqlLayer.fetchBoard(event.date);
    if (!result) {
      // 分层诊断：环境变量缺失 / SQL 报错 / 表空，给出可操作原因（不回显凭证）
      const diag = sqlLayer.diagnose();
      const lastErr = sqlLayer.getLastError();
      const reason = lastErr
        ? (lastErr.indexOf('未查到') === 0 ? lastErr : 'SQL 查询失败：' + lastErr)
        : (diag.indexOf('缺失') >= 0 ? (diag + '（在函数配置中添加后重新部署）') : '数据表暂无数据，请先执行 seed.sql');
      return fail(reason);
    }
    return result;
  } catch (err) {
    // 只记摘要，不回显凭证/连接串
    const brief = String((err && (err.message || err.errMsg)) || err).slice(0, 120);
    return fail('数据加载失败：' + brief);
  }
};

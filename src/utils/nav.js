// 详情页互跳统一入口。
// 优先 navigateTo（保留返回栈，与列表→详情一致）；微信页面栈上限 10 层，
// 详情页连环互跳超限时 navigateTo 会 fail，此时降级 redirectTo 替换当前页，保证跳转始终成功。
export function goDetail(url) {
  uni.navigateTo({ url, fail: () => uni.redirectTo({ url }) });
}

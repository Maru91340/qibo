// 兑换码图文指引（2026-11-29 微信审核要求：兑换页面需给出游戏官网链接 + 详细路径）。
// 文案为页面常驻文字版；截图按 build-codes-guide.py 压缩后走云存储 images/codes-guide/，
// 主包不放图（主包仅余约 23 KiB）。小程序端 <image> 原生支持 cloud:// fileID；
// H5 端浏览器不认 cloud://，按 gacha 同名口径换桶 HTTPS 下载域名。
import { CLOUD_CODES_GUIDE_BASE } from '../config/cloud.js';

export const OFFICIAL_SITE = 'https://azurpromilia.manjuu.com/home/';

const HTTPS_BASE = (() => {
  // #ifdef H5
  // cloud://<envId>.<bucket>/a/b.webp → https://<bucket>.tcb.qcloud.la/a/b.webp
  const matched = /^cloud:\/\/[^.]+\.([^/]+)(\/.*)?$/.exec(CLOUD_CODES_GUIDE_BASE);
  if (matched) return 'https://' + matched[1] + '.tcb.qcloud.la' + (matched[2] || '/');
  // #endif
  return '';
})();

export const CODES_GUIDE_FILES = [
  '01-setting.webp',
  '02-account-redeem.webp',
  '03-input-confirm.webp',
  '04-mail-entry.webp',
  '05-mail-claim.webp'
];

export function codesGuideAsset(file) {
  if (!CODES_GUIDE_FILES.includes(file)) return '';
  return (HTTPS_BASE || CLOUD_CODES_GUIDE_BASE) + file;
}

// 每一步：序号 + 标题 + 文字说明 + 截图文件名。文字常驻，截图由展开按钮控制。
export const codesGuideSteps = [
  {
    n: 1,
    title: '进入游戏设置',
    text: '打开《蓝色星原：旅谣》并进入游戏，点击界面左上角的【设置】图标（头像右侧一排功能按钮最左边的星球状图标）。',
    image: '01-setting.webp'
  },
  {
    n: 2,
    title: '切换到账户，打开兑换码',
    text: '在底部导航栏切换到【账户】页，在【账户相关】区域点击第一项【兑换码】右侧的【点击兑换】。',
    image: '02-account-redeem.webp'
  },
  {
    n: 3,
    title: '输入兑换码并确认',
    text: '在弹出的【兑换码】窗口中输入或粘贴兑换码（注意大小写与前后空格），点击【确认】。',
    image: '03-input-confirm.webp'
  },
  {
    n: 4,
    title: '奖励发放到邮箱',
    text: '兑换成功后，奖励会通过游戏内邮件发放。邮件入口就在界面左上角【设置】图标右边的信封图标。',
    image: '04-mail-entry.webp'
  },
  {
    n: 5,
    title: '进入邮箱领取奖励',
    text: '点击信封图标进入【邮件】，找到《蓝色星原：旅谣》项目组发送的奖励邮件，即可领取奖励（数量多时可用【全部领取】）。',
    image: '05-mail-claim.webp'
  }
];

import { createSSRApp } from 'vue';
import App from './App.vue';
import { refreshTheme } from './utils/theme.js';

export function createApp() {
  const app = createSSRApp(App);
  // 微信端 setBackgroundColor/setNavigationBarColor 仅当前页生效（utils/theme.js 只在
  // App 启动/回前台时同步），新开页面会回落 pages.json 默认白底，深色模式下滚动回弹
  // 顶部露白。每个页面 onShow 重申一次；refreshTheme 幂等，主题未变时无视觉跳动。
  app.mixin({ onShow() { refreshTheme(); } });
  return { app };
}

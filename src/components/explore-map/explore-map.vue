<template>
  <view class="emap" :class="{ 'theme-dark': dark }">
    <view class="emap__stage">
      <canvas
        id="mapCanvas"
        type="2d"
        class="emap__canvas"
        :style="{ height: canvasHeight + 'rpx' }"
        @touchstart="onTouchStart"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
        @mousedown="onMouseDown"
        @mousemove="onMouseMove"
        @mouseup="onMouseUp"
        @wheel="onWheel"
      />
      <view v-if="!mapReady" class="emap__loading">
        <text>{{ loadingText }}</text>
      </view>
      <view class="emap__badge">
        <text>{{ region ? region.name : '' }} · 方案A底图</text>
      </view>
      <view class="emap__btns">
        <view class="emap__btn" hover-class="emap__btn--hover" @tap="zoomIn">＋</view>
        <view class="emap__btn" hover-class="emap__btn--hover" @tap="zoomOut">－</view>
        <view class="emap__btn emap__btn--wide" hover-class="emap__btn--hover" @tap="resetView">全图</view>
      </view>
      <view class="emap__status">
        <text class="emap__status__coord">{{ statusText }}</text>
        <text class="emap__status__count">{{ countText }}</text>
      </view>
    </view>
  </view>
</template>

<script>
// R3 地图组件（M2）：z2 整图底图 + 真实点位渲染，逻辑与 demo/index.html 对齐
// （docs/地图功能_ap-map站点分析与实施计划_2026-11-24.md §8.6）。
// 渲染策略与站点一致：视口剔除 + 缩放门控（栖息地/解谜/材料低倍隐藏）+ 密集类退化为色点。
import { useTheme } from '@/utils/theme.js';

const GATED_T = { 7: true, 8: true };           // 解谜/材料：低倍率隐藏
const GATED_SUB = '5-3';                        // 奇波栖息地：低倍率隐藏
const GATE_ZOOM = 1.5;
const DOT_ZOOM = 2.2;                           // 材料低于此倍率画色点
const ICON_CAP = 1400;                          // 单帧图标上限，超出画色点
const CAT_COLOR = {
  1: '#38bdf8', 3: '#f59e0b', 4: '#a855f7', 5: '#10b981',
  6: '#ef4444', 7: '#06b6d4', 8: '#84cc16', 9: '#ec4899'
};
const SPR_BASE = '/static/map/sprites/';
const ICON_BASE = '/static/map/icons/';

export default {
  name: 'ExploreMap',
  props: {
    region: { type: Object, default: null },      // MAP_REGIONS 条目
    markers: { type: Array, default: () => [] },  // 已按图层/搜索过滤后的解码点位
    bypassGate: { type: Boolean, default: false },// 搜索命中时绕过缩放门控
    doneMap: { type: Object, default: () => ({}) } // 打卡表 { [点位id]: true }
  },
  emits: ['select', 'stats'],
  data() {
    return {
      dark: false,
      mapReady: false,
      loadingText: '正在加载底图…',
      canvasHeight: 620,
      // 视图状态（底图 2048 空间 → 屏幕像素）
      cx: 1024,
      cy: 1024,
      zoom: 1,
      fitScale: 1,
      // 内部
      ctx: null,
      canvasNode: null,
      canvasW: 0,
      canvasH: 0,
      rect: null,
      img: null,
      imgName: '',
      icons: {},
      sprites: {},
      drawn: [],
      mouseImg: null,
      counts: { shown: 0, filtered: 0, total: 0 },
      drag: null,
      pinch: null,
      touches: {},
      pendingDraw: false
    };
  },
  computed: {
    statusText() {
      const m = this.mouseImg;
      if (!m) return '拖动/缩放查看，点按点位打卡';
      return `世界 X ${m.wx}, Z ${m.wz} · 像素 ${m.ix}, ${m.iy}`;
    },
    countText() {
      const c = this.counts;
      return `视口 ${c.shown} / 激活 ${c.filtered} / 共 ${c.total} · ${this.zoom.toFixed(2)}x`;
    }
  },
  watch: {
    region() {
      this.loadImage();
    },
    markers() {
      this.requestDraw();
    },
    doneMap() {
      this.requestDraw();
    }
  },
  mounted() {
    try {
      const t = useTheme();
      this.dark = Boolean(t && t.isDark && t.isDark.value);
    } catch (err) { this.dark = false; }
    this.$nextTick(() => this.initCanvas());
  },
  beforeDestroy() {
    this.ctx = null;
    this.mapReady = false;
  },
  methods: {
    // ---------- 初始化 ----------
    initCanvas(attempt) {
      const tryNo = attempt || 0;
      const query = uni.createSelectorQuery().in(this);
      query.select('#mapCanvas').node();
      query.select('#mapCanvas').boundingClientRect();
      query.exec((res) => {
        const nodeRes = res && res[0];
        const rect = res && res[1];
        const node = nodeRes && nodeRes.node;
        if (!rect || !rect.width) {
          if (tryNo < 4) setTimeout(() => this.initCanvas(tryNo + 1), 500);
          return;
        }
        // #ifdef H5
        const el = node || document.querySelector('#mapCanvas canvas');
        const realCanvas = el && el.tagName === 'CANVAS' ? el : el && el.querySelector && el.querySelector('canvas');
        // #endif
        try {
          const dpr = (uni.getSystemInfoSync().pixelRatio) || 2;
          const target = node || realCanvas;
          if (!target || !target.getContext) throw new Error('canvas node 不可用');
          const w = Math.floor(rect.width * dpr);
          const h = Math.floor((this.canvasHeight / 2) * dpr * (rect.width ? 1 : 1));
          target.width = w;
          target.height = Math.floor(rect.height * dpr) || h;
          const ctx = target.getContext('2d');
          ctx.scale(dpr, dpr);
          this.ctx = ctx;
          this.canvasNode = target;
          this.canvasW = rect.width;
          this.canvasH = rect.height;
          this.rect = rect;
          this.mapReady = true;
          this.fitView();
          this.loadImage();
        } catch (err2) {
          if (tryNo < 4) setTimeout(() => this.initCanvas(tryNo + 1), 500);
          else this.loadingText = '当前环境暂不支持地图画布，请使用下方清单';
        }
      });
    },
    createImage(src, onload, onerror) {
      let img = null;
      // #ifdef H5
      img = new Image();
      // #endif
      // #ifndef H5
      img = this.canvasNode && this.canvasNode.createImage ? this.canvasNode.createImage() : null;
      if (!img) return null;
      // #endif
      img.onload = onload || (() => this.requestDraw());
      img.onerror = onerror || (() => { img._failed = true; this.requestDraw(); });
      img.src = src;
      return img;
    },
    loadImage() {
      if (!this.region || !this.ctx) return;
      if (this.imgName === this.region.img && this.img) return;
      this.mapReady = !!this.img;
      this.loadingText = `正在加载 ${this.region.name} 底图…`;
      const img = this.createImage('/static/map/' + this.region.img, () => {
        this.img = img;
        this.imgName = this.region.img;
        this.loadingText = '';
        this.mapReady = true;
        this.fitView();
        this.requestDraw();
      }, () => {
        this.loadingText = '底图加载失败（微信正式包需云存储管线就绪）';
      });
      if (!img) this.loadingText = '当前环境暂不支持地图画布';
    },
    // ---------- 视图换算 ----------
    scale() {
      return this.fitScale * this.zoom;
    },
    fitView() {
      if (!this.canvasW) return;
      this.fitScale = Math.min(this.canvasW, this.canvasH) / 2048;
      this.zoom = 1;
      this.cx = 1024;
      this.cy = 1024;
    },
    toScreen(ix, iy) {
      const s = this.scale();
      return { x: (ix - this.cx) * s + this.canvasW / 2, y: (iy - this.cy) * s + this.canvasH / 2 };
    },
    toImg(sx, sy) {
      const s = this.scale();
      return { x: (sx - this.canvasW / 2) / s + this.cx, y: (sy - this.canvasH / 2) / s + this.cy };
    },
    // 世界坐标（站点公式，与 utils/map-coords.js 一致；此处用于状态栏实时读数）
    pxToWorld(ix, iy) {
      const R = this.region;
      if (!R) return { wx: 0, wz: 0 };
      const k = R.origW / R.imgSize;
      const px = ix * k;
      const py = iy * k;
      const u = px - R.origW / 2;
      const v = R.origW / 2 - py;
      const rad = R.rotation * (Math.PI / 180);
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const b = (u / R.scale) * cos - (v / R.scale) * sin;
      const c = (u / R.scale) * sin + (v / R.scale) * cos;
      return { wx: (b + R.originX).toFixed(1), wz: (c + R.originZ).toFixed(1) };
    },
    clampCenter() {
      this.cx = Math.max(-200, Math.min(2248, this.cx));
      this.cy = Math.max(-200, Math.min(2248, this.cy));
    },
    // ---------- 资源缓存 ----------
    iconEl(name) {
      if (!name) return null;
      const key = 'i:' + name;
      if (this.icons[key] !== undefined) return this.icons[key];
      const img = this.createImage(ICON_BASE + name + '.webp');
      this.icons[key] = img; // 加载完成/失败后 requestDraw 重绘
      return img;
    },
    spriteEl(t, sub) {
      const key = 's:' + t + '-' + sub;
      if (this.sprites[key] !== undefined) return this.sprites[key];
      const img = this.createImage(SPR_BASE + 's-' + t + '-' + sub + '.png');
      this.sprites[key] = img;
      return img;
    },
    // ---------- 渲染 ----------
    requestDraw() {
      if (this.pendingDraw) return;
      this.pendingDraw = true;
      setTimeout(() => { this.pendingDraw = false; this.draw(); }, 16);
    },
    draw() {
      const ctx = this.ctx;
      if (!ctx || !this.canvasW) return;
      const W = this.canvasW;
      const H = this.canvasH;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = this.dark ? '#0a1626' : '#0d1828';
      ctx.fillRect(0, 0, W, H);
      if (!this.img || !this.mapReady) return;
      const s = this.scale();
      const vx = this.cx - W / 2 / s;
      const vy = this.cy - H / 2 / s;
      ctx.drawImage(this.img, -vx * s, -vy * s, 2048 * s, 2048 * s);

      const list = this.markers || [];
      this.counts.filtered = list.length;
      this.counts.total = list.length;
      const drawn = [];
      let icons = 0;
      let dots = 0;
      const zoom = this.zoom;
      const PAD = 30;
      const doneMap = this.doneMap || {};
      ctx.font = '600 11px sans-serif';
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        // 缩放门控（搜索命中由页面置 bypassGate 绕过）
        const gated = GATED_T[m.t] || (m.t === 5 && m.sub === 3);
        if (gated && zoom < GATE_ZOOM && !this.bypassGate) continue;
        const sp = this.toScreen(m.x, m.y);
        if (sp.x < -PAD || sp.y < -PAD || sp.x > W + PAD || sp.y > H + PAD) continue;
        drawn.push({ m, sp });
        const color = CAT_COLOR[m.t] || '#888';
        const isBoss = m.t === 6;
        const asDot = (GATED_T[m.t] && zoom < DOT_ZOOM) || icons > ICON_CAP;
        if (asDot) {
          ctx.globalAlpha = 0.75;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          dots += 1;
          continue;
        }
        let drew = false;
        if (isBoss && m.iconBg) {
          const bg = this.iconEl(m.iconBg);
          if (bg && bg.complete && !bg._failed && bg.naturalWidth) {
            ctx.drawImage(bg, sp.x - 20, sp.y - 20, 40, 40);
          }
        }
        const icon = isBoss ? this.iconEl(m.icon) : null;
        if (icon && icon.complete && !icon._failed && icon.naturalWidth) {
          ctx.drawImage(icon, sp.x - 15, sp.y - 17, 30, 30);
          drew = true;
        }
        if (!drew) {
          const fr = this.spriteEl(m.t, m.sub);
          if (fr && fr.complete && !fr._failed && fr.naturalWidth) {
            const sc = Math.min(30 / fr.naturalWidth, 32 / fr.naturalHeight, 1.6);
            const w2 = fr.naturalWidth * sc;
            const h2 = fr.naturalHeight * sc;
            ctx.drawImage(fr, sp.x - w2 / 2, sp.y - h2 / 2 - 1, w2, h2);
          } else {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // 已打卡角标
        if (doneMap[m.id]) {
          ctx.fillStyle = '#28b37a';
          ctx.beginPath();
          ctx.arc(sp.x + 9, sp.y + 9, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#04121a';
          ctx.font = 'bold 8px sans-serif';
          ctx.fillText('✓', sp.x + 6.4, sp.y + 12);
          ctx.font = '600 11px sans-serif';
        }
        icons += 1;
      }
      this.drawn = drawn;
      this.counts.shown = drawn.length;
      this.$emit('stats', { ...this.counts });
    },
    // ---------- 交互 ----------
    eventPoint(e) {
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || (e.clientX != null ? e : {});
      const x = t.x != null ? t.x : (t.clientX || 0) - (this.rect ? this.rect.left || 0 : 0);
      const y = t.y != null ? t.y : (t.clientY || 0) - (this.rect ? this.rect.top || 0 : 0);
      return { x, y };
    },
    updateHover(p) {
      const img = this.toImg(p.x, p.y);
      const ix = Math.max(0, Math.min(2048, img.x));
      const iy = Math.max(0, Math.min(2048, img.y));
      const world = this.pxToWorld(ix, iy);
      this.mouseImg = { ix: ix.toFixed(0), iy: iy.toFixed(0), wx: world.wx, wz: world.wz };
    },
    onTouchStart(e) {
      if (!this.mapReady) return;
      const ts = e.touches || [];
      for (let i = 0; i < ts.length; i++) this.touches[ts[i].identifier != null ? ts[i].identifier : i] = { x: ts[i].clientX != null ? ts[i].clientX - (this.rect ? this.rect.left : 0) : ts[i].x, y: ts[i].clientY != null ? ts[i].clientY - (this.rect ? this.rect.top : 0) : ts[i].y };
      const keys = Object.keys(this.touches);
      if (keys.length === 1) {
        const p = this.touches[keys[0]];
        this.drag = { px: p.x, py: p.y, cx: this.cx, cy: this.cy, moved: false };
      } else if (keys.length >= 2) {
        const pts = keys.map((k) => this.touches[k]);
        this.pinch = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), zoom: this.zoom };
        this.drag = null;
      }
    },
    onTouchMove(e) {
      if (!this.mapReady) return;
      const ts = e.touches || [];
      for (let i = 0; i < ts.length; i++) {
        const id = ts[i].identifier != null ? ts[i].identifier : i;
        if (this.touches[id]) this.touches[id] = { x: ts[i].clientX != null ? ts[i].clientX - (this.rect ? this.rect.left : 0) : ts[i].x, y: ts[i].clientY != null ? ts[i].clientY - (this.rect ? this.rect.top : 0) : ts[i].y };
      }
      const keys = Object.keys(this.touches);
      if (keys.length >= 2 && this.pinch) {
        const pts = keys.map((k) => this.touches[k]);
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        this.applyZoom(this.pinch.zoom * d / this.pinch.d, mid);
        return;
      }
      if (this.drag) {
        const p = this.eventPoint(e);
        const dx = p.x - this.drag.px;
        const dy = p.y - this.drag.py;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) this.drag.moved = true;
        const s = this.scale();
        this.cx = this.drag.cx - dx / s;
        this.cy = this.drag.cy - dy / s;
        this.clampCenter();
      }
      this.updateHover(this.eventPoint(e));
      this.requestDraw();
    },
    onTouchEnd(e) {
      const ended = e.changedTouches || [];
      if (ended.length && this.drag && !this.drag.moved) {
        const t = ended[0];
        const p = { x: (t.clientX != null ? t.clientX - (this.rect ? this.rect.left : 0) : t.x), y: (t.clientY != null ? t.clientY - (this.rect ? this.rect.top : 0) : t.y) };
        this.hitTest(p);
      }
      const ids = ended.map((t) => (t.identifier != null ? t.identifier : 0));
      ids.forEach((id) => delete this.touches[id]);
      if (Object.keys(this.touches).length < 2) this.pinch = null;
      if (!Object.keys(this.touches).length) this.drag = null;
    },
    // H5 桌面鼠标兜底（拖拽/滚轮/点按），微信端不会触发
    onMouseDown(e) {
      if (!this.mapReady) return;
      const p = this.eventPoint(e);
      this.drag = { px: p.x, py: p.y, cx: this.cx, cy: this.cy, moved: false, mouse: true };
    },
    onMouseMove(e) {
      if (!this.mapReady) return;
      const p = this.eventPoint(e);
      this.updateHover(p);
      if (this.drag && this.drag.mouse) {
        const dx = p.x - this.drag.px;
        const dy = p.y - this.drag.py;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) this.drag.moved = true;
        const s = this.scale();
        this.cx = this.drag.cx - dx / s;
        this.cy = this.drag.cy - dy / s;
        this.clampCenter();
        this.requestDraw();
      }
    },
    onMouseUp(e) {
      if (this.drag && this.drag.mouse) {
        if (!this.drag.moved) this.hitTest(this.eventPoint(e));
        this.drag = null;
      }
    },
    onWheel(e) {
      if (!this.mapReady) return;
      const p = this.eventPoint(e);
      const delta = (e.detail && e.detail.deltaY) != null ? e.detail.deltaY : e.deltaY;
      this.applyZoom(this.zoom * (delta > 0 ? 1 / 1.15 : 1.15), p);
    },
    applyZoom(nextZoom, anchorScreen) {
      const z = Math.max(1, Math.min(8, nextZoom));
      if (z === this.zoom) return;
      const before = this.toImg(anchorScreen.x, anchorScreen.y);
      this.zoom = z;
      const after = this.toImg(anchorScreen.x, anchorScreen.y);
      this.cx += before.x - after.x;
      this.cy += before.y - after.y;
      this.clampCenter();
      this.requestDraw();
    },
    zoomIn() {
      this.applyZoom(this.zoom * 1.4, { x: this.canvasW / 2, y: this.canvasH / 2 });
    },
    zoomOut() {
      this.applyZoom(this.zoom / 1.4, { x: this.canvasW / 2, y: this.canvasH / 2 });
    },
    resetView() {
      this.fitView();
      this.requestDraw();
    },
    hitTest(p) {
      let best = null;
      let bestD = 18;
      for (let i = 0; i < this.drawn.length; i++) {
        const d = Math.hypot(this.drawn[i].sp.x - p.x, this.drawn[i].sp.y - p.y);
        if (d < bestD) { bestD = d; best = this.drawn[i].m; }
      }
      if (best) this.$emit('select', best);
    },
    // 供页面调用：定位到点位（搜索结果/清单点击）
    locate(marker) {
      this.cx = marker.x;
      this.cy = marker.y;
      if (this.zoom < 3) this.zoom = 3;
      this.clampCenter();
      this.requestDraw();
    }
  }
};
</script>

<style>
.emap__stage {
  position: relative;
  border-radius: 20rpx;
  overflow: hidden;
  border: 1rpx solid var(--line);
}

.emap__canvas {
  width: 100%;
  display: block;
  background: #0d1828;
}

.emap__loading {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(9, 17, 32, 0.6);
  color: #9db0cf;
  font-size: 24rpx;
}

.emap__badge {
  position: absolute;
  left: 12rpx;
  top: 12rpx;
  display: inline-flex;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  background: rgba(0, 0, 0, 0.45);
  color: #ffffff;
  font-size: 20rpx;
}

.emap__btns {
  position: absolute;
  right: 12rpx;
  bottom: 76rpx;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

.emap__btn {
  width: 64rpx;
  height: 64rpx;
  border-radius: 16rpx;
  background: rgba(255, 255, 255, 0.92);
  color: #14405c;
  font-size: 30rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.18);
}

.emap__btn--wide {
  width: auto;
  padding: 0 18rpx;
  font-size: 24rpx;
}

.emap__btn--hover {
  transform: scale(0.94);
}

.emap__status {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  justify-content: space-between;
  gap: 12rpx;
  padding: 8rpx 14rpx;
  background: rgba(8, 14, 28, 0.85);
  font-size: 20rpx;
  color: #9db0cf;
}

.theme-dark .emap__status {
  background: rgba(8, 14, 28, 0.92);
}
</style>

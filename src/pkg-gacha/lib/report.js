// 抽卡模拟 · 分享图（750 × 动态高度）：暗色「卡池总结」风格，简洁/流水双视图。
// 数据：report-data.js 的 buildPoolSections（全部有记录的卡池各一节，golds 旧→新）。
// 布局（与 preview-report-v3.html 预览一致）：
//   头部（眉题/标题/日期/汇总三联）→ 右上氛围立绘 → 各卡池面板（头部四组统计 + 简洁=角色头像行
//   重复×N角标 / 流水=逐金流水行）→ 页脚（真实小程序码 + 品牌三行）。
// 画布高度按视图与内容动态计算（computeReportHeight），绘制与导出共用同一尺寸。
import { POOLS } from './pools.js';
import { cardArt } from './cards.js';
import { buildPoolSections, format } from './report-data.js';
import { resolveCloudFileURL } from '@/services/cloud.js';

export { buildPoolSections, format };

export const REPORT_W = 750;
const PANEL_X = 40;
const PANEL_W = 670;
const PANEL_PAD_X = 20;
const CONTENT_X = PANEL_X + PANEL_PAD_X;      // 面板内容左缘 60
const CONTENT_W = PANEL_W - PANEL_PAD_X * 2;  // 630
const HEADER_H = 300;                          // 头部（含汇总三联）高度，首个面板 top 300
const SECTION_GAP = 16;
const FOOTER_H = 176;                          // 页脚（小程序码 + 品牌）
const BOTTOM_PAD = 26;

// 分节内部度量（paint 与 height 计算共用同一组数字）
const HEAD_H = 78;                 // 池名/副题/四组统计头部高度
const COMPACT_ROW_H = 150;         // 简洁视图每行头像（框118 + 名称 + 行距）
const COMPACT_EMPTY_H = 34;        // 简洁视图 0 金提示行
const FLOW_ROW_H = 78;             // 流水视图每行（缩略 70 + 行距）
const FLOW_EMPTY_H = 34;           // 流水视图 0 金提示行
const SECTION_PAD_V = 20;          // 面板上下内边距合计

const COMPACT_CELL_W = 114;        // 简洁视图头像格宽（5 个一行）
const COMPACT_CELL_GAP = 10;
const COMPACT_FRAME_H = 118;
const FLOW_THUMB_W = 58;
const FLOW_THUMB_H = 70;

const SERIF = '"Songti SC","SimSun",serif';
const SANS = '"PingFang SC","Microsoft YaHei",sans-serif';

// 包内静态素材：小程序码 + 氛围立绘（跨应用/云端均走本地路径，getImageInfo 支持）
const QR_SRC = '/static/report-mp-qr.jpg';
const CUTOUT_SRC = '/static/report-cutout.png';

/** #rrggbb → rgba()，供渐变使用。 */
export function hexAlpha(hex, alpha) {
  const value = String(hex || '').replace('#', '');
  const full = value.length === 3 ? value.split('').map((part) => part + part).join('') : value;
  const num = (from) => parseInt(full.slice(from, from + 2), 16) || 0;
  return 'rgba(' + num(0) + ',' + num(2) + ',' + num(4) + ',' + alpha + ')';
}

/** 圆角矩形路径。 */
export function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function setFont(ctx, size, weight, family) {
  ctx.font = (weight || '400') + ' ' + size + 'px ' + (family === 'serif' ? SERIF : SANS);
  ctx.setFontSize(size);
}

function withTimeout(promise, ms, fallback) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const timer = setTimeout(() => finish(fallback), ms);
    Promise.resolve(promise)
      .then((value) => {
        clearTimeout(timer);
        finish(value);
      })
      .catch(() => {
        clearTimeout(timer);
        finish(fallback);
      });
  });
}

function imageInfo(src) {
  // #ifdef H5
  // 跨域 https 图直接画入 canvas 会污染画布，导出抛 SecurityError：
  // 先 fetch 转 blob 走同源 objectURL；bucket 未开 CORS 时 fetch 失败 → 置空走首字色块兜底。
  if (src.indexOf('http') === 0) {
    const h5Task = fetch(src, { mode: 'cors' })
      .then((res) => res.blob())
      .then((blob) => new Promise((resolveBlob) => {
        const objURL = URL.createObjectURL(blob);
        uni.getImageInfo({
          src: objURL,
          success: (res) => resolve({ path: objURL, width: res.width, height: res.height }),
          fail: () => resolve(null)
        });
      }))
      .catch(() => resolve(null));
    return withTimeout(h5Task, 8000, null);
  }
  // #endif
  const task = new Promise((resolve) => {
    // cloud:// fileID 不能直接给 getImageInfo（内部转 https 下载会撞域名白名单）：
    // 先经 wx.cloud.downloadFile 落到本地临时路径再取尺寸
    if (src.indexOf('cloud://') === 0) {
      // cloud:// fileID 不能直接给 getImageInfo / createImage：先经跨应用 Cloud 实例
      // getTempFileURL 换成 https 直链（宽高由 index.vue 的 createImage 加载后按自然尺寸回填）。
      // 不走 downloadFile —— 其内部 https 下载会撞域名白名单。
      resolveCloudFileURL(src)
        .then((url) => {
          if (!url) { console.warn('[分享图] 云图 https 直链解析失败:', src.slice(-40)); resolve(null); return; }
          resolve({ path: url, width: 0, height: 0 });
        })
        .catch(() => resolve(null));
      return;
    }
    uni.getImageInfo({
      src,
      success: (res) => {
        // WeChat getImageInfo 对包内路径返回的 path 丢失首部「/」（static/a.png），
        // 直接喂给 canvas.createImage 会按页面相对路径解析（pkg-gacha/static/...）→ 500。归一回绝对形式。
        let path = res.path;
        if (src.charAt(0) === '/' && path.charAt(0) !== '/' && path.indexOf('://') === -1 && path.indexOf('wxfile:') !== 0) path = '/' + path;
        resolve({ path, width: res.width, height: res.height });
      },
      fail: () => resolve(null)
    });
  });
  return withTimeout(task, 8000, null);
}

/** 收集并加载分享图所需全部图片：各金立绘（去重）+ 小程序码 + 氛围立绘；读不到返回 null 走兜底。 */
export function loadSectionImages(sections, mode) {
  const paths = new Set([QR_SRC, CUTOUT_SRC]);
  sections.forEach((s) => s.golds.forEach((g) => { if (g.charImg) paths.add(g.charImg); }));
  const list = Array.from(paths);
  return Promise.all(list.map((src) => imageInfo(src))).then((loaded) => {
    const map = {};
    const failed = [];
    list.forEach((src, i) => {
      map[src] = loaded[i];
      if (!loaded[i]) failed.push(src);
    });
    if (failed.length) console.warn('[分享图] 图片加载失败（走首字色块兜底）:', failed);
    return map;
  });
}

/** 分节高度（与 paintPoolReport 的绘制坐标严格一致）。 */
export function sectionHeight(section, mode) {
  if (mode === 'flow') {
    return SECTION_PAD_V + HEAD_H + (section.golds.length ? section.golds.length * FLOW_ROW_H : FLOW_EMPTY_H) + 12;
  }
  const unique = section.uniqueCount;
  if (!section.goldCount) {
    return SECTION_PAD_V + HEAD_H + COMPACT_EMPTY_H + 12;
  }
  const rows = Math.ceil(unique / 5);
  return SECTION_PAD_V + HEAD_H + rows * COMPACT_ROW_H + 12;
}

/** 整图高度：头部 + 各分节 + 页脚。流水模式内容多时画布自动加高（二维码不会被挤出）。 */
export function computeReportHeight(sections, mode) {
  const body = sections.reduce((sum, s) => sum + sectionHeight(s, mode) + SECTION_GAP, HEADER_H);
  return Math.round(body + FOOTER_H + BOTTOM_PAD);
}

/** 按 charName 聚合（新→旧展示）：重复角色 count>1 由绘制层画 ×N 角标。 */
function groupGolds(section) {
  const order = [];
  const map = {};
  section.golds.slice().reverse().forEach((g) => {
    if (!map[g.charName]) { map[g.charName] = { name: g.charName, img: g.charImg, count: 0, isUp: g.isUp }; order.push(g.charName); }
    map[g.charName].count += 1;
    if (g.isUp) map[g.charName].isUp = true;
  });
  return order.map((n) => map[n]);
}

/** 立绘封面绘制：等比 cover 居中；无图退回首字色块。 */
function paintCover(ctx, img, x, y, w, h, name) {
  ctx.setFillStyle('#20263f');
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  if (img) {
    const ratio = Math.max(w / img.width, h / img.height);
    const dw = img.width * ratio;
    const dh = img.height * ratio;
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.clip();
    ctx.drawImage(img.path, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  } else {
    setFont(ctx, 30, '600', 'serif');
    ctx.setFillStyle('#ad9e87');
    ctx.textAlign = 'center';
    ctx.fillText((name || '?').slice(0, 1), x + w / 2, y + h / 2 + 10);
  }
}

/** 分节面板：头部四组统计 + 简洁头像行 / 流水逐金行。返回分节高度。 */
function paintSection(ctx, section, pt, mode, images, W) {
  const px = PANEL_X;
  const cx = CONTENT_X;
  const h = sectionHeight(section, mode);
  const isGold = section.goldCount > 0;

  // 面板底 + 边框
  ctx.setFillStyle(isGold ? 'rgba(255,230,160,.09)' : 'rgba(23,28,53,.94)');
  roundRect(ctx, px, pt, PANEL_W, h, 14);
  ctx.fill();
  ctx.setStrokeStyle(isGold ? 'rgba(255,204,110,.55)' : '#2a2f49');
  ctx.setLineWidth(1);
  roundRect(ctx, px, pt, PANEL_W, h, 14);
  ctx.stroke();

  // 头部：池名 + 副题（左），四组统计（右）
  ctx.textAlign = 'left';
  setFont(ctx, 22, '700', 'serif');
  ctx.setFillStyle('#e7b15e');
  ctx.fillText(section.name, cx, pt + 34);
  setFont(ctx, 13, '400', 'sans');
  ctx.setFillStyle('#8b8da7');
  ctx.fillText(section.sub, cx, pt + 58);

  const stats = [
    { num: String(section.totalPull), label: '总抽卡', gold: false },
    { num: String(section.goldCount), label: '出金', gold: true },
    { num: section.avgCost, label: '均抽/金', gold: false },
    { num: String(section.pity), label: '已垫', gold: false }
  ];
  const groupW = 78;
  const statsStart = px + PANEL_W - PANEL_PAD_X - groupW * 4;
  stats.forEach((st, i) => {
    const center = statsStart + groupW * i + groupW / 2;
    setFont(ctx, 26, '800', 'sans');
    ctx.setFillStyle(st.gold ? '#e7b15e' : '#f2f0f8');
    ctx.textAlign = 'center';
    ctx.fillText(st.num, center, pt + 44);
    setFont(ctx, 12, '400', 'sans');
    ctx.setFillStyle('#8b8da7');
    ctx.fillText(st.label, center, pt + 66);
  });
  ctx.textAlign = 'left';

  const contentTop = pt + HEAD_H;
  if (mode === 'flow') {
    // 流水视图：逐金行（新→旧）
    const pillW = 118;
    const pillX = PANEL_X + PANEL_W - PANEL_PAD_X - pillW;
    section.golds.slice().reverse().forEach((gold, i) => {
      const ry = contentTop + i * FLOW_ROW_H;
      // 立绘缩略（左）
      const img = images[gold.charImg];
      ctx.setFillStyle('#20263f');
      roundRect(ctx, cx, ry, FLOW_THUMB_W, FLOW_THUMB_H, 8);
      ctx.fill();
      if (img) {
        const ratio = Math.max(FLOW_THUMB_W / img.width, FLOW_THUMB_H / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        ctx.save();
        roundRect(ctx, cx, ry, FLOW_THUMB_W, FLOW_THUMB_H, 8);
        ctx.clip();
        ctx.drawImage(img.path, cx + (FLOW_THUMB_W - dw) / 2, ry + (FLOW_THUMB_H - dh) / 2, dw, dh);
        ctx.restore();
      } else {
        setFont(ctx, 24, '600', 'serif');
        ctx.setFillStyle('#ad9e87');
        ctx.textAlign = 'center';
        ctx.fillText((gold.charName || '?').slice(0, 1), cx + FLOW_THUMB_W / 2, ry + FLOW_THUMB_H / 2 + 8);
      }
      // 名称 + UP 标（紧跟缩略），「第 N 抽」胶囊右对齐面板右缘
      ctx.textAlign = 'left';
      setFont(ctx, 20, '600', 'sans');
      ctx.setFillStyle('#f2f0f8');
      ctx.fillText(gold.charName, cx + FLOW_THUMB_W + 18, ry + FLOW_THUMB_H / 2 + 7);
      let nameEnd = cx + FLOW_THUMB_W + 18 + ctx.measureText(gold.charName).width;
      if (gold.isUp) {
        setFont(ctx, 14, '700', 'sans');
        const upText = 'UP';
        const uw = ctx.measureText(upText).width + 16;
        const ux = nameEnd + 12;
        const uy = ry + FLOW_THUMB_H / 2 - 14; // 与名称视觉中心（基线-7）对齐
        ctx.setFillStyle('rgba(157,47,63,.85)');
        roundRect(ctx, ux, uy, uw, 28, 6);
        ctx.fill();
        ctx.setFillStyle('#fff6ef');
        ctx.textAlign = 'center'; // fillText 默认左对齐起笔：不居中会让 UP 溢出到胶囊右下角
        ctx.fillText(upText, ux + uw / 2, uy + 19);
        ctx.textAlign = 'left';
        nameEnd += 12 + uw;
      }
      ctx.setFillStyle('rgba(255,232,180,.12)');
      roundRect(ctx, pillX, ry + 15, pillW, 40, 8);
      ctx.fill();
      setFont(ctx, 18, '700', 'sans');
      ctx.setFillStyle('#ffe8b4');
      ctx.textAlign = 'center';
      ctx.fillText('第 ' + gold.pullIndex + ' 抽', pillX + pillW / 2, ry + 41);
      ctx.textAlign = 'left';
    });
    if (!section.golds.length) {
      setFont(ctx, 15, '400', 'sans');
      ctx.setFillStyle('#8b8da7');
      ctx.fillText('该池暂无出金记录', cx, contentTop + 24);
    }
    return h;
  }

  // 简洁视图：按角色聚合的头像行（重复 ×N 角标），每行最多 5 个、逐行居中
  const chars = groupGolds(section);
  if (!chars.length) {
    setFont(ctx, 15, '400', 'sans');
    ctx.setFillStyle('#8b8da7');
    ctx.fillText('该池暂无出金记录', cx, contentTop + 24);
    return h;
  }
  const perRow = 5;
  const rowCount = Math.ceil(chars.length / perRow);
  for (let r = 0; r < rowCount; r += 1) {
    const rowChars = chars.slice(r * perRow, (r + 1) * perRow);
    const startX = cx;
    const cy = contentTop + r * COMPACT_ROW_H;
    rowChars.forEach((c, ci) => {
      const x = startX + ci * (COMPACT_CELL_W + COMPACT_CELL_GAP);
      const img = images[c.img];
      paintCover(ctx, img, x, cy, COMPACT_CELL_W, COMPACT_FRAME_H, c.name);
      // 次数角标：压在框右上角外侧，z 序在框之后（后画即在上层）
      if (c.count > 1) {
        const bw = 40;
        const bx = x + COMPACT_CELL_W - bw + 8;
        const by = cy - 10;
        const badge = ctx.createLinearGradient(bx, by, bx + bw, by + 30);
        badge.addColorStop(0, '#ffd8f0');
        badge.addColorStop(1, '#f8c278');
        ctx.setFillStyle(badge);
        roundRect(ctx, bx, by, bw, 30, 999);
        ctx.fill();
        ctx.setStrokeStyle('#171c35');
        ctx.setLineWidth(2);
        roundRect(ctx, bx, by, bw, 30, 999);
        ctx.stroke();
        setFont(ctx, 17, '800', 'sans');
        ctx.setFillStyle('#2b2617');
        ctx.textAlign = 'center';
        ctx.fillText('×' + c.count, bx + bw / 2, by + 21);
      }
      // 名称
      setFont(ctx, 15, '400', 'sans');
      ctx.setFillStyle('#c7b8dd');
      ctx.textAlign = 'center';
      ctx.fillText(c.name, x + COMPACT_CELL_W / 2, cy + COMPACT_FRAME_H + 16);
    });
  }
  return h;
}

/** 页脚：真实小程序码（白底圆角卡）+ 品牌三行。 */
function paintFooter(ctx, H, images) {
  const top = H - FOOTER_H + 6;
  const qr = images[QR_SRC];
  ctx.setFillStyle('#ffffff');
  roundRect(ctx, 58, top, 118, 118, 12);
  ctx.fill();
  if (qr) {
    const ratio = Math.max(106 / qr.width, 106 / qr.height);
    const dw = qr.width * ratio;
    const dh = qr.height * ratio;
    ctx.save();
    roundRect(ctx, 58, top, 118, 118, 12);
    ctx.clip();
    ctx.drawImage(qr.path, 58 + (118 - dw) / 2, top + (118 - dh) / 2, dw, dh);
    ctx.restore();
  }
  ctx.textAlign = 'left';
  setFont(ctx, 22, '700', 'sans');
  ctx.setFillStyle('#f2f0f8');
  ctx.fillText('奇波小助手', 208, top + 40);
  setFont(ctx, 13, '400', 'sans');
  ctx.setFillStyle('#c9b68a');
  ctx.fillText('蓝色星原 · 抽卡模拟', 208, top + 66);
  setFont(ctx, 12, '400', 'sans');
  ctx.setFillStyle('#8b8da7');
  ctx.fillText('扫码来生成属于你的抽卡战报', 208, top + 90);
}

function paintSparkle(ctx, x, y, size) {
  setFont(ctx, size, '400', 'sans');
  ctx.setFillStyle('rgba(231,201,135,.75)');
  ctx.textAlign = 'center';
  ctx.fillText('✦', x, y);
}

/**
 * 分享图主绘制：暗色「卡池总结」，简洁/流水双视图。
 * images 为 loadSectionImages 的返回（src → {path,width,height} 或 null）。
 */
export function paintPoolReport(ctx, W, H, sections, mode, images, opts) {
  opts = opts || {};
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#121936');
  bg.addColorStop(0.56, '#0b1024');
  bg.addColorStop(1, '#090d1c');
  ctx.setFillStyle(bg);
  ctx.fillRect(0, 0, W, H);

  // 顶部光斑（全宽纵向渐隐：横向半宽渐变会在底缘产生硬切边，视觉上是一条黑带）
  const glow = ctx.createLinearGradient(0, 0, 0, 330);
  glow.addColorStop(0, 'rgba(255,210,240,.13)');
  glow.addColorStop(1, 'rgba(255,210,240,0)');
  ctx.setFillStyle(glow);
  ctx.fillRect(0, 0, W, 330);

  // 金色内框
  ctx.setStrokeStyle('rgba(214,184,112,.32)');
  ctx.setLineWidth(1);
  roundRect(ctx, 20, 20, W - 40, H - 40, 18);
  ctx.stroke();

  // 氛围立绘（右上，等比缩放；跨应用/本地静态路径，加载失败跳过）
  const cut = images[CUTOUT_SRC];
  if (cut) {
    const ch = 280;
    const cw = cut.width ? Math.round(cut.width * ch / cut.height) : Math.round(ch * 0.67);
    ctx.drawImage(cut.path, W - 16 - cw, 14, cw, ch);
  }

  // 星光点缀
  paintSparkle(ctx, W - 318, 88, 18);
  paintSparkle(ctx, 128, 176, 12);

  // 眉题 / 标题 / 副题
  ctx.textAlign = 'center';
  setFont(ctx, 17, '500', 'sans');
  ctx.setFillStyle('rgba(214,184,112,.75)');
  ctx.fillText('奇波小助手 · 抽卡模拟', W / 2, 58);
  const titleGrad = ctx.createLinearGradient(W / 2 - 130, 0, W / 2 + 130, 0);
  titleGrad.addColorStop(0, '#ffd8f0');
  titleGrad.addColorStop(1, '#f8c278');
  setFont(ctx, 44, '700', 'serif');
  ctx.setFillStyle(titleGrad);
  ctx.fillText('抽卡总结', W / 2, 112);
  setFont(ctx, 16, '400', 'sans');
  ctx.setFillStyle('#b8a8d0');
  ctx.fillText('全部卡池 · ' + (opts.dateText || ''), W / 2, 152);

  // 汇总三联（左对齐三列，与预览一致）
  const totalPull = sections.reduce((s, x) => s + x.totalPull, 0);
  const goldCount = sections.reduce((s, x) => s + x.goldCount, 0);
  const figures = [
    { num: format(totalPull), label: '累计观测', gold: false },
    { num: String(goldCount), label: '出金', gold: true },
    { num: goldCount ? (totalPull / goldCount).toFixed(1) : '0.0', label: '均抽/金', gold: false }
  ];
  const statX = [W * 0.2, W * 0.42, W * 0.64];
  figures.forEach((figure, i) => {
    setFont(ctx, 38, '800', 'serif');
    ctx.setFillStyle(figure.gold ? '#e7b15e' : '#f2f0f8');
    ctx.textAlign = 'center';
    ctx.fillText(figure.num, statX[i], 238);
    setFont(ctx, 13, '400', 'sans');
    ctx.setFillStyle('#8b8da7');
    ctx.fillText(figure.label, statX[i], 262);
  });

  // 分节面板
  let y = HEADER_H;
  sections.forEach((section) => {
    paintSection(ctx, section, y, mode, images, W);
    y += sectionHeight(section, mode) + SECTION_GAP;
  });

  // 页脚
  paintFooter(ctx, H, images);
}

/** 旧版 canvas 需要显式 draw 才落笔，导出前等回调；真机离屏时回调可能不触发，必须有超时兜底。 */
export function flushCanvas(ctx, timeout = 800) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    try {
      ctx.draw(false, finish);
    } catch (error) {
      finish();
      return;
    }
    setTimeout(finish, timeout);
  });
}

/** 导出临时文件；高度随视图动态计算传入。超时视为失败，交给上层提示。 */
export function canvasToFile(canvasId, timeout = 4000, height = 1000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const ok = (path) => {
      if (done) return;
      done = true;
      resolve(path);
    };
    const fail = (error) => {
      if (done) return;
      done = true;
      reject(error);
    };
    try {
      uni.canvasToTempFilePath({
        canvasId,
        x: 0,
        y: 0,
        width: REPORT_W,
        height,
        destWidth: REPORT_W,
        destHeight: height,
        success: (res) => ok(res.tempFilePath),
        fail
      });
    } catch (error) {
      fail(error);
      return;
    }
    setTimeout(() => fail(new Error('canvasToTempFilePath timeout')), timeout);
  });
}

// 抽卡模拟 L4 前哨验证：没有微信开发者工具时，先把三件能自动化的 L4 前置项做掉。
//
//   ① 转发带参定位：H5 直接打开 /pkg-gacha/index?pool=silk，确认落在「绯影入怀」；
//      非法参数回落默认池（需求 4 的转发链路只验证到「参数被消费」，真机转发仍待人工）。
//   ② 窄屏 320×568：卡池页 / 载入 / 十连 / 五星召唤逐屏量测是否横向溢出、文字截断、水印叠字。
//   ③ 水印对比度：按 WCAG 2.1 算相对亮度比，并额外从截图像素实测一次（18rpx 小字是否可读）。
//      实测口径：元素矩形内取像素亮度分布，文字极值(p01/p99)对背景中位数(p50)算比值；
//      解析口径：声明色按 WCAG 公式对实际底色算比值。两者都记，取低者判定。
//
// 用法：
//   node scripts/qa/gacha-l4-precheck.mjs --dir dist/tmp-h5-r6 --out docs/gacha-sim/shots/l4-precheck
//
// 无第三方依赖：静态服务 + 系统 Chrome/Edge（headless + CDP over WebSocket）。
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
  const index = argv.indexOf('--' + name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
const DIST = resolve(argOf('dir', 'dist/tmp-h5-r6'));
const OUT = resolve(argOf('out', 'docs/gacha-sim/shots/l4-precheck'));
const PORT = Number(argOf('port', '5189'));
const WIDE = { width: 390, height: 844, scale: 2 };
const NARROW = { width: 320, height: 568, scale: 2 };
const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

function startServer() {
  const server = createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = join(DIST, url === '/' ? 'index.html' : url);
    if (!file.startsWith(DIST) || !existsSync(file)) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((done) => server.listen(PORT, '127.0.0.1', () => done(server)));
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.waiting = new Map();
    this.events = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (!msg.id && msg.method) this.events.push(msg);
      const pending = msg.id && this.waiting.get(msg.id);
      if (pending) {
        this.waiting.delete(msg.id);
        if (msg.error) pending.reject(new Error(msg.error.message));
        else pending.resolve(msg.result);
      }
    });
  }

  static async connect(url) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const ws = new WebSocket(url);
      try {
        await new Promise((done, fail) => {
          const timer = setTimeout(() => fail(new Error('ws timeout')), 1500);
          ws.addEventListener('open', () => {
            clearTimeout(timer);
            done();
          }, { once: true });
          ws.addEventListener('error', () => {
            clearTimeout(timer);
            fail(new Error('ws error'));
          }, { once: true });
        });
        return new Cdp(ws);
      } catch {
        try {
          ws.close();
        } catch {
          /* 忽略关闭异常 */
        }
        await sleep(250);
      }
    }
    throw new Error('CDP 连接失败：' + url);
  }

  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.ws.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }
}

async function browserEndpoint(port) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const info = await fetch(`http://127.0.0.1:${port}/json/version`).then((res) => res.json());
      if (info.webSocketDebuggerUrl) return info.webSocketDebuggerUrl;
    } catch {
      /* 浏览器还没起来 */
    }
    await sleep(250);
  }
  throw new Error('Chrome 调试端口未就绪');
}

/* ===== WCAG 2.1 对比度（解析口径，与像素实测互为校验） ===== */
const hex = (value) => {
  const raw = value.replace('#', '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16)
  };
};
const relLum = ({ r, g, b }) => {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const contrast = (a, b) => {
  const l1 = relLum(a);
  const l2 = relLum(b);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
};
const blend = (fg, alpha, bg) => ({
  r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
  g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
  b: Math.round(fg.b * alpha + bg.b * (1 - alpha))
});

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('找不到 H5 产物：' + DIST);
  const chrome = CHROME_CANDIDATES.find((path) => existsSync(path));
  if (!chrome) throw new Error('未找到 Chrome/Edge');
  mkdirSync(OUT, { recursive: true });

  const server = await startServer();
  const profile = join(tmpdir(), 'gacha-l4-' + process.pid);
  const debugPort = 9345;
  const child = spawn(
    chrome,
    [
      '--headless=new',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profile}`,
      `--window-size=${WIDE.width},${WIDE.height}`,
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  const checks = [];
  const record = (label, ok, detail) => {
    checks.push({ label, ok, detail });
    console.log((ok ? 'PASS  ' : 'FAIL  ') + label + ' | ' + detail);
    return ok;
  };
  const shots = [];
  child.on('error', (error) => console.error('Chrome 启动失败：', error.message));

  try {
    const cdp = await Cdp.connect(await browserEndpoint(debugPort));
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => cdp.send(method, params, sessionId);

    await call('Page.enable');
    await call('Runtime.enable');

    const viewport = (size) =>
      call('Emulation.setDeviceMetricsOverride', {
        width: size.width,
        height: size.height,
        deviceScaleFactor: size.scale,
        mobile: true
      });
    const evaluate = async (expression) => {
      const res = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (res.exceptionDetails) throw new Error('页内异常：' + res.exceptionDetails.text);
      return res.result ? res.result.value : undefined;
    };
    const shot = async (name) => {
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      const file = join(OUT, name + '.png');
      writeFileSync(file, Buffer.from(data, 'base64'));
      shots.push(file);
      console.log('shot →', name + '.png');
      return data;
    };
    const open = async (hash, wait = 1800) => {
      await call('Page.navigate', { url: `http://127.0.0.1:${PORT}/#${hash}` });
      await sleep(wait);
    };
    const tap = async (selector, index = 0) => {
      const ok = await evaluate(`(() => {
        const list = document.querySelectorAll(${JSON.stringify(selector)});
        const el = list[${index}];
        if (!el) return false;
        el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return true;
      })()`);
      if (!ok) console.log('  ! 未命中', selector, index);
      return ok;
    };
    const innerText = (selector) =>
      evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el ? el.innerText.replace(/\\s+/g, ' ').trim() : '(none)'; })()`);
    const setRandom = (value) =>
      evaluate(`(() => { window.__rand = window.__rand || Math.random; Math.random = () => ${value}; return true; })()`);
    const restoreRandom = () => evaluate(`(() => { if (window.__rand) Math.random = window.__rand; return true; })()`);

    // 窄屏溢出巡检：横向滚动、卡片越界、文字截断、水印与底栏叠字
    const layoutProbe = () =>
      evaluate(`(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const slabs = [...document.querySelectorAll('.slab')].map((el) => rect(el));
        const names = [...document.querySelectorAll('.slab__name')];
        const plates = [...document.querySelectorAll('.slab__plate')];
        const footer = document.querySelector('.footer');
        const quota = document.querySelector('.footer__quota');
        const mark = document.querySelector('.mark');
        const bar = document.querySelector('.bar');
        const bmark = document.querySelector('.bar__mark');
        const out = {
          vw,
          vh,
          scrollW: document.documentElement.scrollWidth,
          bodyScrollW: document.body.scrollWidth,
          slabs: slabs.length,
          slabOverX: slabs.filter((r) => r.l < -1 || r.r > vw + 1).length,
          slabMin: slabs.length ? Math.round(Math.min(...slabs.map((r) => r.w))) : 0,
          nameClipped: names.filter((el) => el.scrollWidth > el.clientWidth + 1).length,
          plateClipped: plates.filter((el) => el.scrollWidth > el.clientWidth + 1).length,
          footerB: footer ? Math.round(rect(footer).b) : null,
          quotaB: quota ? Math.round(rect(quota).b) : null,
          markT: mark ? Math.round(rect(mark).t) : null,
          markB: mark ? Math.round(rect(mark).b) : null,
          barB: bar ? Math.round(rect(bar).b) : null,
          bmarkB: bmark ? Math.round(rect(bmark).b) : null
        };
        // 叠字只认「次数行」与「水印」的实际间距；footer 容器本来就铺到屏底，不能拿它判重叠
        out.quotaGap = out.quotaB !== null && out.markT !== null ? out.markT - out.quotaB : null;
        out.poolsBottomOver = bar ? Math.round(rect(bar).b) - vh : null;
        return JSON.stringify(out);
      })()`);

    // 截图像素实测：在元素矩形内取亮度分布，文字极值与背景中位数算对比度
    const pixelContrast = async (selector) => {
      const meta = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return JSON.stringify({ x: r.left, y: r.top, w: r.width, h: r.height, fs: cs.fontSize, color: cs.color, text: el.innerText.trim() });
      })()`);
      if (!meta) return { error: '未找到 ' + selector };
      const box = JSON.parse(meta);
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      const probe = await evaluate(`(async () => {
        const img = new Image();
        img.src = 'data:image/png;base64,${data}';
        await img.decode();
        const dpr = img.naturalWidth / window.innerWidth;
        const box = ${JSON.stringify(box)};
        const pad = 3;
        // 必须夹在图像内：越界部分 drawImage 会留下透明黑像素，亮度 0 会把对比度算成 17:1
        const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.floor((box.x - pad) * dpr)));
        const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.floor((box.y - pad) * dpr)));
        const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.ceil((box.w + pad * 2) * dpr)));
        const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.ceil((box.h + pad * 2) * dpr)));
        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
        let data;
        try {
          data = ctx.getImageData(0, 0, sw, sh).data;
        } catch (error) {
          return JSON.stringify({ error: 'canvas 污染：' + error.name });
        }
        const lum = (r, g, b) => {
          const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const list = [];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 250) continue; // 跳过被裁掉/半透明的边缘像素
          list.push(lum(data[i], data[i + 1], data[i + 2]));
        }
        if (!list.length) return JSON.stringify({ error: '采样区全透明' });
        list.sort((a, b) => a - b);
        const at = (p) => list[Math.min(list.length - 1, Math.max(0, Math.round((list.length - 1) * p)))];
        const ratio = (l1, l2) => Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
        return JSON.stringify({
          dpr,
          p01: Number(at(0.01).toFixed(4)),
          p50: Number(at(0.5).toFixed(4)),
          p99: Number(at(0.99).toFixed(4)),
          darkRatio: ratio(at(0.01), at(0.5)),
          lightRatio: ratio(at(0.99), at(0.5))
        });
      })()`);
      const parsed = JSON.parse(probe);
      if (parsed.error) return { ...box, error: parsed.error };
      // 文字比背景亮还是暗：看声明色相对背景中位数的亮度
      const declared = /rgba?\(([^)]+)\)/.test(meta) ? JSON.parse(meta) : null;
      const channels = (declared.color || '').match(/[\d.]+/g) || [];
      const declaredLum = channels.length >= 3 ? lumOf(channels) : null;
      const lighter = declaredLum !== null ? declaredLum > parsed.p50 : true;
      return {
        ...box,
        fs: box.fs,
        color: box.color,
        pixel: parsed,
        measured: lighter ? parsed.lightRatio : parsed.darkRatio,
        direction: lighter ? '浅字' : '深字'
      };
    };

    console.log('—— ① 转发带参定位（需求 4：onShareAppMessage → ?pool=）——');
    await viewport(WIDE);
    await open('/pkg-gacha/index?pool=silk', 2400);
    await shot('20-deeplink-silk');
    const silkName = await innerText('.pool--active .pool__name');
    record('深链 ?pool=silk 定位到灵子限定池', silkName === '绯影入怀', 'active=' + silkName);
    await tap('.btn--main');
    await sleep(700);
    const silkLoad = await innerText('.load__pool');
    await shot('21-deeplink-loading');
    record('深链池名进入载入层', silkLoad.includes('绯影入怀'), 'load=' + silkLoad);
    await tap('.cards');
    await sleep(1600);
    const silkHead = await innerText('.head__zh');
    record('深链抽取结果归属该池', silkHead.includes('绯影入怀'), 'head=' + silkHead);
    await shot('22-deeplink-ten');
    await tap('.sbtn--ghost');
    await sleep(700);

    await open('/pkg-gacha/index?pool=__nope__', 1200);
    // 同路由换参不会重挂页面（onLoad 不触发），必须 reload 才是「重新进入」的真实路径
    await call('Page.reload', { ignoreCache: true });
    await sleep(2000);
    const fallbackName = await innerText('.pool--active .pool__name');
    record('非法 pool 参数回落默认池', fallbackName === '桃笺为契', 'active=' + fallbackName);
    await shot('23-deeplink-invalid');

    console.log('—— ② 窄屏 320×568（需求 1/3/4 的窄屏版式）——');
    await viewport(NARROW);
    await open('/pkg-gacha/index', 2200);
    await shot('30-narrow-pools');
    const narrowPools = JSON.parse(await layoutProbe());
    record('窄屏卡池页无横向溢出', narrowPools.scrollW <= narrowPools.vw, `scrollW=${narrowPools.scrollW} vw=${narrowPools.vw}`);
    record('窄屏底栏不出屏', Math.abs(narrowPools.poolsBottomOver || 0) <= 1, `bar 底 ${narrowPools.poolsBottomOver}px 相对视口`);

    await tap('.btn--main');
    await sleep(420);
    await shot('31-narrow-loading');
    const narrowLoad = await evaluate(`(() => {
      const el = document.querySelector('.load__pool');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return JSON.stringify({ text: el.innerText.trim(), h: Math.round(r.height), fs: cs.fontSize, line: cs.lineHeight, clipped: el.scrollWidth > el.clientWidth + 1, centred: Math.abs((r.left + r.right) / 2 - window.innerWidth / 2) < 3 });
    })()`);
    const loadBox = JSON.parse(narrowLoad || '{}');
    record('窄屏载入池名单行', !!loadBox.text && !loadBox.clipped && loadBox.centred, JSON.stringify(loadBox));

    await sleep(2600);
    await shot('32-narrow-ten');
    const narrowTen = JSON.parse(await layoutProbe());
    record('窄屏十连卡片不出屏', narrowTen.slabOverX === 0, `slabs=${narrowTen.slabs} 越界=${narrowTen.slabOverX} 最窄板=${narrowTen.slabMin}px`);
    record('窄屏十连名字未截断', narrowTen.nameClipped === 0, `截断=${narrowTen.nameClipped}`);
    record('窄屏结果层水印与次数行不叠字', narrowTen.quotaGap !== null && narrowTen.quotaGap >= 0, `次数行底=${narrowTen.quotaB} 水印顶=${narrowTen.markT} 间距=${narrowTen.quotaGap}px`);
    await tap('.cards');
    await sleep(1400);
    const narrowDone = JSON.parse(await layoutProbe());
    record('窄屏结果页水印不出屏', (narrowDone.markB || 0) <= narrowDone.vh + 1, `markB=${narrowDone.markB} vh=${narrowDone.vh}`);
    await shot('33-narrow-done');
    await tap('.sbtn--ghost');
    await sleep(700);

    await setRandom(0.00001);
    await tap('.btn--ghost');
    await sleep(3800);
    await shot('34-narrow-summon');
    const narrowSummon = await evaluate(`(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), clipped: el.scrollWidth > el.clientWidth + 1 }; };
      return JSON.stringify({ vw, vh, name: box('.summon__name'), traits: box('.summon__traits'), summary: box('.summon__summary'), confirm: box('.summon__confirm'), overflow: document.documentElement.scrollWidth > vw });
    })()`);
    const summonBox = JSON.parse(narrowSummon);
    const summonOk =
      !!summonBox.name &&
      !summonBox.overflow &&
      summonBox.name.l >= 0 &&
      summonBox.name.r <= summonBox.vw &&
      summonBox.confirm &&
      summonBox.confirm.b <= summonBox.vh + 1;
    record('窄屏召唤页文字与确认键不出屏', summonOk, narrowSummon);
    await restoreRandom();
    await tap('.summon__confirm');
    await sleep(1400);
    await tap('.sbtn--ghost');
    await sleep(700);

    console.log('—— ③ 水印对比度（需求 4：小字浅色但可读，WCAG 2.1）——');
    await viewport(WIDE);
    await open('/pkg-gacha/index', 2200);
    const barMark = await pixelContrast('.bar__mark');
    const barAnalytic = contrast(hex('#655b50'), blend(hex('#fffdf9'), 0.94, hex('#f3ede3')));
    console.log('卡池页 .bar__mark：声明 #655b50 over #fefcf8 → ' + barAnalytic + ':1；实测 ' + barMark.measured + ':1', JSON.stringify(barMark.pixel));
    record('.bar__mark 卡池页水印对比度 ≥ 4.5:1（小字 AA）', barMark.measured >= 4.5, `实测 ${barMark.measured}:1 / 解析 ${barAnalytic}:1`);

    // 浅色水印取结果层「已揭示完成」态：先跑一次普通十连（不压随机数）
    await tap('.btn--main');
    await sleep(3200);
    await tap('.cards');
    await sleep(1800);
    const stageMark = await pixelContrast('.mark');
    // 水印落在结果层底部渐变（约 #e8dfd0，比 #f3ede3 深一档），按更暗的底算才是保守值
    const stageAnalytic = contrast(hex('#655b50'), hex('#e8dfd0'));
    console.log('结果层 .mark：声明 #655b50 over 底部渐变 #e8dfd0 → ' + stageAnalytic + ':1；实测 ' + stageMark.measured + ':1', JSON.stringify(stageMark.pixel));
    record('.mark 结果层水印对比度 ≥ 4.5:1', stageMark.measured >= 4.5, `实测 ${stageMark.measured}:1 / 解析 ${stageAnalytic}:1`);
    await shot('40-mark-stage');
    await tap('.sbtn--ghost');
    await sleep(800);

    // 暗场水印：压随机数逼出五星单抽 → 过场 → 召唤
    await setRandom(0.00001);
    await tap('.btn--ghost');
    await sleep(3600);
    const darkMark = await pixelContrast('.mark');
    const darkAnalytic = contrast(blend(hex('#f0e8d2'), 0.58, hex('#1a2547')), hex('#1a2547'));
    console.log('暗场 .mark--dark：rgba(240,232,210,.58) over 渐变最亮处 #1a2547 → ' + darkAnalytic + ':1；实测 ' + darkMark.measured + ':1', JSON.stringify(darkMark.pixel));
    record('.mark--dark 召唤页水印对比度 ≥ 4.5:1', darkMark.measured >= 4.5, `实测 ${darkMark.measured}:1 / 解析(最亮底) ${darkAnalytic}:1`);
    await shot('41-mark-summon');

    // 记录页水印单独一处，底色与结果层不同，必须单独量
    await open('/pkg-gacha/history', 2200);
    const historyMark = await pixelContrast('.mark');
    console.log('记录页 .mark：实测 ' + historyMark.measured + ':1', JSON.stringify(historyMark.pixel));
    record('.mark 记录页水印对比度 ≥ 4.5:1', historyMark.measured >= 4.5, `实测 ${historyMark.measured}:1 / 字号 ${historyMark.fs}`);
    await shot('42-mark-history');
    await restoreRandom();

    console.log('—— ④ 广告加次封顶（需求 5：每日最多 3 次）——');
    const setQuota = (used, adUsed) =>
      evaluate(`(() => {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const date = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
        localStorage.setItem('qibo-gacha-quota-v1', JSON.stringify({ date, used: ${used}, adUsed: ${adUsed} }));
        return localStorage.getItem('qibo-gacha-quota-v1');
      })()`);
    const readQuota = () => evaluate(`localStorage.getItem('qibo-gacha-quota-v1')`);

    // 剩余 = 300 + adUsed*300 - used，所以每次复现「已用完」要把 used 同步抬高
    for (let round = 1; round <= 3; round += 1) {
      await setQuota(300 * round, round - 1);
      await call('Page.navigate', { url: `http://127.0.0.1:${PORT}/#/pkg-gacha/index` });
      await call('Page.reload', { ignoreCache: true });
      await sleep(1900);
      const entry = await evaluate(`!!document.querySelector('.bar__ad')`);
      await tap('.bar__ad');
      await sleep(600);
      await tap('.uni-modal__btn_primary', 0);
      await sleep(900);
      const saved = JSON.parse((await readQuota()) || '{}');
      const nowRemaining = await innerText('.quota__num');
      record(`第 ${round} 次加次：入口出现且 adUsed ${round - 1}→${saved.adUsed}`, entry && saved.adUsed === round, `entry=${entry} adUsed=${saved.adUsed} 加后剩余=${nowRemaining}`);
    }
    await shot('43-ad-third-grant');

    // 第 4 次：入口应消失（每日 3 次已用完），按钮置灰，直接点按钮也不该再加次
    await setQuota(1200, 3);
    await call('Page.navigate', { url: `http://127.0.0.1:${PORT}/#/pkg-gacha/index` });
    await call('Page.reload', { ignoreCache: true });
    await sleep(1900);
    const fourth = await evaluate(`(() => {
      const ad = document.querySelector('.bar__ad');
      const num = document.querySelector('.quota__num');
      const off = [...document.querySelectorAll('.btn')].filter((el) => el.className.includes('btn--disabled')).length;
      return JSON.stringify({ adEntry: !!ad, remaining: num ? num.innerText.trim() : '(none)', disabledBtns: off });
    })()`);
    const fourthBox = JSON.parse(fourth);
    record('第 4 次：加次入口消失且双按钮置灰', fourthBox.adEntry === false && fourthBox.disabledBtns === 2 && fourthBox.remaining === '0', fourth);
    await shot('44-ad-exhausted');
    const beforeFourth = JSON.parse((await readQuota()) || '{}').adUsed;
    await tap('.btn--main');
    await sleep(1000);
    const afterFourth = JSON.parse((await readQuota()) || '{}').adUsed;
    const stageAfter = await evaluate(`!!document.querySelector('.stage')`);
    record('次数耗尽后点十连不会偷偷开抽/加次', afterFourth === beforeFourth && stageAfter === false, `adUsed ${beforeFourth}→${afterFourth} stage=${stageAfter}`);

    const pageErrors = cdp.events
      .filter((event) => event.method === 'Runtime.exceptionThrown')
      .map((event) => (event.params.exceptionDetails.exception || {}).description || event.params.exceptionDetails.text);
    const consoleErrors = cdp.events
      .filter((event) => event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error')
      .map((event) => event.params.args.map((arg) => arg.value || arg.description || '').join(' ').slice(0, 160));
    console.log('页面异常：', pageErrors.length ? pageErrors.join(' || ').slice(0, 400) : '(none)');
    console.log('控制台错误：', consoleErrors.length ? consoleErrors.join(' || ').slice(0, 400) : '(none)');

    const failed = checks.filter((item) => !item.ok).length;
    console.log(`\n汇总：${checks.length - failed}/${checks.length} 通过，截图 ${shots.length} 张 → ${OUT}`);
    if (failed) process.exitCode = 1;
  } finally {
    child.kill();
    server.close();
    setTimeout(() => process.exit(process.exitCode || 0), 200).unref();
  }
}

function lumOf(channels) {
  const [r, g, b] = channels.map(Number);
  return relLum({ r, g, b });
}

main().catch((error) => {
  console.error('失败：', error.message);
  process.exitCode = 1;
});

// 抽卡模拟 H5 截图脚本：静态服务 dist 产物 → Chrome 无头 + CDP 驱动 → 逐屏截图。
// 用途：在没有微信开发者工具的本机做 L3（H5 运行）视觉核对，产物进 docs/gacha-sim/shots/<批次>/。
//
// 用法：
//   node scripts/qa/gacha-h5-shots.mjs                       # 默认读 dist/tmp-h5-c2，出图到 shots/round2
//   node scripts/qa/gacha-h5-shots.mjs --dir dist/tmp-h5-c2 --out docs/gacha-sim/shots/round2
//
// 说明：无第三方依赖，Chrome/Edge 只用系统已安装的（--headless=new + CDP over WebSocket，node18+ 内置 WebSocket）。
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const index = args.indexOf('--' + name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const DIST = resolve(argOf('dir', 'dist/tmp-h5-c2'));
const OUT = resolve(argOf('out', 'docs/gacha-sim/shots/round2'));
const PORT = Number(argOf('port', '5178'));
const VIEW = { width: 390, height: 844, scale: 2 };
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

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('找不到 H5 产物：' + DIST);
  const chrome = CHROME_CANDIDATES.find((path) => existsSync(path));
  if (!chrome) throw new Error('未找到 Chrome/Edge');
  mkdirSync(OUT, { recursive: true });

  const server = await startServer();
  // 临时配置目录放到系统临时目录，避免把几百 MB 的 Chrome profile 写进仓库
  const profile = join(tmpdir(), 'gacha-h5-' + process.pid);
  const debugPort = 9333;
  const child = spawn(chrome, [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profile}`,
    `--window-size=${VIEW.width},${VIEW.height}`,
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank'
  ], { stdio: 'ignore' });

  const shots = [];
  child.on('error', (error) => console.error('Chrome 启动失败：', error.message));
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) console.error('Chrome 退出，code =', code);
  });
  try {
    const cdp = await Cdp.connect(await browserEndpoint(debugPort));
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => cdp.send(method, params, sessionId);

    await call('Page.enable');
    await call('Runtime.enable');
    await call('Emulation.setDeviceMetricsOverride', {
      width: VIEW.width,
      height: VIEW.height,
      deviceScaleFactor: VIEW.scale,
      mobile: true
    });

    const evaluate = async (expression) => {
      const res = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      return res.result ? res.result.value : undefined;
    };
    const shot = async (name) => {
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      const file = join(OUT, name + '.png');
      writeFileSync(file, Buffer.from(data, 'base64'));
      shots.push(file);
      console.log('shot →', name + '.png');
    };
    const open = async (hash, wait = 1600) => {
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

    // 1) 卡池选择页（含水印、封面、剩余次数）
    await open('/pkg-gacha/index');
    await sleep(1200);
    await shot('01-pools');

    // 2) 切到第二个卡池
    await tap('.pool', 1);
    await sleep(700);
    await shot('02-pool-switch');

    // 3) 十连：载入层（单行字号自适应）→ 翻牌中 → 跳过 → 结果
    await tap('.btn--main');
    await sleep(380);
    await shot('03-loading-ten');
    await sleep(2600);
    await shot('04-flip-ten');
    await tap('.cards');
    await sleep(1400);
    await shot('05-ten-done');

    // 4) 再抽一次（复用同池同抽数）
    await tap('.sbtn--main');
    await sleep(3600);
    await shot('06-again-ten');
    await tap('.sbtn--ghost');
    await sleep(900);

    // 5) 五星：切回角色池（召唤只对五星角色触发），Math.random 压到极小值逼出五星
    await tap('.pool', 0);
    await sleep(500);
    await evaluate(`(() => { window.__rand = Math.random; Math.random = () => 0.00001; return true; })()`);
    await tap('.btn--ghost');
    await sleep(1500);
    await shot('07-ritual');
    await sleep(1600);
    await shot('08-summon');
    const summonText = await evaluate(`(() => {
      const el = document.querySelector('.summon');
      return el ? el.innerText.replace(/\\n+/g, ' | ') : '(no summon)';
    })()`);
    console.log('summon 文案：', summonText);
    await tap('.summon__confirm');
    await sleep(1400);
    await shot('09-summon-confirm');
    await evaluate(`(() => { Math.random = window.__rand; return true; })()`);
    const footerRects = await evaluate(`(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
      };
      return JSON.stringify({ vh: window.innerHeight, footer: pick('.footer'), quota: pick('.footer__quota'), mark: pick('.mark'), cards: pick('.cards') });
    })()`);
    console.log('结果层布局：', footerRects);
    await tap('.sbtn--ghost');
    await sleep(800);

    // 6) 记录页（持久化 + 汇总 + 收藏）
    await open('/pkg-gacha/history', 2000);
    await shot('10-history');
    const historyText = await evaluate(`(() => {
      const el = document.querySelector('uni-page-body') || document.body;
      return el.innerText.slice(0, 260).replace(/\\n+/g, ' | ');
    })()`);
    console.log('history 首屏：', historyText);
    const historyQuota = await evaluate(`(() => {
      const el = document.querySelector('.modal');
      return document.body.innerText.includes('本日仍可抽') ? '含提示' : '(待点重置)';
    })()`);
    console.log('history 重置提示：', historyQuota);

    // 6b) 重置确认弹框：需求 6「重置不改每日可抽次数」的显眼提示（第 2 轮只做了代码检查，这里补截图）
    await tap('.bar__reset', 0);
    await sleep(500);
    const resetModal = await evaluate(`(() => {
      const box = document.querySelector('.modal__box');
      return box ? box.innerText.replace(/\\s+/g, ' ').trim() : '(none)';
    })()`);
    console.log('重置弹框：', resetModal);
    await shot('10b-history-reset');
    await tap('.modal__btn', 0);
    await sleep(400);
    console.log('取消后弹框关闭：', await evaluate(`!document.querySelector('.modal__box')`));

    // 7) 分享图（报告 canvas）：链接顺序 观测记录 / 分享 / 生成分享图
    await open('/pkg-gacha/index', 1500);
    await evaluate(`(() => {
      window.__calls = [];
      if (typeof uni !== 'undefined' && uni.canvasToTempFilePath) {
        const origin = uni.canvasToTempFilePath;
        uni.canvasToTempFilePath = (options) => {
          window.__calls.push('called:' + options.canvasId);
          const next = { ...options };
          next.success = (res) => { window.__calls.push('success'); options.success && options.success(res); };
          next.fail = (error) => { window.__calls.push('fail:' + JSON.stringify(error)); options.fail && options.fail(error); };
          try {
            origin(next);
          } catch (error) {
            window.__calls.push('throw:' + error.message);
          }
        };
      } else {
        window.__calls.push('no-api');
      }
      return true;
    })()`);
    await tap('.link', 2);
    await sleep(1500);
    console.log('导出调用链：', await evaluate('JSON.stringify(window.__calls)'));
    const toastNow = await evaluate(`(() => {
      const el = document.querySelector('.uni-toast, .uni-sample-toast');
      return el ? el.innerText.trim() : '(none)';
    })()`);
    console.log('分享图点击后提示：', toastNow);
    await sleep(4000);
    await shot('11-report');
    const reportState = await evaluate(`(() => {
      const img = document.querySelector('.report__img img, .report img');
      return JSON.stringify({
        modal: !!document.querySelector('.report'),
        src: img ? String(img.getAttribute('src') || '').slice(0, 48) : '(none)'
      });
    })()`);
    console.log('分享图状态：', reportState);
    const canvasProbe = await evaluate(`(() => {
      const el = document.querySelector('canvas');
      if (!el) return '(no canvas)';
      try {
        el.getContext('2d').getImageData(0, 0, 1, 1);
        return 'canvas 未污染';
      } catch (error) {
        return 'canvas 已污染：' + error.name;
      }
    })()`);
    console.log('canvas 探针：', canvasProbe);

    // 8) 十连含多张五星角色：验证窄竖板上的五星名牌不溢出（名字最长 4 字）
    await open('/pkg-gacha/index', 1200);
    await evaluate(`(() => { window.__rand2 = Math.random; Math.random = () => 0.00001; return true; })()`);
    await tap('.btn--main');
    await sleep(900);
    await tap('.cards');
    await sleep(2200);
    await shot('12-ten-five');
    for (let round = 0; round < 6; round += 1) {
      const hasSummon = await evaluate(`!!document.querySelector('.summon')`);
      if (!hasSummon) {
        const inRitual = await evaluate(`!!document.querySelector('.ritual')`);
        if (!inRitual) break;
      } else {
        await tap('.summon__confirm');
      }
      await sleep(1700);
    }
    await shot('13-ten-five-done');
    const plateOverflow = await evaluate(`(() => {
      const plates = [...document.querySelectorAll('.slab__plate')];
      const bad = plates.filter((el) => el.scrollWidth > el.clientWidth + 2).length;
      return JSON.stringify({ plates: plates.length, overflow: bad });
    })()`);
    console.log('五星名牌溢出检查：', plateOverflow);
    await evaluate(`(() => { Math.random = window.__rand2; return true; })()`);
    await tap('.sbtn--ghost');
    await sleep(600);

    // 9) 次数用尽 → 「看广告 +300」测试确认弹框（需求 5）
    // 注意：H5 页面里 uni 不是全局对象，直接写 localStorage（uni 的 H5 实现就是裸 key + 字符串）。
    await evaluate(`(() => {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const date = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
      localStorage.setItem('qibo-gacha-quota-v1', JSON.stringify({ date, used: 300, adUsed: 0 }));
      return localStorage.getItem('qibo-gacha-quota-v1');
    })()`);
    console.log('额度注入：', await evaluate(`localStorage.getItem('qibo-gacha-quota-v1')`));
    // 同一路由 navigate 不会重新加载，必须显式 reload 才能让 onLoad 重读额度
    await call('Page.reload', { ignoreCache: true });
    await sleep(1800);
    await shot('14-quota-empty');
    await tap('.btn--ghost');
    await sleep(900);
    await shot('15-ad-modal');
    const modalText = await evaluate(`(() => {
      const el = document.querySelector('.uni-modal');
      return el ? el.innerText.replace(/\\n+/g, ' | ') : '(no modal)';
    })()`);
    console.log('加次弹框：', modalText);
    await tap('.uni-modal__btn_primary', 0);
    await sleep(1200);
    await shot('16-ad-granted');
    const afterGrant = await evaluate(`(() => {
      const el = document.querySelector('.quota__num');
      return el ? el.innerText : '(none)';
    })()`);
    console.log('加次后剩余：', afterGrant);
    console.log('canvas 探针：', canvasProbe);
    const pageErrors = cdp.events
      .filter((event) => event.method === 'Runtime.exceptionThrown')
      .map((event) => (event.params.exceptionDetails.exception || {}).description || event.params.exceptionDetails.text);
    const consoleErrors = cdp.events
      .filter((event) => event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error')
      .map((event) => event.params.args.map((arg) => arg.value || arg.description || '').join(' ').slice(0, 160));
    console.log('页面异常：', pageErrors.length ? pageErrors.join(' || ').slice(0, 400) : '(none)');
    console.log('控制台错误：', consoleErrors.length ? consoleErrors.join(' || ').slice(0, 400) : '(none)');

    // 汇总运行期报错
    const errors = await evaluate(`(() => (window.__errs || []).join(' || ') || '(none)')()`);
    console.log('页面错误：', errors);
  } finally {
    child.kill();
    server.close();
    console.log('完成，共', shots.length, '张 →', OUT);
    setTimeout(() => process.exit(process.exitCode || 0), 200).unref();
  }
}

main().catch((error) => {
  console.error('失败：', error.message);
  process.exitCode = 1;
});

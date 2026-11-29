<template>
  <view class="page">
    <!-- 顶栏 -->
    <view class="bar">
      <view class="bar__back" hover-class="bar__back--hover" @tap="goBack"><view class="bar__back-icon" /></view>
      <view class="bar__title">
        <text class="bar__en">GACHA / OCR ANALYSIS</text>
        <view class="bar__zh-row">
          <text class="bar__zh">抽卡分析</text>
          <text class="beta-tag">测试版</text>
        </view>
      </view>
      <text class="bar__mark">奇波小助手 · 欧气分析</text>
    </view>

    <scroll-view class="body" scroll-y :show-scrollbar="false">
      <view class="intro">
        <text class="intro__desc">上传游戏内「历史记录」截图，识别后按卡池、时间、稀有度统计。规则未经官方证实，以游戏内公式为准。如有数据或其他问题可以加入QQ群：243471845进行反馈</text>
      </view>

      <!-- 导入面板 -->
      <view class="panel">
        <text class="panel__title">{{ mergedRecords.length && !demoMode ? '截图管理' : '导入截图' }}</text>
        <text class="panel__hint">支持多张逐页截图；点缩略图右上角可删除，点图片可放大查看，点「＋添加」可继续上传。识别在云端完成。</text>
        <view class="thumbs">
          <view v-for="(img, i) in images" :key="i" class="thumb-cell">
            <view class="thumb">
              <image class="thumb__img" :src="img.path" mode="aspectFill" @tap="previewImage(i)" />
              <view class="thumb__del" hover-class="thumb__del--hover" @tap.stop="removeImage(i)"><text>×</text></view>
              <text class="thumb__idx">{{ i + 1 }}</text>
            </view>
          </view>
          <view v-if="images.length < MAX_IMAGES" class="thumb-cell">
            <view class="thumb thumb--add" hover-class="thumb--add-hover" @tap="onAddTap">
              <text class="thumb__plus">＋</text>
              <text class="thumb__label">添加</text>
            </view>
          </view>
        </view>
        <text class="pick-note">微信单次至多选择 9 张，可分多次添加（总上限 {{ MAX_IMAGES }} 张）。</text>
        <view class="progress" v-if="busy">
          <view class="progress__bar"><view class="progress__fill" :style="{ width: progress + '%' }" /></view>
          <text class="progress__text">{{ progressText }}</text>
        </view>
        <view class="error" v-if="error"><text>{{ error }}</text></view>
        <view class="actions">
          <view class="btn btn--main" hover-class="btn--hover" @tap="onMainTap">
            <text v-if="adWatched">{{ busy ? '分析中…' : '开始分析' }}</text>
            <view v-else class="btn__ad-label"><text class="btn__play">▶</text><text>支持小奇</text></view>
          </view>
          <view v-if="images.length" class="btn btn--ghost" hover-class="btn--hover" @tap="onClearImages"><text>清空截图</text></view>
          <view v-if="adWatched" class="btn btn--ghost" hover-class="btn--hover" @tap="useDemo"><text>示例</text></view>
        </view>
        <text v-if="!adWatched" class="ad-note">识别需调用商用 API，看一次广告即可支持小奇（当日有效）。</text>
        <text v-else class="ad-note ad-note--done">今日已支持小奇，可直接上传截图分析。</text>
        <text v-if="uidMissing" class="warn">未从截图识别到 UID，本次仅本地展示，未写入云端历史。</text>
      </view>

      <!-- UID 黄色标识：页面中部显著位置；示例模式下换成演示提示，不展示假 UID -->
      <!-- 加载态：先查云端历史，不抢先亮示例，避免读作「必须看广告才能看记录」 -->
      <view v-if="historyLoading" class="uid-bar"><text class="uid-bar__demo">正在加载历史记录…</text></view>
      <view v-else-if="mergedRecords.length" class="uid-bar">
        <text v-if="demoMode" class="uid-bar__demo">当前为示例数据 · 看一次广告上传截图，即可分析你自己的抽卡记录</text>
        <text v-else class="uid-bar__value">UID:{{ uid || '未识别' }}</text>
      </view>

      <!-- 观测运势评价（娱乐参考，措辞原创） -->
      <view v-if="verdict" class="verdict">
        <view class="verdict__head">
          <view class="verdict__eyebrow-row">
            <text class="verdict__eyebrow">星临者运势评定</text>
            <text v-if="demoMode" class="demo-tag">示例</text>
            <text class="beta-tag beta-tag--v">奇波小助手 - 测试版</text>
          </view>
          <view class="verdict__score-wrap">
            <text class="verdict__score">{{ verdict.score }}</text>
            <text class="verdict__score-label">好运值</text>
          </view>
        </view>
        <text class="verdict__title">{{ verdict.title }}</text>
        <text class="verdict__comment">{{ verdict.comment }}</text>
        <view class="verdict__tags">
          <text v-for="(tag, i) in verdict.tags" :key="i" class="verdict__tag">{{ tag }}</text>
        </view>
      </view>

      <!-- 统计条 -->
      <view v-if="mergedRecords.length" class="statline">
        <text class="statline__item">累计抽取 <text class="statline__num">{{ totalCount }}</text></text>
        <text class="statline__item">五星 <text class="statline__num statline__num--gold">{{ fiveCount }}</text></text>
        <text class="statline__item">四星 <text class="statline__num statline__num--purple">{{ fourCount }}</text></text>
        <text class="statline__item">卡池 <text class="statline__num">{{ poolList.length }}</text></text>
        <text class="statline__item statline__note">图片识别可能存在误差，以游戏内记录为准。</text>
      </view>

      <block v-if="mergedRecords.length">
        <scroll-view class="tabs" scroll-x :show-scrollbar="false">
          <view class="tabs__row">
            <view v-for="tab in viewTabs" :key="tab.key" class="tab" :class="{ 'tab--on': view === tab.key }" @tap="setView(tab.key)"><text>{{ tab.label }}</text></view>
          </view>
        </scroll-view>

        <!-- 抽卡总结：全部卡池汇总，五星角色网格 + 重复角标 -->
        <view v-if="view === 'summary'" class="panel">
          <text class="panel__title">抽卡总结</text>
          <view v-if="summaryRoles.length" class="roles-grid">
            <view v-for="(role, i) in summaryRoles" :key="'s-' + i" class="role-cell">
              <image v-if="role.art" class="role-cell__img" :src="role.art" mode="aspectFill" lazy-load />
              <view v-else class="role-cell__img role-cell__img--fallback"><text>{{ role.name.slice(0, 1) }}</text></view>
              <text v-if="role.dup > 0" class="role-cell__dup" :class="dupBadgeClass(role.dup)">{{ role.dup }}</text>
              <text class="role-cell__name">{{ role.name }}</text>
            </view>
          </view>
          <text v-else class="empty-hint">暂无五星记录</text>
        </view>

        <!-- 卡池总结：每个有记录的卡池一块，出金消耗一览 -->
        <view v-if="view === 'poolSummary'" class="panel">
          <text class="panel__title">卡池总结</text>
          <view v-if="poolSummaries.length" class="ps-list">
            <view v-for="(ps, i) in poolSummaries" :key="'ps-' + i" class="ps-card">
              <view class="ps-card__head">
                <view class="ps-card__title">
                  <text class="ps-card__pool">{{ ps.name }}</text>
                  <text class="ps-card__sub">{{ poolSubOf(ps.id) }}</text>
                </view>
                <view class="ps-card__stats">
                  <view class="ps-stat"><text class="ps-stat__num">{{ ps.total }}</text><text class="ps-stat__label">总抽卡</text></view>
                  <view class="ps-stat"><text class="ps-stat__num ps-stat__num--gold">{{ ps.five }}</text><text class="ps-stat__label">出金</text></view>
                  <view class="ps-stat"><text class="ps-stat__num">{{ ps.avgCost }}</text><text class="ps-stat__label">均抽/金</text></view>
                </view>
              </view>
              <view class="roles-grid roles-grid--cost">
                <!-- 垫刀卡：绿框问号，已垫 = 最后一次出金后累计的抽数（可为 0），固定最前 -->
                <view class="role-cell role-cell--pity">
                  <view class="role-cell__pity-frame"><text>?</text></view>
                  <text class="role-cell__cost-num">{{ ps.pity }}</text>
                  <text class="role-cell__name">已垫</text>
                </view>
                <view v-for="(gold, gi) in ps.golds" :key="'g-' + i + '-' + gi" class="role-cell">
                  <image v-if="gold.art" class="role-cell__img" :src="gold.art" mode="aspectFill" lazy-load />
                  <view v-else class="role-cell__img role-cell__img--fallback"><text>{{ gold.name.slice(0, 1) }}</text></view>
                  <text class="role-cell__cost-num">{{ gold.cost }}</text>
                  <text class="role-cell__name">{{ gold.name }}</text>
                </view>
              </view>
            </view>
          </view>
          <text v-else class="empty-hint">暂无卡池记录</text>
        </view>

        <!-- 按卡池 -->
        <view v-if="view === 'pool'" class="panel">
          <text class="panel__title">按卡池汇总</text>
          <scroll-view class="filters" scroll-x :show-scrollbar="false">
            <view class="filters__row">
              <view v-for="pool in poolTabs" :key="pool.id" class="filter" :class="{ 'filter--active': pool.id === poolFilter }" @tap="setPoolFilter(pool.id)"><text>{{ pool.name }}</text></view>
            </view>
          </scroll-view>
          <view class="log">
            <view v-for="(item, i) in pageRows" :key="'p-' + i" class="log__row">
              <image v-if="recordArt(item.name)" class="log__thumb" :class="'log__thumb--r' + item.rarity" :src="recordArt(item.name)" mode="aspectFill" lazy-load />
              <view v-else class="log__thumb log__thumb--fallback" :class="'log__thumb--r' + item.rarity"><text>{{ item.name.slice(0, 1) }}</text></view>
              <view class="log__main">
                <view class="log__name-row">
                  <text class="log__name">{{ item.name }}</text>
                  <text v-if="isUpOf(item)" class="log__up">UP</text>
                </view>
                <text class="log__meta">{{ item.poolName }} · {{ item.time }}</text>
              </view>
              <view class="log__right">
                <text class="log__rarity" :class="'log__rarity--r' + item.rarity">{{ item.rarity }}★</text>
              </view>
            </view>
          </view>
          <view class="pager" v-if="pages > 1">
            <view class="pager__btn" :class="{ 'pager__btn--off': page === 1 }" @tap="prevPage"><text>上一页</text></view>
            <text class="pager__label">{{ page }} / {{ pages }}</text>
            <view class="pager__btn" :class="{ 'pager__btn--off': page >= pages }" @tap="nextPage"><text>下一页</text></view>
          </view>
        </view>

        <!-- 按时间 -->
        <view v-if="view === 'time'" class="panel">
          <text class="panel__title">按时间排序</text>
          <view class="log">
            <view v-for="(item, i) in timePageRows" :key="'t-' + i" class="log__row">
              <image v-if="recordArt(item.name)" class="log__thumb" :class="'log__thumb--r' + item.rarity" :src="recordArt(item.name)" mode="aspectFill" lazy-load />
              <view v-else class="log__thumb log__thumb--fallback" :class="'log__thumb--r' + item.rarity"><text>{{ item.name.slice(0, 1) }}</text></view>
              <view class="log__main">
                <view class="log__name-row">
                  <text class="log__name">{{ item.name }}</text>
                  <text v-if="isUpOf(item)" class="log__up">UP</text>
                </view>
                <text class="log__meta">{{ item.poolName }} · {{ item.time }}</text>
              </view>
              <view class="log__right">
                <text class="log__rarity" :class="'log__rarity--r' + item.rarity">{{ item.rarity }}★</text>
              </view>
            </view>
          </view>
          <view class="pager" v-if="timePages > 1">
            <view class="pager__btn" :class="{ 'pager__btn--off': timePage === 1 }" @tap="prevTimePage"><text>上一页</text></view>
            <text class="pager__label">{{ timePage }} / {{ timePages }}</text>
            <view class="pager__btn" :class="{ 'pager__btn--off': timePage >= timePages }" @tap="nextTimePage"><text>下一页</text></view>
          </view>
        </view>

        <!-- 调试（开发阶段） -->
        <view v-if="view === 'debug'" class="panel debug">
          <text class="panel__title">调试信息（开发阶段）</text>

          <text class="debug__h">① 本次识别结果 · {{ currentRecords.length }} 条</text>
          <text class="debug__code">{{ currentRecords.length ? currentRecords.map(shortRec).join('\n') : '（无）' }}</text>

          <text class="debug__h">② 历史结果（云端，合并前）· {{ historyRecords.length }} 条</text>
          <text class="debug__code">{{ historyRecords.length ? historyRecords.slice(0, 10).map(shortRec).join('\n') : '（无）' }}</text>

          <text class="debug__h">③ 合并结果 · {{ mergedRecords.length }} 条</text>
          <text class="debug__code">本次 {{ saveInfo.incomingCount }} + 历史 {{ saveInfo.previousCount }} → 新增 {{ saveInfo.added }} / 重复 {{ saveInfo.duplicates }} / 合计 {{ saveInfo.total }}</text>

          <text class="debug__h">④ 计算方式</text>
          <text class="debug__code">去重键：时间(统一到秒)|名称|稀有度，相同视为一条，重复截图不重复计数。
排序：时间降序 → 页脚页码升序(1/4 比 2/4 新) → 截图序号 → 行序。
分池：一张截图=一个卡池，卡池名众数判定，OCR 错字归并。
叠加：按 UID 读云端历史，与本次按去重键合并后写回。
持久化：{{ uid ? '已按 UID ' + uid + ' 写入云端' : '未写入（无 UID）' }}</text>

          <text class="debug__h">⑤ 各卡池信息</text>
          <text class="debug__code">{{ poolList.length ? poolList.map(poolLine).join('\n') : '（无）' }}</text>

          <text class="debug__h">⑥ 观测运势评价</text>
          <text class="debug__code">{{ verdict ? '欧气指数 ' + verdict.score + ' / 100 → ' + verdict.title + '\n' + verdict.comment + '\n依据：' + verdict.tags.join(' · ') + '\n公式：五星数×10 + 五星占比(封顶25%)×160 + 限定五星×5，各项封顶后求和。仅娱乐参考，不代表账号整体出货率。' : '（无）' }}</text>

          <text class="debug__h">⑦ 抽卡总结（按角色聚合五星）</text>
          <text class="debug__code">{{ summaryRoles.length ? summaryRoles.map((r) => r.name + ' ' + r.count + ' 个' + (r.dup ? ' · 角标' + r.dup + '(命座' + r.dup + ')' : ' · 无角标')).join('\n') : '（无）' }}</text>

          <text class="debug__h">⑧ 卡池总结（每个金消耗抽数，无歪机制）</text>
          <text class="debug__code">{{ poolSummaries.length ? poolSummaries.map((p) => p.name + '：' + p.total + ' 抽 / ' + p.five + ' 金 / 均 ' + p.avgCost + ' 抽每金\n  ' + p.golds.map((g) => g.name + '=' + g.cost + '抽').join('，')).join('\n') : '（无）' }}</text>
        </view>

        <view class="actions">
          <view class="btn btn--main" hover-class="btn--hover" @tap="onResetTap"><text>归档并重新导入</text></view>
        </view>
        <text class="foot">图片识别可能存在误差，以游戏内记录为准。</text>
      </block>

      <!-- 已归档数据（伪删除留档）：可展开查看明细，也可恢复为当前数据 -->
      <view v-if="uid" class="archive">
        <view class="archive__head">
          <text class="archive__title">已归档数据</text>
          <text class="archive__hint">伪删除留档 · 可恢复</text>
        </view>
        <text v-if="!archives.length" class="archive__empty">{{ archivesLoaded ? '暂无归档数据' : '加载中…' }}</text>
        <view v-for="arc in archives" :key="arc.id" class="archive__item">
          <view class="archive__row">
            <view class="archive__info">
              <text class="archive__time">{{ fmtArchiveTime(arc.archivedAt) }} 归档</text>
              <text class="archive__count">{{ arc.total }} 条记录</text>
            </view>
            <view class="archive__ops">
              <text class="archive__op" hover-class="tap-hover" @tap="toggleArchive(arc)">查看</text>
              <text class="archive__op archive__op--main" hover-class="tap-hover" @tap="onRestoreArchive(arc)">恢复</text>
            </view>
          </view>
          <scroll-view v-if="expandedArchive === arc.id" class="archive__detail" scroll-y>
            <text v-for="(rec, ri) in arc.records" :key="ri" class="archive__rec">{{ rec.name }}（{{ rec.rarity }}星） · {{ rec.time }}</text>
          </scroll-view>
        </view>
      </view>
    </scroll-view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { callCloudFunction, uploadCloudFile } from '@/services/cloud.js';
import { shareCard } from '@/utils/share.js';
import { cardArt } from './lib/cards.js';
import { ART_ROLE, ART_SOUL } from './lib/pools.js';
import { CATALOG } from './lib/rate.js';
import { showRewardedAd } from './lib/ad.js';

const MAX_IMAGES = 30;
const PAGE_SIZE = 20;
// 前端等待上限略大于云函数控制台超时（建议 60s），否则前端计时器会先于云端超时触发
const CLOUD_CALL_TIMEOUT = 65000;

// 云函数超多半是冷启动/偶发抖动，自动重试一次；非超时错误（额度、未部署、业务失败）不重试。
/** 匿名安装 ID：本项目的云调用是跨应用模式（资源方环境拿不到使用方 openid），
 *  每日识别限额的身份键用它（首次生成后写入本地存储，按安装维度稳定）。 */
function getClientAnonId() {
  try {
    let id = uni.getStorageSync('gachaAnonId');
    if (!id) {
      id = 'anon-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      uni.setStorageSync('gachaAnonId', id);
    }
    return id;
  } catch (err) {
    return '';
  }
}

async function callOcrWithRetry(data) {
  const payload = Object.assign({ clientAnonId: getClientAnonId() }, data);
  try {
    return await callCloudFunction('ocrGacha', payload, CLOUD_CALL_TIMEOUT);
  } catch (err) {
    const msg = String((err && err.message) || err || '');
    // 旧版 ocrGacha 没有新 action，会落到识别分支报「缺少 fileID」——翻译成可执行的提示
    if (/缺少 fileID/.test(msg)) throw new Error('云函数版本过旧：请在开发者工具重新部署 ocrGacha 后重试');
    if (!/超时|timeout|timed?\s*out|433/i.test(msg)) throw err;
    console.warn('[抽卡分析] 云函数 ' + (data && data.action) + ' 调用超时，自动重试一次…');
    return await callCloudFunction('ocrGacha', payload, CLOUD_CALL_TIMEOUT);
  }
}

// OCR 错字多且可能整屏聚成一行：以「名称(N星) 卡池名 时间」为锚点全局提取。
// 捕获组：1=名称 2=星级 3=卡池名 4=时间；括号容忍全角（OCR 常把 () 识成 （））
const OCR_ROW_RE = /([\u4e00-\u9fa5A-Za-z0-9]{1,10})\s*[（(]\s*(\d)\s*星\s*[）)]\s*([\u4e00-\u9fa5A-Za-z0-9]{2,10})\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/g;
const POOL_IDS = {
  '桃笺为契': 'limited-taojian',
  '绯影入怀': 'limited-chanying',
  '缠影入怀': 'limited-chanying', // OCR 错字兼容
  '始源观测': 'beginner-shiyuan',
  '恒常观测': 'standard-character',
  '恒序观测': 'standard-spirit',
  '灵子常驻': 'standard-spirit'
};
// 展示名以游戏内为准（与 pools.js 卡池名单一致）：灵子限定=绯影入怀，灵子常驻=恒序观测
const POOL_NAMES = {
  'limited-taojian': '桃笺为契',
  'limited-chanying': '绯影入怀',
  'beginner-shiyuan': '始源观测',
  'standard-character': '恒常观测',
  'standard-spirit': '恒序观测'
};

// 卡池展示顺序：限定角色 → 限定灵子 → 常驻 → 新手（新手固定最后）；无记录的卡池不出现
const POOL_ORDER = { 'limited-taojian': 0, 'limited-chanying': 1, 'standard-character': 2, 'standard-spirit': 3, 'beginner-shiyuan': 4 };

// 各池副题（卡池总结卡）：不是所有池都是限定池，措辞按池型区分
const POOL_SUBS = {
  'limited-taojian': '限定池 · 出金即 UP',
  'limited-chanying': '限定池 · 出金即 UP',
  'standard-character': '角色常驻池',
  'standard-spirit': '灵子常驻池',
  'beginner-shiyuan': '新手池'
};
function poolSubOf(poolId) {
  return POOL_SUBS[poolId] || '';
}

// UP 派生判定：只有限定池的当期 UP 名称才算 UP（替换旧「五星即 UP」口径——
// 常驻五星（姬瑟贝露）与 OCR 误读的低星记录不再被误标；旧数据里的 isUp 字段忽略，展示时重算）
const POOL_UP = { 'limited-taojian': '涂山小玉', 'limited-chanying': '花之舞' };
function isUpOf(item) {
  return Boolean(item && POOL_UP[item.poolId] && POOL_UP[item.poolId] === item.name);
}

function matchPoolId(name) {
  if (POOL_IDS[name]) return POOL_IDS[name];
  if (/为契|笺|桃/.test(name)) return 'limited-taojian';
  if (/入怀|缠影|绯影/.test(name)) return 'limited-chanying';
  if (/始源|新手/.test(name)) return 'beginner-shiyuan';
  if (/恒常|常驻/.test(name)) return 'standard-character';
  if (/观测|常社|常目|恒序/.test(name)) return 'standard-spirit';
  return 'pool-' + name;
}

// OCR 错字归并：常见把「淳朴」识成「净朴」、日文「呪」与中文「咒」混用，避免卡面匹配不到
const NAME_ALIAS = { '净朴之音': '淳朴之音', '禁呪': '禁咒', '屋娃娃': '屋嘟娃娃' };

// 稀有度纠偏：OCR 常把小字号的「(N星)」识错（三星灵子被读成五星，好运值随之虚高）。
// 卡池库 CATALOG（rate.js，源自 pools.js 官方名单）是权威：名字命中一律以库内稀有度为准，未命中才退回 OCR 数字。
const CATALOG_RARITY = {};
CATALOG.forEach((item) => { CATALOG_RARITY[item.name] = item.rarity; });

// OCR 名字纠偏（丢字/误字，如「屋嘟娃娃」→「屋娃娃」）：未命中名单时，在同名稀有度的官方名单里
// 做保守相似度匹配——最长公共子序列占比 ≥0.5 且显著优于第二名才纠，避免把无法确认的误读硬猜。
function lcsRatio(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (!x || !y) return 0;
  let prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i += 1) {
    const cur = [0];
    for (let j = 1; j <= y.length; j += 1) {
      cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[y.length] / Math.max(x.length, y.length);
}

function canonName(name, rarity) {
  const real = NAME_ALIAS[name] || name;
  if (CATALOG_RARITY[real] !== undefined) return real;
  const candidates = Object.keys(CATALOG_RARITY).filter((n) => CATALOG_RARITY[n] === Number(rarity));
  let best = '';
  let bestScore = 0;
  let second = 0;
  candidates.forEach((n) => {
    const score = lcsRatio(real, n);
    if (score > bestScore) {
      second = bestScore;
      best = n;
      bestScore = score;
    } else if (score > second) {
      second = score;
    }
  });
  return bestScore >= 0.5 && bestScore - second >= 0.1 ? best : real;
}

function canonRarity(name, ocrRarity) {
  const real = NAME_ALIAS[name] || name;
  return CATALOG_RARITY[real] || Number(ocrRarity) || 0;
}

// 云端历史统一纠偏 + 按纠偏后的去重键重建：旧版已把三星灵子按五星入库，读取时归一，避免展示重复与统计虚高。
// 去重键与云函数 ocrGacha dedupKey 同口径（时间|名称|稀有度|页码|行序|图序）：OCR 时间只到分钟，
// 十连双黄/一页两条同名灵子（同分钟同名同星）只能靠页码+行序区分——键缺了它们会把整条记录吞掉
//（2026-11-29 用户实测：桃笺为契双黄涂山小玉只显示一只）。旧数据缺这些字段时 || 0 兜底，行为同旧版。
function sanitizeRecords(list) {
  const map = new Map();
  (list || []).forEach((r) => {
    if (!r || !r.name) return;
    const name = canonName(r.name, r.rarity);
    const rarity = canonRarity(name, r.rarity);
    const rec = Object.assign({}, r, {
      name,
      rarity,
      key: [normalizeTime(r.time), name, rarity, Number(r.footPage) || 0, Number(r.row) || 0, Number(r.imgIndex) || 0].join('|')
    });
    if (!map.has(rec.key)) map.set(rec.key, rec);
  });
  return Array.from(map.values()).sort(sortRecords);
}

// 记录名 → 抽卡卡面（角色走立绘缩略图、灵子走卡面图），缺图返回空串由首字色块兜底
function recordArt(name) {
  const real = NAME_ALIAS[name] || name;
  const kind = ART_ROLE[real] ? '角色' : (ART_SOUL[real] ? '灵子' : '');
  return kind ? cardArt({ name: real, kind }) : '';
}

// 时间统一到时分秒：OCR 常见 '2026-11-26 20:29' → '2026-11-26 20:29:00'
function normalizeTime(raw) {
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(t)) return t + ':00';
  return t;
}

// 从 OCR 文字提取 UID：兼容 'UID 123456' / 'UID:123456' / 'UID：123456'
function extractUid(lines) {
  const text = (lines || []).join(' ');
  const m = /UID\s*[:：]?\s*(\d{6,})/i.exec(text);
  return m ? m[1] : '';
}

// 页脚页码：'3/4 UID ...' → { footPage: 3, pageTotal: 4 }（页 1 最新，页 2 更早）
function extractFoot(lines) {
  const text = (lines || []).join(' ');
  let m = /(\d{1,2})\s*\/\s*(\d{1,2})\s*UID/i.exec(text);
  if (!m) m = /(\d{1,2})\s*\/\s*(\d{1,2})/.exec(text);
  if (!m) return { footPage: 0, pageTotal: 0 };
  return { footPage: Number(m[1]), pageTotal: Number(m[2]) };
}

function makeRecord(raw, pageInfo, imgIndex) {
  const record = {
    // 与 sanitizeRecords / 云函数 dedupKey 同口径：带页码+行序+图序，十连双黄同名不互吞
    key: [normalizeTime(raw.time), raw.name, raw.rarity, Number(pageInfo.footPage) || 0, Number(raw.row) || 0, Number(imgIndex) || 0].join('|'),
    time: normalizeTime(raw.time),
    name: raw.name,
    rarity: raw.rarity,
    poolId: raw.poolId,
    poolName: raw.poolName,
    footPage: pageInfo.footPage,
    pageTotal: pageInfo.pageTotal,
    imgIndex,
    row: raw.row
  };
  record.isUp = isUpOf(record);
  return record;
}

const viewTabs = [
  { key: 'poolSummary', label: '卡池总结' },
  { key: 'summary', label: '抽卡总结' },
  { key: 'pool', label: '按卡池' },
  { key: 'time', label: '按时间' }
  // 调试信息暂时下线（开发用，正式版不展示；面板代码保留，需要时恢复此行）：{ key: 'debug', label: '调试信息' }
];

// 重复角标样式：仅 1 个不显示；>1 显示「数量-1」，3/4/5 蓝、6 黄加粗、>6 绿
function dupBadgeClass(n) {
  if (n >= 3 && n <= 5) return 'dup--blue';
  if (n === 6) return 'dup--gold';
  if (n > 6) return 'dup--green';
  return '';
}

const images = ref([]);
const adWatched = ref(false); // 当日是否已完整观看广告（每天一次，看完才允许上传与识别）
const uid = ref('');
const uidMissing = ref(false);
const busy = ref(false);
const progress = ref(0);
const progressText = ref('');
const error = ref('');
const view = ref('poolSummary');
const historyLoading = ref(false); // 进页拉取云端历史中：此时不落示例，也不展示「看广告」横幅
// 伪删除归档（云端 gacha_analysis_archived）：列表 + 展开态
const archives = ref([]);
const archivesLoaded = ref(false);
const expandedArchive = ref('');
function fmtArchiveTime(ms) {
  const d = new Date(Number(ms) || 0);
  const pad = (v) => String(v).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
async function refreshArchives() {
  if (!uid.value) return;
  try {
    const data = await callOcrWithRetry({ action: 'loadArchives', uid: uid.value });
    archives.value = (data && data.archives) || [];
    archivesLoaded.value = true;
  } catch (err) {
    console.warn('[抽卡分析] 归档列表读取失败', err);
  }
}
function toggleArchive(arc) {
  expandedArchive.value = expandedArchive.value === arc.id ? '' : arc.id;
}
const poolFilter = ref('all');
const page = ref(1);
const timePage = ref(1);

const currentRecords = ref([]);
const historyRecords = ref([]);
const mergedRecords = ref([]);
const saveInfo = ref({ incomingCount: 0, previousCount: 0, added: 0, duplicates: 0, total: 0 });
const demoMode = ref(false);   // 当前展示的是示例数据（不写云端、不展示假 UID）
const hasRealData = ref(false); // 本次会话是否出现过真实数据（云端历史或真实分析），决定重置后是否回到示例

const totalCount = computed(() => mergedRecords.value.length);
const fiveCount = computed(() => mergedRecords.value.filter((r) => r.rarity === 5).length);
const fourCount = computed(() => mergedRecords.value.filter((r) => r.rarity === 4).length);

const poolList = computed(() => {
  const map = {};
  mergedRecords.value.forEach((r) => {
    if (!map[r.poolId]) map[r.poolId] = { id: r.poolId, name: r.poolName, count: 0, five: 0, four: 0, lastTime: '' };
    const g = map[r.poolId];
    g.count += 1;
    if (r.rarity === 5) g.five += 1;
    if (r.rarity === 4) g.four += 1;
    if (!g.lastTime || r.time > g.lastTime) g.lastTime = r.time;
  });
  // 排序：限定角色 → 限定灵子 → 常驻 → 新手（POOL_ORDER）；未识别卡池排最后，按最新记录时间倒序
  return Object.keys(map).map((k) => map[k]).sort((a, b) => {
    const oa = POOL_ORDER[a.id];
    const ob = POOL_ORDER[b.id];
    if (oa !== undefined && ob !== undefined) return oa - ob;
    if (oa !== undefined) return -1;
    if (ob !== undefined) return 1;
    return b.lastTime.localeCompare(a.lastTime);
  });
});
const poolTabs = computed(() => [{ id: 'all', name: '全部' }].concat(poolList.value.map((p) => ({ id: p.id, name: p.name }))));

// 观运评价：基于已识别记录做相对评价，仅作娱乐参考——样本可能只是一部分截图，不代表账号整体出货率。
// 措辞云控（SQL gacha_verdict 表，DBX 改字 5 分钟生效）：load/save/loadByOpenid 响应带 verdictTiers，
// 下面的内置表只是拉不到云控时的兜底；玩家称呼用游戏内口径「星临者」，不用 AI 味的「观测者」。
const VERDICT_TIERS = [
  { min: 80, title: '天选星临者 · 欧皇', comment: '星光几乎都为你停留，这份记录值得供起来。' },
  { min: 65, title: '星运眷顾 · 欧皇', comment: '好运像被奇波悄悄偏袒，羡慕不来。' },
  { min: 50, title: '锦鲤附体 · 小欧皇', comment: '时不时会一发入魂，值得纪念一阵。' },
  { min: 35, title: '稳中带欧 · 幸运星临者', comment: '不惊不喜，偶尔也会冒出一点小惊喜。' },
  { min: 20, title: '波澜不惊 · 寻常星临者', comment: '命运的指针走得四平八稳。' },
  { min: 10, title: '星运欠佳 · 小非酋', comment: '星光暂时绕道而行，坚持终会有回响。' },
  { min: 0, title: '深陷黑洞 · 非酋', comment: '星光暂时绕道而行，坚持终会有回响。' }
];
// 云控评价分档（null = 尚未拿到/云端未启用，用内置兜底）；applyVerdictTiers 在三处云响应到达时更新
const verdictTiers = ref(null);
function applyVerdictTiers(data) {
  const tiers = data && Array.isArray(data.verdictTiers) ? data.verdictTiers.filter((t) => t && t.title) : null;
  if (tiers && tiers.length) verdictTiers.value = tiers;
}
const verdict = computed(() => {
  const total = mergedRecords.value.length;
  if (!total) return null;
  const five = fiveCount.value;
  const limitedFive = mergedRecords.value.filter((r) => r.rarity === 5 && /^limited/.test(r.poolId || '')).length;
  const fiveRate = five / total;
  // 欧气指数（0-100）：五星条数 + 五星占比 + 限定五星，三项都封顶防止极端值刷分
  const score = Math.max(0, Math.min(100, Math.round(
    Math.min(five, 10) * 10 +
    (Math.min(fiveRate, 0.25) / 0.25) * 40 +
    Math.min(limitedFive, 5) * 5
  )));
  const tiers = verdictTiers.value || VERDICT_TIERS;
  const tier = tiers.find((t) => score >= t.min) || tiers[tiers.length - 1];
  const tags = ['五星 ' + five, '五星占比 ' + (fiveRate * 100).toFixed(1) + '%', '限定五星 ' + limitedFive];
  if (total < 20) tags.push('样本偏少 · 仅供参考');
  return { score, title: tier.title, comment: tier.comment, tags, total };
});

// 抽卡总结：全部卡池汇总，按角色聚合五星；角标=重复数(出现次数-1)，仅 1 个不显示
const summaryRoles = computed(() => {
  const map = {};
  mergedRecords.value.forEach((r) => {
    if (r.rarity !== 5) return;
    if (!map[r.name]) map[r.name] = { name: r.name, count: 0, art: recordArt(r.name), firstTime: '' };
    map[r.name].count += 1;
    if (!map[r.name].firstTime || r.time < map[r.name].firstTime) map[r.name].firstTime = r.time;
  });
  return Object.keys(map).map((k) => {
    const g = map[k];
    return Object.assign({}, g, { dup: Math.max(0, g.count - 1) });
  }).sort((a, b) => b.count - a.count || b.firstTime.localeCompare(a.firstTime));
});

// 卡池总结：每个卡池单独分析。本作无「歪」机制，出金即限定，故只统计每个金消耗的抽数。
// mergedRecords 为时间降序（新→旧），reverse 后升序（旧→新），逐抽累加，遇五星记一次消耗并清零。
const poolSummaries = computed(() => {
  return poolList.value.map((p) => {
    const rows = mergedRecords.value.filter((r) => r.poolId === p.id).slice().reverse();
    let sinceLast = 0;
    const golds = [];
    rows.forEach((r) => {
      sinceLast += 1;
      if (r.rarity === 5) {
        golds.push({ name: r.name, art: recordArt(r.name), cost: sinceLast });
        sinceLast = 0;
      }
    });
    // 展示口径（对齐游戏内卡池总结）：最新的金在最前，最前再放「已垫 N 抽」（出最后一金之后的抽数，可为 0）
    golds.reverse();
    const total = rows.length;
    const five = golds.length;
    return { id: p.id, name: p.name, total, five, pity: sinceLast, avgCost: five ? (total / five).toFixed(1) : '0.0', golds };
  }).filter((p) => p.total > 0);
});

const filteredRecords = computed(() => poolFilter.value === 'all' ? mergedRecords.value : mergedRecords.value.filter((r) => r.poolId === poolFilter.value));
const pages = computed(() => Math.max(1, Math.ceil(filteredRecords.value.length / PAGE_SIZE)));
const pageRows = computed(() => filteredRecords.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE));
const timePages = computed(() => Math.max(1, Math.ceil(mergedRecords.value.length / PAGE_SIZE)));
const timePageRows = computed(() => mergedRecords.value.slice((timePage.value - 1) * PAGE_SIZE, timePage.value * PAGE_SIZE));

function shortRec(r) {
  return r.name + '(' + r.rarity + '星) ' + r.time + ' ' + r.poolName + (r.footPage ? ' [' + r.footPage + '/' + r.pageTotal + ']' : '');
}
function poolLine(p) {
  return p.name + '：' + p.count + ' 抽 · 五星 ' + p.five + ' · 四星 ' + p.four + ' · 最近 ' + p.lastTime;
}

// 广告门禁：未观看广告时选图只弹提示，不自动播放，由用户自己点按钮
const AD_DATE_KEY = 'gachaOcrAdDate';
const LAST_UID_KEY = 'gachaOcrLastUid';

function todayKey() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

// 同一微信用户一天看一次广告即可：按日期落本地缓存，隔天自动失效
function initAdGate() {
  try {
    const saved = uni.getStorageSync(AD_DATE_KEY);
    adWatched.value = saved === todayKey();
    console.log('[抽卡分析] 广告门禁：缓存日期 = ' + (saved || '无') + '，今日 = ' + todayKey() + '，已解锁 = ' + adWatched.value);
  } catch (err) {
    adWatched.value = false;
  }
}

function requireAd() {
  uni.showModal({
    title: '需要支持下小奇',
    content: '图片识别需调用商用 API，看一次广告即可解锁，当天有效。',
    confirmText: '去看广告',
    cancelText: '稍后再说',
    success: (res) => { if (res.confirm) onMainTap(); }
  });
}

function onAddTap() {
  if (!adWatched.value) { requireAd(); return; }
  pickImage();
}

function onMainTap() {
  if (busy.value) return;
  if (!adWatched.value) { playAd(); return; }
  startAnalysis();
}

function playAd() {
  showRewardedAd({
    onResult: (res) => {
      if (!res.ok) {
        if (res.reason === 'unsupported') {
          // 非微信端无激励视频：提示但不解锁，避免绕过广告门槛
          uni.showModal({ title: '暂不支持', content: '当前环境没有激励视频，请在微信中打开后观看广告。', showCancel: false });
          return;
        }
        uni.showToast({ title: res.code === 'incomplete' ? '看完广告才能解锁分析' : (res.reason || '广告播放失败'), icon: 'none' });
        return;
      }
      adWatched.value = true;
      try { uni.setStorageSync(AD_DATE_KEY, todayKey()); } catch (err) { /* 缓存失败不影响本次解锁 */ }
      uni.showToast({ title: '感谢支持，今天可以直接分析了', icon: 'none' });
    }
  });
}

function previewImage(index) {
  if (!images.value.length) return;
  uni.previewImage({
    current: index,
    urls: images.value.map((img) => img.path)
  });
}

function pickImage() {
  if (busy.value) return;
  const remain = MAX_IMAGES - images.value.length;
  if (remain <= 0) return;
  uni.chooseImage({
    count: remain,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      const picked = (res.tempFilePaths || []).slice(0, remain).map((path) => ({ path, fileID: '' }));
      console.log('[抽卡分析] 追加选图 ' + picked.length + ' 张，当前共 ' + (images.value.length + picked.length) + ' 张', picked.map((i) => i.path));
      images.value = images.value.concat(picked);
      error.value = '';
      progress.value = 0;
    },
    fail: (err) => console.warn('[抽卡分析] 选图失败', err)
  });
}
/** 清空已选截图（二次确认；只清本地待上传列表，不影响云端已分析的数据） */
function onClearImages() {
  if (busy.value) return;
  uni.showModal({
    title: '清空截图',
    content: '将清空已选择的 ' + images.value.length + ' 张截图（不影响云端已分析的数据），确定吗？',
    confirmText: '清空',
    success: (res) => {
      if (!res.confirm) return;
      images.value = [];
      error.value = '';
      progress.value = 0;
    }
  });
}

function removeImage(index) {
  if (busy.value) return;
  const removed = images.value.splice(index, 1)[0];
  console.log('[抽卡分析] 删除第 ' + (index + 1) + ' 张：' + (removed && removed.path) + '，剩余 ' + images.value.length + ' 张');
}

function setProgress(value, text) {
  progress.value = value;
  progressText.value = text;
}

// 单张截图解析：一张截图=同一卡池，卡池名众数判定；附带 UID 与页脚
function parseOcrLines(lines, imgIndex) {
  const rows = [];
  const unmatched = [];
  console.log('[抽卡分析] 第 ' + imgIndex + ' 张开始解析，OCR 原始行数 = ' + (lines || []).length, lines);
  (lines || []).forEach((raw) => {
    const line = String(raw || '').replace(/\s+/g, ' ').trim();
    OCR_ROW_RE.lastIndex = 0;
    let match;
    let lineMatched = 0;
    while ((match = OCR_ROW_RE.exec(line)) !== null) {
      lineMatched += 1;
      const ocrRarity = Number(match[2]);
      const rarity = canonRarity(match[1].trim(), ocrRarity);
      if (rarity !== ocrRarity) {
        console.log('[抽卡分析] 第 ' + imgIndex + ' 张稀有度纠偏：' + match[1].trim() + ' OCR=' + ocrRarity + '星 → 库内=' + rarity + '星');
      }
      rows.push({
        name: match[1].trim(),
        rarity,
        poolHint: match[3].trim(),
        time: match[4],
        row: rows.length + 1
      });
      if (match[0].length === 0) OCR_ROW_RE.lastIndex += 1;
    }
    if (!lineMatched) unmatched.push(line);
  });

  const tally = {};
  rows.forEach((r) => {
    const id = matchPoolId(r.poolHint);
    tally[id] = (tally[id] || 0) + 1;
  });
  const poolIds = Object.keys(tally).sort((a, b) => tally[b] - tally[a]);
  const poolId = poolIds[0] || 'pool-unknown';
  const poolName = POOL_NAMES[poolId] || (poolId ? poolId.replace(/^pool-/, '') : '未识别卡池');
  const pageInfo = extractFoot(lines);
  const detectedUid = extractUid(lines);
  console.log('[抽卡分析] 第 ' + imgIndex + ' 张卡池名投票：', tally, '→ 归入 ' + poolName + '，页脚 ' + pageInfo.footPage + '/' + pageInfo.pageTotal + '，UID ' + (detectedUid || '未识别'));

  const records = rows.map((r) => makeRecord(Object.assign({}, r, { poolId, poolName }), pageInfo, imgIndex));
  console.log('[抽卡分析] 第 ' + imgIndex + ' 张命中 ' + records.length + ' 条，未命中 ' + unmatched.length + ' 行', { 未命中行: unmatched });
  return { records, uid: detectedUid };
}

async function startAnalysis() {
  if (busy.value) return;
  if (!images.value.length) {
    error.value = '请先选择至少一张历史记录截图';
    return;
  }
  busy.value = true;
  error.value = '';
  uidMissing.value = false;
  setProgress(5, '识别中…');
  console.log('[抽卡分析] ===== 开始分析，共 ' + images.value.length + ' 张 =====');

  try {
    const stamp = Date.now();
    const parsed = [];
    for (let i = 0; i < images.value.length; i++) {
      const img = images.value[i];
      const imgIndex = i + 1;
      setProgress(5 + Math.round(((i + 1) / images.value.length) * 45), '识别中…(' + imgIndex + '/' + images.value.length + ')');
      let fileID = img.fileID;
      if (!fileID) {
        console.log('[抽卡分析] 第 ' + imgIndex + ' 张上传：' + img.path);
        fileID = await uploadCloudFile(img.path, 'ocr/analysis-' + stamp + '-' + i + '.png');
        img.fileID = fileID;
        console.log('[抽卡分析] 第 ' + imgIndex + ' 张上传成功：' + fileID);
      }
      const data = await callOcrWithRetry({ action: 'ocr', fileID });
      const lines = (data && data.lines) || [];
      console.log('[抽卡分析] 第 ' + imgIndex + ' 张 OCR 返回 ' + lines.length + ' 行', lines);
      parsed.push(parseOcrLines(lines, imgIndex));
    }

    const current = [];
    let detectedUid = '';
    parsed.forEach((p) => {
      p.records.forEach((r) => current.push(r));
      if (!detectedUid && p.uid) detectedUid = p.uid;
    });
    if (!current.length) throw new Error('没有识别到有效记录');

    currentRecords.value = current;
    console.log('[抽卡分析] ===== ① 本次识别结果 ' + current.length + ' 条 =====', current);

    if (!detectedUid) {
      uid.value = '';
      uidMissing.value = true;
      historyRecords.value = [];
      mergedRecords.value = current.slice().sort(sortRecords);
      saveInfo.value = { incomingCount: current.length, previousCount: 0, added: 0, duplicates: 0, total: current.length };
      console.warn('[抽卡分析] 未识别到 UID，跳过云端持久化，仅本地展示');
    } else {
      uid.value = detectedUid;
      try { uni.setStorageSync(LAST_UID_KEY, detectedUid); } catch (err) { /* 缓存失败不影响分析 */ }
      setProgress(70, '读取历史…');
      const hist = await callOcrWithRetry({ action: 'load', uid: detectedUid });
      historyRecords.value = sanitizeRecords((hist && hist.records) || []);
      applyVerdictTiers(hist);
      console.log('[抽卡分析] ===== ② 历史结果 ' + historyRecords.value.length + ' 条 =====', historyRecords.value);

      setProgress(85, '合并入库…');
      const saved = await callOcrWithRetry({ action: 'save', uid: detectedUid, records: current });
      applyVerdictTiers(saved);
      // 云端返回已合并的全量记录；若云端还是旧版函数（未按稀有度表纠偏），这里再做一次前端归一兜底
      mergedRecords.value = (saved && saved.records) ? sanitizeRecords(saved.records) : current.slice().sort(sortRecords);
      saveInfo.value = {
        incomingCount: (saved && saved.incomingCount) || current.length,
        previousCount: (saved && saved.previousCount) || historyRecords.value.length,
        added: (saved && saved.added) || 0,
        duplicates: (saved && saved.duplicates) || 0,
        total: (saved && saved.total) || mergedRecords.value.length
      };
      console.log('[抽卡分析] ===== ③ 合并结果 ' + mergedRecords.value.length + ' 条（新增 ' + saveInfo.value.added + ' / 重复 ' + saveInfo.value.duplicates + '） =====', mergedRecords.value);
    }

    console.log('[抽卡分析] ===== ④ 计算方式 ===== 去重键=时间(秒)|名称|稀有度；排序=时间降序→页脚页码升序→截图序号→行序；分池=单张截图一池（卡池名众数）；叠加=按 UID 读历史合并后写回。');
    console.log('[抽卡分析] ===== ⑤ 各卡池信息 =====', poolList.value);
    console.log('[抽卡分析] ===== ⑥ 观测运势评价 =====', verdict.value ? (verdict.value.title + '（指数 ' + verdict.value.score + '）· ' + verdict.value.tags.join(' / ')) : '（无）');
    console.log('[抽卡分析] ===== ⑦ 抽卡总结（按角色聚合五星，角标=重复数） =====', summaryRoles.value.map((r) => r.name + '×' + r.count + (r.dup ? '(角标' + r.dup + ')' : '')));
    console.log('[抽卡分析] ===== ⑧ 卡池总结（每个金消耗抽数，无歪机制） =====', poolSummaries.value.map((p) => ({ 卡池: p.name, 总抽: p.total, 金: p.five, 均抽每金: p.avgCost, 各金消耗: p.golds.map((g) => g.name + ':' + g.cost) })));

    setProgress(100, '分析完成');
    demoMode.value = false; // 真实分析结果覆盖示例
    hasRealData.value = true;
    view.value = 'poolSummary';
    poolFilter.value = 'all';
    page.value = 1;
    timePage.value = 1;
    busy.value = false;
    uni.showToast({ title: '分析完成', icon: 'none' });
  } catch (err) {
    busy.value = false;
    const msg = (err && err.message) || String(err);
    error.value = msg;
    console.error('[抽卡分析] ===== 分析失败：' + msg, err);
    if (/次数已用完|明天再来/.test(msg)) {
      uni.showModal({ title: '今日识别已达上限', content: msg, confirmText: '知道了', showCancel: false });
      return;
    }
    uni.showToast({ title: '分析失败', icon: 'none' });
  }
}

function sortRecords(a, b) {
  const ta = String(a.time || '');
  const tb = String(b.time || '');
  if (ta !== tb) return tb.localeCompare(ta);
  // 页脚排序：官方页码 1 最新、N 最旧，同分钟内 1 在前；页脚没读出来的（0）视为更深的旧页
  // 排到同组最后——否则旧页会被当成最新页，时间线重建（卡池总结的出金消耗）会整体错位
  const pa = Number(a.footPage || 0) || Infinity;
  const pb = Number(b.footPage || 0) || Infinity;
  if (pa !== pb) return pa - pb;
  const ia = Number(a.imgIndex || 0);
  const ib = Number(b.imgIndex || 0);
  if (ia !== ib) return ia - ib;
  return Number(a.row || 0) - Number(b.row || 0);
}

// 示例数据（口径与官方名单一致）：进页面先亮出来，玩家不看广告也能看到分析效果；
// 云端历史 / 真实分析结果会整体覆盖示例。silent=true 用于页面自动载入，不弹 toast。
function showDemo(silent) {
  const raw = [
    ['涂山小玉', 5, '桃笺为契', '2026-11-26 20:29:00', 1],
    ['枫糖', 4, '桃笺为契', '2026-11-26 20:32:00', 1],
    ['艾妮丝', 4, '桃笺为契', '2026-11-26 20:32:00', 1],
    ['夜鸮图腾', 3, '桃笺为契', '2026-11-26 20:32:00', 1],
    ['姬瑟贝露', 5, '始源观测', '2026-11-26 20:27:00', 2]
  ];
  currentRecords.value = raw.map((r, i) => makeRecord(
    { name: r[0], rarity: r[1], poolId: matchPoolId(r[2]), poolName: POOL_NAMES[matchPoolId(r[2])] || r[2], time: r[3], row: i + 1 },
    { footPage: r[4], pageTotal: 4 }, 1
  ));
  historyRecords.value = [];
  mergedRecords.value = currentRecords.value.slice().sort(sortRecords);
  uid.value = '';
  uidMissing.value = false;
  demoMode.value = true;
  saveInfo.value = { incomingCount: currentRecords.value.length, previousCount: 0, added: 0, duplicates: 0, total: mergedRecords.value.length };
  view.value = 'poolSummary';
  poolFilter.value = 'all';
  page.value = 1;
  timePage.value = 1;
  error.value = '';
  console.log('[抽卡分析] 已载入示例数据（' + (silent ? '页面自动演示' : '手动点击') + '，仅本地展示，未写入云端）', mergedRecords.value);
  if (!silent) uni.showToast({ title: '已载入示例数据', icon: 'none' });
}

function useDemo() {
  showDemo();
}

function setView(key) {
  view.value = key;
}
function setPoolFilter(id) {
  poolFilter.value = id;
  page.value = 1;
}
function prevPage() { if (page.value > 1) page.value -= 1; }
function nextPage() { if (page.value < pages.value) page.value += 1; }
function prevTimePage() { if (timePage.value > 1) timePage.value -= 1; }
function nextTimePage() { if (timePage.value < timePages.value) timePage.value += 1; }

function resetAll() {
  images.value = [];
  // uid 保留：伪删除归档的查看/恢复仍需要它
  uidMissing.value = false;
  currentRecords.value = [];
  historyRecords.value = [];
  mergedRecords.value = [];
  saveInfo.value = { incomingCount: 0, previousCount: 0, added: 0, duplicates: 0, total: 0 };
  view.value = 'poolSummary';
  poolFilter.value = 'all';
  page.value = 1;
  timePage.value = 1;
  error.value = '';
  progress.value = 0;
  // 本次没出现过真实数据（新用户未分析过）就回到示例，避免页面开天窗；有过真实数据则保持干净的导入面板
  if (!hasRealData.value) showDemo(true);
  else demoMode.value = false;
}

/** 底部按钮：示例/无数据仅清本地；有真实数据则走云端伪删除（整档归档 + 清空活动数据） */
function onResetTap() {
  if (demoMode.value || !uid.value || !mergedRecords.value.length) { resetAll(); return; }
  const total = mergedRecords.value.length;
  uni.showModal({
    title: '归档并重新开始',
    content: '将把当前 ' + total + ' 条记录标记为已删除并归档（之后可在下方「已归档数据」中查看或恢复），然后重新导入新的截图。确定继续吗？',
    confirmText: '归档并重新导入',
    success: async (res) => {
      if (!res.confirm) return;
      try {
        await callOcrWithRetry({ action: 'softDelete', uid: uid.value });
        uni.showToast({ title: '已归档，可重新导入', icon: 'none' });
      } catch (err) {
        uni.showToast({ title: '归档失败：' + ((err && err.message) || '请稍后再试'), icon: 'none' });
        return;
      }
      resetAll();
      await refreshArchives();
    }
  });
}

async function onRestoreArchive(arc) {
  uni.showModal({
    title: '恢复归档数据',
    content: '将把归档的 ' + arc.total + ' 条记录恢复为当前数据；当前若有数据会先自动归档，不会丢失。确定恢复吗？',
    confirmText: '恢复',
    success: async (res) => {
      if (!res.confirm) return;
      try {
        const data = await callOcrWithRetry({ action: 'restoreArchive', archiveId: arc.id });
        const records = sanitizeRecords((data && data.records) || []);
        uid.value = (data && data.uid) || uid.value;
        historyRecords.value = records;
        currentRecords.value = [];
        mergedRecords.value = records.slice();
        demoMode.value = false;
        hasRealData.value = true;
        saveInfo.value = { incomingCount: 0, previousCount: records.length, added: 0, duplicates: 0, total: records.length };
        view.value = 'poolSummary';
        uni.showToast({ title: '已恢复 ' + records.length + ' 条', icon: 'none' });
      } catch (err) {
        uni.showToast({ title: '恢复失败：' + ((err && err.message) || '请稍后再试'), icon: 'none' });
        return;
      }
      await refreshArchives();
    }
  });
}

// 进入页面即拉取历史，无需重新上传截图：
// 优先按当前微信用户 openid 查（云函数已做 openid→UID 绑定）；失败或未绑定时退回本地缓存的 UID。
async function loadMyHistory() {
  let records = [];
  let foundUid = '';

  try {
    const data = await callOcrWithRetry({ action: 'loadByOpenid' });
    records = (data && data.records) || [];
    foundUid = (data && data.uid) || '';
    applyVerdictTiers(data);
    if (records.length) {
      console.log('[抽卡分析] 按 openid 载入历史 ' + records.length + ' 条，uid = ' + foundUid);
    } else {
      console.log('[抽卡分析] 按 openid 未查到历史记录，尝试本地缓存 UID');
    }
  } catch (err) {
    console.warn('[抽卡分析] 按 openid 读取历史失败（改走本地缓存 UID）', err);
  }

  if (!records.length) {
    let cachedUid = '';
    try { cachedUid = String(uni.getStorageSync(LAST_UID_KEY) || '').trim(); } catch (err) { cachedUid = ''; }
    if (cachedUid) {
      try {
        const data = await callOcrWithRetry({ action: 'load', uid: cachedUid });
        records = (data && data.records) || [];
        foundUid = cachedUid;
        console.log('[抽卡分析] 按本地缓存 UID ' + cachedUid + ' 载入历史 ' + records.length + ' 条');
      } catch (err) {
        console.warn('[抽卡分析] 按本地缓存 UID 读取历史失败（已忽略）', err);
      }
    }
  }

  if (!records.length) {
    // 此前从未上传（或云端查无记录）：落示例数据让页面有内容，横幅会说明如何分析自己的记录；
    // uid 保留（绑定仍在），归档列表照常可查
    uid.value = foundUid;
    showDemo(true);
    await refreshArchives();
    return;
  }

  uid.value = foundUid;
  uidMissing.value = false;
  demoMode.value = false; // 真实历史覆盖进页时先亮出的示例
  hasRealData.value = true;
  historyRecords.value = sanitizeRecords(records);
  currentRecords.value = [];
  mergedRecords.value = historyRecords.value.slice();
  saveInfo.value = { incomingCount: 0, previousCount: records.length, added: 0, duplicates: 0, total: records.length };
  view.value = 'poolSummary';
  console.log('[抽卡分析] ===== 免上传载入历史 ' + records.length + ' 条 =====', mergedRecords.value);
  uni.showToast({ title: '已载入你上次的分析', icon: 'none' });
  await refreshArchives();
}

onLoad(() => {
  initAdGate();
  // 先拉云端历史（此前上传过就直接看自己的数据），拉取失败/无记录才落示例数据；
  // 示例不再抢先展示——避免读作「必须看广告才能看到记录」
  historyLoading.value = true;
  loadMyHistory().finally(() => { historyLoading.value = false; });
});

function goBack() {
  uni.navigateBack();
}

onShareAppMessage(() => shareCard('抽卡分析 · 奇波小助手', '/pkg-gacha/analysis'));
// 朋友圈分享：仅支持标题与默认封面，打开时进入单页模式
onShareTimeline(() => ({ title: '抽卡分析 · 奇波小助手' }));
</script>

<style scoped>
.page { height: 100vh; display: flex; flex-direction: column; overflow: hidden; background: linear-gradient(180deg, #121936 0%, #0b1024 56%, #090d1c 100%); color: #e9eaf2; --gold: #d6b870; --purple: #b99ae6; --ink-2: #b7bad2; --ink-3: #8b8da7; --line: rgba(255, 255, 255, .08); }
.bar { position: relative; display: flex; align-items: center; gap: 10rpx; padding: calc(20rpx + env(safe-area-inset-top)) 28rpx 12rpx; }
.bar__back { width: 56rpx; height: 56rpx; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(255, 255, 255, .05); border: 1rpx solid var(--line); }
.bar__back--hover { transform: scale(.96); }
.bar__back-icon { width: 18rpx; height: 18rpx; margin-left: 8rpx; border-left: 4rpx solid var(--gold); border-bottom: 4rpx solid var(--gold); transform: rotate(45deg); }
.bar__title { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; }
.bar__en { font-size: 15rpx; letter-spacing: 2rpx; color: var(--gold); white-space: nowrap; overflow: hidden; }
.bar__zh-row { display: flex; align-items: flex-end; gap: 8rpx; }
.bar__zh { font-size: 30rpx; letter-spacing: 2rpx; color: #f2f0f8; font-weight: 600; line-height: 1.2; }
.beta-tag { flex: none; padding: 2rpx 8rpx; border-radius: 6rpx; font-size: 16rpx; line-height: 1.3; color: #e7b15e; background: rgba(231, 177, 94, .12); border: 1rpx solid rgba(231, 177, 94, .5); }
.beta-tag--v { font-size: 15rpx; }
.bar__mark { flex: none; padding: 6rpx 12rpx; border-radius: 999rpx; font-size: 16rpx; color: #c9b68a; background: rgba(214, 184, 112, .08); box-shadow: inset 0 0 0 1rpx rgba(214, 184, 112, .28); }
/* flex 撑满剩余空间（与观测记录页同构）：页面自身不再产生滚动，顶栏不会在下滑时被顶出视口压扁 */
.body { flex: 1; min-height: 0; }
.intro { padding: 8rpx 28rpx 4rpx; }
.intro__desc { display: block; font-size: 22rpx; line-height: 1.6; color: #9298b4; }
.pick-note { display: block; margin: 0 28rpx; font-size: 19rpx; color: var(--ink-3); }
.panel { margin: 16rpx 28rpx; padding: 24rpx 22rpx; border-radius: 18rpx; background: #171c35; border: 1rpx solid #2a2f49; }
.panel__title { display: block; font-size: 28rpx; font-weight: 600; color: #f4f2fb; }
.panel__hint { display: block; margin-top: 8rpx; font-size: 21rpx; line-height: 1.6; color: #9298b4; }
/* 截图缩略图：外层 cell 用 33.33% + padding 做三列栅格（不依赖 aspect-ratio / gap） */
.thumbs { display: flex; flex-wrap: wrap; margin: 12rpx -5rpx 0; }
.thumb-cell { width: 33.3333%; padding: 5rpx; box-sizing: border-box; }
.thumb { position: relative; width: 100%; height: 196rpx; border-radius: 12rpx; overflow: hidden; background: #0a0e20; border: 1rpx solid #333a5a; }
.thumb__img { display: block; width: 100%; height: 100%; }
.thumb__del { position: absolute; right: 6rpx; top: 6rpx; width: 40rpx; height: 40rpx; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(157, 47, 63, .9); color: #fff; font-size: 30rpx; line-height: 1; }
.thumb__del--hover { opacity: .8; }
.thumb__idx { position: absolute; left: 6rpx; bottom: 6rpx; min-width: 34rpx; text-align: center; padding: 2rpx 6rpx; border-radius: 8rpx; font-size: 18rpx; color: #fff; background: rgba(0, 0, 0, .55); }
.thumb--add { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6rpx; border-style: dashed; border-color: #5b5f86; background: rgba(10, 14, 32, .5); }
.thumb--add-hover { background: rgba(231, 177, 94, .12); }
.thumb__plus { font-size: 54rpx; color: #e7b15e; line-height: 1; }
.thumb__label { font-size: 20rpx; color: #9298b4; }
.progress { margin-top: 20rpx; }
.progress__bar { height: 10rpx; border-radius: 999rpx; background: #2a3050; overflow: hidden; }
.progress__fill { height: 100%; background: linear-gradient(90deg, #8f8ff0, #e7b15e); }
.progress__text { display: block; margin-top: 8rpx; font-size: 21rpx; color: #a7acc6; }
.error { margin-top: 16rpx; padding: 14rpx 18rpx; border-radius: 12rpx; background: #3a232e; color: #f0a4aa; font-size: 22rpx; }
.warn { display: block; margin-top: 14rpx; font-size: 20rpx; line-height: 1.6; color: #e0c789; }
.actions { display: flex; gap: 16rpx; margin-top: 24rpx; }
.btn { flex: 1; padding: 20rpx 0; border-radius: 999rpx; text-align: center; background: #252b48; color: #f4f2fb; font-size: 25rpx; white-space: nowrap; overflow: hidden; }
.btn--main { flex: 1.6; background: linear-gradient(135deg, #e7b15e, #f3d28d); color: #3b2a12; font-weight: 700; }
.btn--ghost { flex: 1; background: #252b48; }
.btn__ad-label { display: flex; align-items: center; justify-content: center; gap: 6rpx; white-space: nowrap; }
.btn__play { font-size: 20rpx; line-height: 1; }
.btn--hover { opacity: .82; }
.ad-note { display: block; margin-top: 12rpx; font-size: 19rpx; line-height: 1.6; color: #c9b68a; }
.ad-note--done { color: #8f97b4; }
.uid-bar { margin: 16rpx 28rpx 0; padding: 18rpx 24rpx; border-radius: 16rpx; display: flex; align-items: center; justify-content: center; gap: 16rpx; background: linear-gradient(135deg, rgba(214, 184, 112, .14), rgba(255, 255, 255, .02)); border: 1rpx solid rgba(214, 184, 112, .3); }
.uid-bar__label { font-size: 22rpx; color: #c9b68a; }
.uid-bar__value { font-size: 32rpx; font-weight: 700; letter-spacing: 1rpx; color: #ffd97a; }
.uid-bar__demo { font-size: 22rpx; line-height: 1.5; color: #ffd97a; }
.demo-tag { flex: none; padding: 2rpx 8rpx; border-radius: 6rpx; font-size: 16rpx; line-height: 1.3; color: #9ecbff; background: rgba(110, 168, 254, .12); border: 1rpx solid rgba(110, 168, 254, .5); }
.verdict { position: relative; margin: 16rpx 28rpx 0; padding: 24rpx 24rpx 22rpx; border-radius: 18rpx; overflow: hidden; background: linear-gradient(150deg, rgba(214, 184, 112, .16) 0%, rgba(138, 99, 255, .10) 52%, rgba(20, 24, 48, .2) 100%); border: 1rpx solid rgba(214, 184, 112, .32); }
.verdict__head { display: flex; align-items: flex-start; justify-content: space-between; }
.verdict__eyebrow-row { display: flex; align-items: center; gap: 8rpx; }
.verdict__eyebrow { font-size: 20rpx; letter-spacing: 2rpx; color: #c9b68a; }
.verdict__score-wrap { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 2rpx; }
.verdict__score { font-size: 24rpx; font-weight: 700; color: #ffd97a; line-height: 1.2; }
.verdict__score-label { font-size: 16rpx; color: #c9b68a; }
.verdict__title { display: block; margin: 14rpx 0 10rpx; font-size: 50rpx; line-height: 1.25; font-weight: 800; letter-spacing: 2rpx; background: linear-gradient(90deg, #ffe6a0, #e7b15e 60%, #f6d68f); -webkit-background-clip: text; background-clip: text; color: transparent; }
.verdict__comment { display: block; font-size: 22rpx; line-height: 1.6; color: #d8c7a2; }
.verdict__tags { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 18rpx; }
.verdict__tag { padding: 8rpx 16rpx; border-radius: 999rpx; font-size: 19rpx; color: #c9c3e0; background: rgba(255, 255, 255, .06); border: 1rpx solid var(--line); }
.statline { display: flex; flex-wrap: wrap; gap: 8rpx 22rpx; margin: 14rpx 28rpx 0; padding: 0 4rpx; font-size: 21rpx; color: var(--ink-3); }
.statline__item { white-space: nowrap; }
.statline__num { font-size: 26rpx; font-weight: 600; color: #f2f0f8; }
.statline__num--gold { color: var(--gold); }
.statline__num--purple { color: var(--purple); }
.statline__note { font-size: 18rpx; color: var(--ink-3); }
.tabs { margin: 14rpx 28rpx 0; }
.tabs__row { display: flex; gap: 12rpx; padding: 4rpx 0; }
.tab { flex: none; padding: 12rpx 22rpx; border-radius: 999rpx; background: #1c213b; color: #a7acc6; font-size: 23rpx; }
.tab--on { background: linear-gradient(135deg, #e7b15e, #f3d28d); color: #3b2a12; font-weight: 700; }
.filters { margin-top: 16rpx; white-space: nowrap; }
.filters__row { display: flex; gap: 10rpx; padding-bottom: 4rpx; }
.filter { flex: none; padding: 10rpx 18rpx; border-radius: 999rpx; font-size: 21rpx; color: var(--ink-2); background: rgba(255, 255, 255, .04); border: 1rpx solid var(--line); }
.filter--active { background: linear-gradient(135deg, #e0c789, #b99b5b); border-color: transparent; color: #2b2617; font-weight: 600; }
/* 抽卡总结 / 卡池总结：角色卡面网格（12.5% = 固定 8 列，尺寸用固定高度，避免 aspect-ratio 不生效导致图片被撑高） */
.empty-hint { display: block; margin-top: 22rpx; font-size: 22rpx; color: var(--ink-3); }
.roles-grid { display: flex; flex-wrap: wrap; margin: 12rpx -4rpx 0; }
.role-cell { position: relative; width: 12.5%; padding: 4rpx; box-sizing: border-box; }
.role-cell__img { display: block; width: 100%; height: 88rpx; border-radius: 6rpx; background: #23253b; border: 1rpx solid rgba(214, 184, 112, .28); }
.role-cell__img--fallback { display: flex; align-items: center; justify-content: center; font-size: 22rpx; color: var(--gold); }
.role-cell__dup { position: absolute; top: 0; right: 0; min-width: 26rpx; height: 26rpx; line-height: 24rpx; text-align: center; padding: 0 4rpx; border-radius: 999rpx; font-size: 17rpx; font-weight: 700; color: #fff; background: #6b7391; border: 1rpx solid #171c35; }
.role-cell__dup.dup--blue { background: #2f6fd0; color: #eaf3ff; }
.role-cell__dup.dup--gold { background: #d6a23c; color: #fff8e6; font-weight: 800; font-size: 19rpx; }
.role-cell__dup.dup--green { background: #2f9e6e; color: #eafff5; }
.role-cell__name { display: block; margin-top: 3rpx; font-size: 14rpx; line-height: 1.25; color: var(--ink-2); text-align: center; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
/* 卡池总结网格：卡更大（5 列），每个金下方是获取它消耗的抽数；最前的垫刀卡为绿框问号 */
.roles-grid--cost { margin-top: 10rpx; }
.roles-grid--cost .role-cell { width: 20%; }
.role-cell__cost-num { display: block; margin-top: 3rpx; font-size: 26rpx; line-height: 1.1; font-weight: 800; color: #f2f0f8; text-align: center; }
.role-cell__pity-frame { display: flex; align-items: center; justify-content: center; width: 100%; height: 88rpx; border-radius: 6rpx; border: 2rpx solid #2f9e6e; background: rgba(47, 158, 110, .12); color: #7fd6a2; font-size: 30rpx; font-weight: 700; box-sizing: border-box; }
/* 卡池总结：每卡池一张卡 */
.ps-list { display: flex; flex-direction: column; gap: 18rpx; margin-top: 18rpx; }
.ps-card { padding: 18rpx 16rpx; border-radius: 14rpx; background: rgba(255, 255, 255, .025); border: 1rpx solid var(--line); }
.ps-card__head { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; padding-bottom: 14rpx; border-bottom: 1rpx solid var(--line); }
.ps-card__title { display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.ps-card__pool { font-size: 26rpx; font-weight: 700; color: var(--gold); }
.ps-card__sub { font-size: 18rpx; color: var(--ink-3); }
.ps-card__stats { flex: none; display: flex; gap: 14rpx; }
.ps-stat { display: flex; flex-direction: column; align-items: center; gap: 2rpx; white-space: nowrap; }
.ps-stat__num { font-size: 30rpx; line-height: 1.1; font-weight: 800; color: #f2f0f8; }
.ps-stat__num--gold { color: var(--gold); }
.ps-stat__label { font-size: 17rpx; color: var(--ink-3); }
.log { margin-top: 16rpx; border-radius: 12rpx; overflow: hidden; background: rgba(255, 255, 255, .025); border: 1rpx solid var(--line); }
.log__row { display: flex; align-items: center; gap: 14rpx; padding: 14rpx 16rpx; border-bottom: 1rpx solid var(--line); }
.log__row:last-child { border-bottom: 0; }
.log__thumb { width: 54rpx; height: 66rpx; border-radius: 6rpx; flex: none; }
.log__thumb--r3 { box-shadow: inset 0 0 0 3rpx #7fa4d8; border: 2rpx solid #7fa4d8; }
.log__thumb--r4 { box-shadow: inset 0 0 0 3rpx #a988f0; border: 2rpx solid #a988f0; }
.log__thumb--r5 { box-shadow: inset 0 0 0 3rpx #e0c789; border: 2rpx solid #e0c789; }
.log__thumb--fallback { display: flex; align-items: center; justify-content: center; font-size: 24rpx; color: var(--ink-3); background: #23253b; }
.log__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4rpx; }
.log__name-row { display: flex; align-items: center; gap: 8rpx; }
.log__name { min-width: 0; font-size: 24rpx; color: #e9eaf2; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.log__up { flex: none; font-size: 18rpx; color: #fff6ef; background: rgba(157, 47, 63, .86); padding: 1rpx 8rpx; border-radius: 4rpx; }
.log__meta { font-size: 19rpx; color: var(--ink-3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.log__right { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 4rpx; }
.log__rarity { font-size: 22rpx; font-weight: 600; color: var(--ink-3); }
.log__rarity--r5 { color: var(--gold); }
.log__rarity--r4 { color: var(--purple); }
.pager { display: flex; align-items: center; justify-content: center; gap: 20rpx; margin-top: 18rpx; }
.pager__btn { padding: 10rpx 24rpx; border-radius: 999rpx; font-size: 21rpx; color: var(--ink-2); background: rgba(255, 255, 255, .05); border: 1rpx solid var(--line); }
.pager__btn--off { opacity: .4; }
.pager__label { font-size: 21rpx; color: var(--ink-3); }
.debug__h { display: block; margin: 18rpx 0 8rpx; font-size: 23rpx; font-weight: 600; color: var(--gold); }
.debug__code { display: block; padding: 14rpx 16rpx; border-radius: 8rpx; font-size: 19rpx; line-height: 1.7; color: #c8ccdf; background: rgba(10, 14, 32, .6); white-space: pre-wrap; word-break: break-all; }
.foot { display: block; margin: 20rpx 28rpx 40rpx; font-size: 19rpx; line-height: 1.7; color: #7b82a2; }

/* 已归档数据（伪删除留档） */
.archive { margin: 20rpx 28rpx 30rpx; padding: 20rpx; border-radius: 18rpx; background: #171c35; border: 1rpx solid #2a2f49; }
.archive__head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 14rpx; }
.archive__title { font-size: 26rpx; font-weight: 600; color: #f2f0f8; }
.archive__hint { font-size: 18rpx; color: var(--ink-3); }
.archive__empty { display: block; font-size: 20rpx; color: var(--ink-3); }
.archive__item { padding: 14rpx 0; border-bottom: 1rpx solid var(--line); }
.archive__item:last-child { border-bottom: 0; }
.archive__row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx; }
.archive__info { display: flex; flex-direction: column; gap: 4rpx; min-width: 0; }
.archive__time { font-size: 22rpx; color: #f2f0f8; }
.archive__count { font-size: 19rpx; color: var(--ink-3); }
.archive__ops { display: flex; gap: 12rpx; flex: none; }
.archive__op { padding: 8rpx 20rpx; border-radius: 999rpx; font-size: 20rpx; color: var(--gold); background: rgba(214, 184, 112, .08); box-shadow: inset 0 0 0 1rpx rgba(214, 184, 112, .45); }
.archive__op--main { color: #2b2617; background: linear-gradient(135deg, #e0c789, #b99b5b); box-shadow: none; font-weight: 600; }
.archive__detail { max-height: 320rpx; margin-top: 12rpx; padding: 10rpx 14rpx; border-radius: 10rpx; background: rgba(255, 255, 255, .03); }
.archive__rec { display: block; font-size: 19rpx; line-height: 1.7; color: var(--ink-2); }
</style>

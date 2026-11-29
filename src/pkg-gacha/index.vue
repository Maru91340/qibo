<template>
  <view class="gacha" :style="{ '--accent': activePool.accent, '--soft': activePool.soft }">
    <view class="gacha__bg" />

    <view class="scene" :class="{ 'scene--poster': activePool.scene, 'scene--feature': soulFeature && !activePool.collage }" :style="activePool.tint ? { background: activePool.tint } : null">
      <image v-if="activePool.scene" class="scene__poster" :src="gachaAsset(activePool.scene)" mode="aspectFill" />
      <image v-if="!activePool.scene && activePool.cover && gachaAsset(activePool.cover.bg)" class="scene__backdrop" :src="gachaAsset(activePool.cover.bg)" mode="aspectFill" />
      <image v-if="heroArt && !activePool.collage" class="scene__hero scene__hero--soul" :src="gachaAsset(heroArt)" mode="aspectFit" />
      <image v-if="!activePool.scene && !soulFeature && gachaAsset(activePool.art)" class="scene__art" :class="{ 'scene__art--cover': activePool.artMode === 'cover' }" :src="gachaAsset(activePool.art)" :mode="activePool.artMode === 'cover' ? 'aspectFill' : 'aspectFit'" />
      <image v-if="!activePool.scene && gachaAsset(activePool.face)" class="scene__portrait" :src="gachaAsset(activePool.face)" mode="aspectFill" />
      <!-- 灵子常驻池（collage）：多张常驻五星白框拍立得拼贴，唤灵居中，外圈 far 虚化（对齐线上观测页） -->
      <view v-if="activePool.cover && activePool.cover.cards && (!soulFeature || activePool.collage)" class="scene__cover">
        <image v-for="(card, index) in activePool.cover.cards" :key="index" class="scene__card" :class="{ 'scene__card--far': card.far }" :src="gachaAsset(card.src)" mode="widthFix" :style="{ width: card.w * .72 + 'vw', left: parseFloat(activePool.cover.x || '44') + card.x * .72 + 'vw', top: parseFloat(activePool.cover.y || '49') + card.y * 1.4 + 'vh', transform: 'translate(-50%, -50%) rotate(' + card.r + 'deg)', zIndex: card.z || 1, opacity: card.o || 1 }" />
      </view>
      <view class="scene__veil" />
      <view v-if="!soulFeature" class="scene__theme">
        <text class="scene__theme-en">AZUR PROMILIA</text>
        <text class="scene__theme-title">{{ activePool.scene ? activePool.up : activePool.themeTitle }}</text>
        <text class="scene__theme-caption">✦ {{ activePool.scene ? activePool.theme : activePool.themeCaption }}</text>
      </view>
      <!-- 灵子池：左下角只留灵子名 + 定位徽记 + 五星，其余说明文字一律不显示 -->
      <!-- 灵子限定池：主卡放大铺屏，左下名牌保留（对齐线上 UP 池） -->
      <view v-if="soulFeature && !activePool.collage" class="feat">
        <text class="feat__name">{{ soulFeature.name }}</text>
        <view class="feat__row">
          <view class="feat__pill">
            <image class="feat__pill-icon" :src="gachaAsset('gacha-assets/attack-mastery.png')" mode="aspectFit" />
            <text class="feat__pill-text">{{ soulFeature.role }}</text>
          </view>
          <view class="feat__stars">
            <image v-for="star in 5" :key="star" class="feat__star" :src="gachaAsset('gacha-assets/element-attack.png')" mode="aspectFit" />
          </view>
        </view>
      </view>
    </view>
    <!-- 右侧信息栏：灵子池 / UP 角色池走线上观测页样式（池名 + 徽记 + 保底文案 + UP 池四星缩略），无 UP 角色池维持原样 -->
    <view v-if="hasPoolPanel" class="scene-info">
      <text class="scene-info__title">{{ activePool.name }}</text>
      <text class="scene-info__tag">{{ poolBadge }}</text>
      <!-- 硬保底行：全池统一「N 次观测必定获得」句式（N=池保底总抽数） -->
      <view class="pool-guarantee">
        <text class="pool-guarantee__num">{{ activePool.cap }}</text>
        <text class="pool-guarantee__text"> 次观测必定获得</text>
      </view>
      <view class="pool-guarantee">
        <text class="pool-guarantee__num">10</text>
        <text class="pool-guarantee__text"> 次观测必定获得四星及以上内容</text>
      </view>
      <text v-if="poolBoostText" class="pool-guarantee__extra">{{ poolBoostText }}</text>
      <view v-if="poolThumbs.length" class="pool-thumbs">
        <image v-for="thumb in poolThumbs" :key="thumb.name" class="pool-thumbs__item" :class="{ 'pool-thumbs__item--round': thumb.round }" :src="thumb.src" mode="aspectFill" />
      </view>
    </view>
    <view v-else-if="!soulFeature" class="scene-info">
      <text class="scene-info__overline">AZUR PROMILIA / OBSERVATION</text>
      <text class="scene-info__title">{{ activePool.name }}</text>
      <text class="scene-info__tag">✦ {{ activePool.type }} ✦</text>
      <view class="pool-guarantee">
        <text class="pool-guarantee__num">{{ activePool.cap }}</text>
        <text class="pool-guarantee__text"> 次观测必定获得</text>
      </view>
    </view>


    <!-- 顶部：标题 + 本日剩余 -->
    <view class="top">
      <view class="top__back" @tap="goHome"><view class="top__back-icon" /></view>
      <view class="top__brand">
        <text class="top__title">观测</text>
        <text class="top__sub">公测概率口径 · 本地模拟</text>
      </view>
      <view class="top__audio" :class="{ 'top__audio--on': audioPlaying, 'top__audio--muted': !audioOn }" hover-class="top__audio--hover" @tap="onAudioToggle">
        <text class="top__audio-disc">♫</text>
      </view>
      <view class="quota" :class="{ 'quota--low': remaining <= 30 }" @tap="onQuotaTap">
        <text class="quota__num">{{ remaining }}</text>
        <text class="quota__label">本日剩余</text>
      </view>
    </view>

    <!-- 卡池选择：外层负责定位，滚动容器负责滚动，底部渐隐只在内容溢出时出现 -->
    <view class="pools-box">
      <scroll-view class="pools" scroll-y :show-scrollbar="false" @scroll="onPoolsScroll">
        <view class="pools__grid">
          <view
            v-for="pool in pools"
            :key="pool.id"
            class="pool"
            :class="{ 'pool--active': pool.id === activeId, 'pool--limit': !!pool.limit }"
            :style="{ '--accent': pool.accent, '--soft': pool.soft }"
            hover-class="pool--hover"
            :hover-stay-time="80"
            @tap="selectPool(pool.id)"
          >
            <image v-if="coverOf(pool)" class="pool__cover" :src="coverOf(pool)" mode="aspectFill" />
            <view v-else class="pool__cover pool__cover--empty" :style="{ background: pool.soft }">
              <text class="pool__symbol">{{ pool.symbol }}</text>
            </view>
            <view class="pool__body">
            <view class="pool__row">
              <text class="pool__name">{{ pool.name }}</text>
              <text v-if="pool.limit" class="pool__tag pool__tag--limit">限{{ pool.limit }}抽</text>
              <text v-else-if="pool.up" class="pool__tag pool__tag--up">UP</text>
            </view>
            <text class="pool__type">{{ typeTail(pool.type) }}</text>
              <view class="pool__meta">
                <text>{{ pool.kind }} · 保底 {{ pool.cap }} 抽</text>
                <text class="pool__pity"><text class="pool__pity-num">{{ pityGap(pool) }}</text> 次观测必定获得</text>
              </view>
            </view>
          </view>
          <view class="pools__pad" />
        </view>
      </scroll-view>
      <view class="pools-box__fade" :class="{ 'pools-box__fade--on': poolsFade }" />
    </view>

    <!-- 底部操作 -->
    <view class="bar" :style="{ '--accent': activePool.accent }">
      <view v-if="remaining < 10 && quota.adUsed < AD_MAX" class="bar__quota">
        <text class="bar__ad" @tap="onWatchAd">看广告 +{{ AD_BONUS }} 次</text>
      </view>
      <view class="bar__actions">
        <!-- 始源观测（tenOnly）只开十连：单抽按钮不渲染，十连占满整行 -->
        <view
          v-if="!activePool.tenOnly"
          class="btn btn--ghost"
          :class="{ 'btn--disabled': !canDraw(1) }"
          hover-class="btn--hover"
          :hover-stay-time="80"
          @tap="draw(1)"
        >
          <image class="btn__mat" :src="materialIcon" mode="aspectFit" />
          <text class="btn__text">观测一次</text>
        </view>
        <view
          class="btn btn--main"
          :class="{ 'btn--disabled': !canDraw(10) }"
          hover-class="btn--hover"
          :hover-stay-time="80"
          @tap="draw(10)"
        >
          <image class="btn__mat" :src="materialIcon" mode="aspectFit" />
          <text v-if="discountPct" class="btn__cost">×{{ tenCost }}</text>
          <text class="btn__text">观测十次</text>
          <!-- 折扣提示：与按钮字不同色、字号小一档，读作「十连只需 8 个材料」 -->
          <text v-if="discountPct" class="btn__tag">-{{ discountPct }}%</text>
        </view>
      </view>
      <view class="bar__links">
        <text class="link" @tap="goHistory">观测记录</text>
        <text class="link__dot">·</text>
        <button class="link link--btn" open-type="share">分享</button>
        <text class="link__dot">·</text>
        <text class="link" @tap="onReport">生成分享图</text>
      </view>
      <text class="bar__mark" :class="{ 'bar__mark--light': soulFeature && !activePool.collage }">奇波小助手 · 抽卡模拟</text>
    </view>

    <!-- 抽卡结果：载入 → 翻牌 → 五星过场/召唤 → 再抽一次 -->
      <view v-if="stageOpen" class="stage" :style="{ '--accent': activePool.accent, '--soft': activePool.soft }">
        <view class="stage__bg" />

        <!-- 顶部：标题 + 本轮小结 -->
        <view class="head">
          <text class="head__en">FATE RESONANCE</text>
          <text class="head__zh">{{ headText }}</text>
        </view>
        <view class="rule" />

        <!-- 结果板块：单抽 = 一张大卡，十连 = 5 × 2 竖板 -->
        <view class="cards" :class="{ 'cards--solo': isSolo }" @tap="onSkip">
          <view
            v-for="(item, index) in batch"
            :key="index"
            class="slab"
            :class="[
              'slab--r' + item.rarity,
              item.kind === '角色' ? 'slab--char' : 'slab--soul',
              { 'slab--show': revealed[index], 'slab--featured': revealed[index] && isFeatured(item) }
            ]"
          >
            <view class="slab__pane">
              <view class="slab__back"><text class="slab__glyph">✦</text></view>
              <view class="slab__front">
                <image v-if="polaroidOf(item)" class="slab__polaroid" :src="polaroidOf(item)" mode="aspectFit" />
                <image v-else-if="artOf(item)" class="slab__art" :src="artOf(item)" mode="aspectFill" />
                <view v-else class="slab__fallback"><text>{{ item.name.slice(0, 1) }}</text></view>
                <view class="slab__scrim" :class="{ 'slab__scrim--lite': polaroidOf(item) }" />
                <view v-if="item.rarity === 5" class="slab__halo" />
              </view>
              <view class="slab__shine" />
            </view>

            <view v-if="item.rarity >= 5" class="slab__plate">
              <text class="slab__plate-name">{{ item.name }}</text>
              <text class="slab__plate-sub">{{ item.kind }} · {{ item.fiveGap }} 抽</text>
            </view>

            <view class="slab__bar">
              <view class="slab__stars">
                <text v-for="star in item.rarity" :key="star" class="slab__star">★</text>
              </view>
              <text class="slab__name">{{ item.name }}</text>
              <view class="slab__type-row">
                <image v-if="elemIcon(item)" class="slab__elem" :src="elemIcon(item)" mode="aspectFit" />
                <text class="slab__type">{{ typeLine(item) }}</text>
              </view>
            </view>
          </view>
        </view>

        <!-- 底部操作 -->
        <view class="footer">
          <text v-if="phase === 'flip'" class="footer__hint">点击空白处跳过动画</text>
          <text v-else class="footer__hint">{{ footerHint }}</text>
          <view class="footer__row">
            <view class="sbtn sbtn--ghost" hover-class="sbtn--hover" @tap="onBack">
              <text class="sbtn__text">返回卡池</text>
              <text class="sbtn__sub">BACK</text>
            </view>
            <view class="sbtn sbtn--main" :class="{ 'sbtn--off': phase !== 'done' }" hover-class="sbtn--hover" @tap="onAgain">
              <text class="sbtn__text">再抽一次</text>
              <text class="sbtn__sub">DRAW AGAIN</text>
            </view>
          </view>
          <view class="footer__quota">
            <text class="footer__quota-text">本日剩余 {{ remaining }} 抽</text>
            <text v-if="(remaining < 10 || remaining < costOf(lastCount)) && quota.adUsed < AD_MAX" class="footer__ad" @tap="onWatchAd">看广告+{{ AD_BONUS }}模拟次数 剩余{{ AD_MAX - quota.adUsed }}次</text>
          </view>
        </view>

        <!-- 载入层：卡池名单行文案单行居中，长名自动缩字号 -->
        <view v-if="phase === 'loading'" class="loading">
          <view class="load">
            <view class="load__ring"><view class="load__ring-in" /><text class="load__star">✦</text></view>
            <view class="load__track"><view class="load__bar" /></view>
            <text class="load__pool" :style="{ fontSize: loadingSize }">{{ activePool.name }} · 观测中</text>
            <text class="load__caption">循 星 观 测 中</text>
          </view>
        </view>

        <!-- 方形文字过场 -->
        <view v-if="phase === 'ritual'" class="ritual">
          <view class="ritual__frame ritual__frame--a" />
          <view class="ritual__frame ritual__frame--b" />
          <view class="ritual__frame ritual__frame--c" />
          <view class="ritual__core" />
          <text class="ritual__text" :style="ritualStyle">{{ ritualText }}</text>
        </view>

        <!-- 五星召唤 -->
        <view v-if="phase === 'summon' && summonItem" class="summon">
          <view class="summon__glow" />
          <view class="summon__rays" />
          <image v-if="summonArt(summonItem)" class="summon__art" :src="summonArt(summonItem)" mode="aspectFit" />
          <image v-if="summonArt(summonItem)" class="summon__portrait" :src="summonArt(summonItem)" mode="aspectFill" />
          <view class="summon__fade" />
          <view class="summon__info">
            <text class="summon__kicker">{{ summonItem.kind === '角色' ? 'CHARACTER' : 'SPIRIT' }} · FIVE STAR</text>
            <text class="summon__name">{{ summonItem.name }}</text>
            <text class="summon__stars">★★★★★</text>
            <view v-if="summonTraits.role || summonTraits.elements.length" class="summon__traits">
              <text v-if="summonTraits.role" class="summon__role">{{ summonTraits.role }}</text>
              <text v-if="summonTraits.role && summonTraits.elements.length" class="summon__dot">·</text>
              <view v-for="element in summonTraits.elements" :key="element.label" class="summon__trait">
                <image v-if="element.icon" class="summon__trait-icon" :src="element.icon" mode="aspectFit" />
                <text class="summon__trait-label">{{ element.label }}</text>
              </view>
            </view>
            <text class="summon__summary">{{ summonTraits.summary || '星光回应了这次观测，与你的相遇如约而至。' }}</text>
          </view>
          <view class="summon__confirm" hover-class="sbtn--hover" @tap="confirmSummon">
            <text class="summon__confirm-text">确 认</text>
            <text class="summon__confirm-sub">CONFIRM</text>
          </view>
        </view>

        <!-- 水印：五个界面共用（卡池页另有一处，记录页单独一处） -->
        <text class="mark" :class="{ 'mark--dark': phase === 'summon' || phase === 'ritual' }">奇波小助手 · 抽卡模拟</text>
      </view>

    <!-- 横屏恢复兜底按钮：广告关闭被打回竖屏时显示（onResize 检测） -->
    <view v-if="needLandscape" class="landscape-fix" @tap="restoreLandscape">
      <text class="landscape-fix__icon">⟳</text>
      <text class="landscape-fix__text">恢复横屏</text>
    </view>

    <!-- 分享图预览： canvas 出图后弹层展示，可保存到相册再转发 -->
    <view v-if="reportOpen" class="report">
      <view class="report__mask" @tap="closeReport" />
      <view class="report__body">
        <view class="report__modes">
          <view class="report__mode" :class="{ 'report__mode--on': reportMode === 'compact' }" hover-class="sbtn--hover" @tap="switchReportMode('compact')"><text>简洁视图</text></view>
          <view class="report__mode" :class="{ 'report__mode--on': reportMode === 'flow' }" hover-class="sbtn--hover" @tap="switchReportMode('flow')"><text>流水视图</text></view>
        </view>
        <image class="report__img" :src="reportPath" mode="aspectFit" show-menu-by-longpress />
        <text class="report__tip">长按图片可保存 · 本地模拟记录，不代表游戏真实概率</text>
        <view class="report__btns">
          <view class="report__btn" hover-class="sbtn--hover" @tap="closeReport"><text>关闭</text></view>
          <view class="report__btn report__btn--main" hover-class="sbtn--hover" @tap="saveReport">
            <text>{{ reportSaved ? '再存一次' : '保存到相册' }}</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 离屏画布：750×1000，分享图专用 -->
    <canvas type="2d" canvas-id="gachaReport" id="gachaReport" class="report-canvas" :style="{ height: reportH + 'px' }" />
  </view>
</template>

<script setup>
import { computed, ref, getCurrentInstance } from 'vue';
import { onHide, onLoad, onReady, onResize, onShareAppMessage, onShow, onUnload } from '@dcloudio/uni-app';
import { POOLS } from './lib/pools.js';
import { gachaAsset } from './lib/assets.js';
import { findPool, pityOf, rollOne } from './lib/rate.js';
import { cardArt, slabArt, soulPolaroidArt, summonArt, traitOf } from './lib/cards.js';
import { buildPoolSections, canvasToFile, computeReportHeight, flushCanvas, loadSectionImages, paintPoolReport, REPORT_W } from './lib/report.js';
import { AD_BONUS, AD_MAX, DAILY_FREE, addAdBonus, consumeQuota, loadQuota, loadStore, quotaRemaining, saveStore } from './lib/store.js';
import { showRewardedAd } from './lib/ad.js';
import { armAutoplayRetry, disposeAudio, isAudioOn, isBgmPlaying, onAudioState, playBgm, playSfx, toggleAudio } from './lib/audio.js';
import { fiveStarLine } from './lib/lines.js';

const pools = POOLS;
const activeId = ref(POOLS[0].id);
const store = ref(loadStore());
const quota = ref(loadQuota());
const batch = ref([]);
const stageOpen = ref(false);
const lastCount = ref(1);
const STEP = 260;
const phase = ref('loading');
const revealed = ref([]);
const cursor = ref(0);
const summonIndex = ref(-1);
const reportOpen = ref(false);
const reportPath = ref('');
const reportBusy = ref(false);
const reportSaved = ref(false);
const reportSections = ref([]);
const reportMode = ref('compact');
const reportH = ref(1334);
/** 页面是否在前台：记录页 emit 时本页仍在后台，画布不可用，须等 onShow 回前台再出图 */
const pageVisible = ref(true);
/** 是否有待出图意图：记录页点「观测报告」先记下，等页面回前台再画 */
let pendingReport = false;
let reportTimer = null;
const audioOn = ref(isAudioOn());
/** 是否真的在出声：顶栏图标的旋转动画只跟这个走 */
const audioPlaying = ref(isBgmPlaying());
let timer = null;
let ritualTimer = null;
let offAudioState = null;


const isSolo = computed(() => batch.value.length === 1);
const summonItem = computed(() => (summonIndex.value >= 0 ? batch.value[summonIndex.value] : null));
const summonTraits = computed(() => (summonItem.value ? traitOf(summonItem.value.name) : { role: '', elements: [], summary: '' }));
const counts = computed(() => {
  const five = batch.value.filter((item) => item.rarity === 5).length;
  const four = batch.value.filter((item) => item.rarity === 4).length;
  return { five, four };
});
const headText = computed(() => {
  const pool = activePool.value.name;
  return isSolo.value ? '观测结果 · ' + pool + ' · 单次' : '观测结果 · ' + pool + ' · 十次';
});
const footerHint = computed(() => {
  if (phase.value === 'loading') return '星光正在汇聚';
  if (phase.value === 'ritual') return '命运的红线正在显现';
  if (phase.value === 'summon') return '点击「确认」继续揭示';
  if (phase.value === 'done') return '本次五星 ' + counts.value.five + ' · 四星 ' + counts.value.four;
  return '逐张揭示中';
});
/** 五星过场台词：按抽到的角色取专属一句，进过场时单行展示。 */
const ritualText = computed(() => fiveStarLine(summonItem.value ? summonItem.value.name : ''));
/** 单行不换行：按字数压字号与字距，长句（如姬瑟贝露 24 字）也放得下。 */
const ritualStyle = computed(() => {
  const chars = Math.max(1, [...ritualText.value].length);
  const spacing = chars > 12 ? 2 : 4;
  const width = 640; // rpx：左右各留 55rpx
  const size = Math.floor((width - (chars - 1) * spacing) / chars);
  return { fontSize: Math.min(30, Math.max(17, size)) + 'rpx', letterSpacing: spacing + 'rpx', whiteSpace: 'nowrap' };
});
const loadingSize = computed(() => {
  // 单行不换行：按「池名 · 观测中」总字数把字号压进容器宽度（620rpx，字距 4rpx），
  // 6 字池名约 58rpx、8 字约 48rpx、更长继续缩，不会截字也不会折行。
  const chars = Math.max(1, ((activePool.value.name || '') + ' · 观测中').length);
  const size = Math.floor((620 - (chars - 1) * 4) / chars);
  return Math.min(60, Math.max(30, size)) + 'rpx';
});

/** 仅五星角色进入文字过场与召唤动画；三星/四星（无论角色还是灵子）、五星灵子都直接翻牌。 */
function isFeatured(item) {
  return !!item && item.rarity === 5 && item.kind === '角色';
}

function artOf(item) {
  return slabArt(item);
}

/** 灵子拍立得卡面：游戏原生白框卡片图，缺图时退回平铺卡面（模板 v-else-if 兜底）。 */
function polaroidOf(item) {
  return soulPolaroidArt(item);
}

/** 五星角色的主元素图标：只在有定位/元素数据时显示。 */
function elemIcon(item) {
  if (item.rarity !== 5) return '';
  const trait = traitOf(item.name);
  const first = trait.elements[0];
  return first ? first.icon : '';
}

function typeLine(item) {
  if (item.rarity === 5 && item.kind === '角色') {
    const trait = traitOf(item.name);
    const element = trait.elements[0] ? trait.elements[0].label : '';
    if (trait.role && element) return trait.role + ' · ' + element;
    if (trait.role) return trait.role;
    if (element) return element;
  }
  return item.kind;
}

function clearTimers() {
  if (timer) clearTimeout(timer);
  if (ritualTimer) clearTimeout(ritualTimer);
  if (reportTimer) clearTimeout(reportTimer);
  timer = null;
  ritualTimer = null;
  reportTimer = null;
}

/** 逐张揭示；碰到五星角色先播过场，确认后才继续。 */
function tick() {
  if (cursor.value >= batch.value.length) {
    phase.value = 'done';
    return;
  }
  const item = batch.value[cursor.value];
  if (isFeatured(item) && !revealed.value[cursor.value]) {
    summonIndex.value = cursor.value;
    phase.value = 'ritual';
    playSfx(5);
    ritualTimer = setTimeout(() => {
      phase.value = 'summon';
    }, 1500);
    return;
  }
  revealed.value[cursor.value] = true;
  playSfx(item.rarity === 5 ? 5 : item.rarity === 4 ? 4 : 3);
  cursor.value += 1;
  timer = setTimeout(tick, STEP);
}

/** 跳过：直接揭示普通卡，但每张五星角色仍要走召唤。 */
function onSkip() {
  if (phase.value !== 'flip') return;
  clearTimers();
  let top = 0;
  while (cursor.value < batch.value.length) {
    const item = batch.value[cursor.value];
    if (isFeatured(item) && !revealed.value[cursor.value]) break;
    revealed.value[cursor.value] = true;
    if (item.rarity > top) top = item.rarity;
    cursor.value += 1;
  }
  if (top) playSfx(top === 5 ? 5 : top === 4 ? 4 : 3);
  if (cursor.value >= batch.value.length) phase.value = 'done';
  else tick();
}

function confirmSummon() {
  if (summonIndex.value < 0) return;
  revealed.value[summonIndex.value] = true;
  cursor.value = summonIndex.value + 1;
  summonIndex.value = -1;
  phase.value = 'flip';
  timer = setTimeout(tick, 320);
}

function onBack() {
  clearTimers();
  closeStage();
}

function onAgain() {
  if (phase.value !== 'done') return;
  clearTimers();
  replayStage();
}

function startStage() {
  phase.value = 'loading';
  revealed.value = batch.value.map(() => false);
  cursor.value = 0;
  summonIndex.value = -1;
  clearTimers();
  timer = setTimeout(() => {
    phase.value = 'flip';
    timer = setTimeout(tick, 240);
  }, 780);
}

const activePool = computed(() => findPool(activeId.value));
/** 灵子池（绯影入怀 / 恒序观测）的大图展示信息：名字 + 定位 + 主卡图，来自 pools.js 的 feature。 */
const soulFeature = computed(() => activePool.value.feature || null);
const heroArt = computed(() => (soulFeature.value ? soulFeature.value.card : ''));
/** 灵子池与 UP 角色池右栏走线上观测页样式（池名 + 徽记 + 保底文案 + UP 池四星缩略），无 UP 角色池维持原 scene-info。 */
/** 类型尾段：'角色限定 · 弦定观测' → 弦定观测（卡池列表类型行与右栏徽记共用口径）。 */
function typeTail(type) {
  const text = String(type || '');
  return text.includes(' · ') ? text.split(' · ').pop() : text;
}
const isSoulPool = computed(() => activePool.value.kind === '灵子');
const hasPoolPanel = computed(() => isSoulPool.value || !!activePool.value.up);
/** 徽记取 type 尾段：'灵子限定 · 羁点观测' → 羁点观测，'角色限定 · 弦定观测' → 弦定观测，'灵子常驻' → 灵子常驻。 */
const poolBadge = computed(() => typeTail(activePool.value.type));
/** 「指定 XX 出现概率提升」按卡种措辞：角色池 / 灵子池。 */
const poolBoostText = computed(() => {
  if (!activePool.value.up) return '';
  return activePool.value.kind === '角色' ? '指定角色出现概率提升' : '指定灵子出现概率提升';
});
/** UP 池四星缩略（线上观测页样式）：角色走卡面图圆徽（cards.js 的 cardArt），灵子走白框拍立得；顺序即 upFour 名单，缺图自动剔除。 */
const poolThumbs = computed(() => (activePool.value.upFour || []).map((name) => ({
  name,
  round: activePool.value.kind === '角色',
  src: activePool.value.kind === '角色'
    ? cardArt({ kind: '角色', name })
    : soulPolaroidArt({ kind: '灵子', name })
})).filter((thumb) => thumb.src));
const remaining = computed(() => quotaRemaining(quota.value));
/** 十连消耗：默认 10；始源观测 tenCost=8（八折），按钮上同步显示 ×8 与 -20%。 */
const tenCost = computed(() => activePool.value.tenCost || 10);
/** 折扣百分比只由 tenCost 推出（8 → 20），改价不用再改文案。 */
const discountPct = computed(() => (tenCost.value < 10 ? Math.round((1 - tenCost.value / 10) * 100) : 0));
/** 本次抽取实际要扣的次数：只有十连受 tenCost 影响，单抽恒为 1。 */
function costOf(count) {
  return count === 10 ? tenCost.value : count;
}

// ── 卡池列表滚动渐隐：只有「内容溢出且还没滚到底」时才显示底部提示 ──
const poolsFade = ref(false);
let poolsOverflow = 0;
let poolsScrollTop = 0;

function measurePools() {
  const query = uni.createSelectorQuery();
  query.select('.pools').boundingClientRect();
  query.select('.pools__grid').boundingClientRect();
  query.exec((res) => {
    if (!res || !res[0] || !res[1]) return;
    poolsOverflow = res[1].height - res[0].height;
    poolsFade.value = poolsOverflow > 4 && poolsScrollTop < poolsOverflow - 6;
  });
}

function onPoolsScroll(event) {
  const detail = (event && event.detail) || {};
  poolsScrollTop = Math.max(0, Number(detail.scrollTop) || 0);
  poolsFade.value = poolsOverflow > 4 && poolsScrollTop < poolsOverflow - 6;
}
/** 召唤消耗材料：各池在 pools.js 里各自指定（限定金 / 灵子限定原图标 / 新手·常驻蓝），缺省退回旧图标。 */
const materialIcon = computed(() => gachaAsset(activePool.value.material || '/pkg-gacha/static/material-observ.png'));

onUnload(() => {
  clearTimers();
  pendingReport = false;
  uni.$off('gacha:open-report', onReport);
  if (offAudioState) offAudioState();
  offAudioState = null;
  disposeAudio();
});

onLoad((options) => {
  // 每次进入同步一次次数，跨 0 点会在这里自动重置
  quota.value = loadQuota();
  // 记录页「观测报告」按钮回到本页后直接出图
  uni.$on('gacha:open-report', onReport);
  // 进页面就试着起播；被自动播放策略拦下时，图标不会假装在播，等首次点击再接上
  audioOn.value = isAudioOn();
  audioPlaying.value = isBgmPlaying();
  offAudioState = onAudioState((next) => {
    audioPlaying.value = next;
  });
  playBgm();
  armAutoplayRetry();
  // 分享链接带卡池参数时直接定位到该池
  if (options && options.pool && POOLS.some((pool) => pool.id === options.pool)) {
    activeId.value = options.pool;
  }
});

// ── 横屏恢复：微信激励视频关闭后会把固定横屏页打回竖屏（社区已知 bug）──
// 三层兜底：①广告回调立即恢复 ②onShow 兜底 ③检测到竖屏时显示手动恢复按钮。
const needLandscape = ref(false);

/** 强制转回横屏：实现在 lib/orientation.js（wx.* 收敛到模块，check.mjs 页面规范；非微信端为空操作）。 */
import { restoreLandscape } from './lib/orientation.js';

onShow(() => {
  pageVisible.value = true;
  // 从广告/记录页/后台回到本页时都重新声明一次横屏
  restoreLandscape();
  // 回到前台重新尝试起播（切后台会暂停音频）
  if (isAudioOn()) playBgm();
  measurePools();
  // 记录页「观测报告」在返回前就发出了事件：此时才真正可画，重新排一次出图
  if (pendingReport) scheduleReport();
});

onHide(() => {
  pageVisible.value = false;
  if (reportTimer) {
    clearTimeout(reportTimer);
    reportTimer = null;
  }
  // 页面被切走时若还在生成，收掉 loading，避免回来时一直转
  if (reportBusy.value) {
    uni.hideLoading();
    reportBusy.value = false;
  }
});

/** 首帧渲染完再量一次：卡池卡片高度依赖横向媒体查询，量早了会误判溢出。 */
onReady(() => {
  measurePools();
});

onResize((res) => {
  // 页面尺寸变化（含旋转）：当前处于竖屏 → 显示手动恢复按钮兜底
  const size = (res && res.size) || {};
  const w = size.windowWidth || 0;
  const h = size.windowHeight || 0;
  if (w && h) needLandscape.value = h > w;
  measurePools();
});

function coverOf(pool) {
  // 优先单张缩略图；限定灵子池只有拼贴背景（cover.bg + 7 张卡）时先退到背景，拼贴在阶段 B 还原
  return gachaAsset(pool.thumb) || gachaAsset(pool.art) || gachaAsset(pool.cover && pool.cover.bg);
}

function pityGap(pool) {
  const gap = pityOf(store.value, pool).sinceFive;
  return Math.max(0, pool.cap - gap);
}

function selectPool(id) {
  if (id !== activeId.value) playSfx('switch');
  activeId.value = id;
  // 用户已产生交互，这里重试起播可绕过部分环境对首帧自动播放的限制
  playBgm();
}

function canDraw(count) {
  if (activePool.value.limit) {
    const total = store.value.pools[activePool.value.id].total;
    // 上限按「抽数」判定（新手池限 30 抽），与消耗打折无关
    if (total + count > activePool.value.limit) return false;
  }
  return remaining.value >= costOf(count);
}

function draw(count) {
  const pool = activePool.value;
  const cost = costOf(count);
  if (!canDraw(count)) {
    // 次数不足或新手池达上限：优先引导加次
    if (remaining.value < cost) onWatchAd();
    else uni.showToast({ title: '该卡池最多 ' + pool.limit + ' 抽', icon: 'none' });
    return;
  }
  const records = [];
  for (let i = 0; i < count; i += 1) {
    const record = rollOne(pool, store.value);
    if (!record) break;
    records.push(record);
  }
  if (!records.length) return;
  consumeQuota(quota.value, cost);
  saveStore(store.value);
  lastCount.value = records.length;
  batch.value = records;
  stageOpen.value = true;
  playSfx('draw');
  startStage();
}

/** 结果页关闭：重读存档与次数，刷新保底进度与剩余次数。 */
function closeStage() {
  stageOpen.value = false;
  store.value = loadStore();
  quota.value = loadQuota();
  batch.value = [];
}

/** 结果页「再抽一次」：沿用同一卡池与抽数重新抽取，次数不足时回到卡池页。 */
function replayStage() {
  const pool = activePool.value;
  const cost = costOf(lastCount.value);
  if (!canDraw(lastCount.value)) {
    closeStage();
    uni.showToast({ title: '本日次数不足，剩余 ' + remaining.value + ' 抽', icon: 'none' });
    return;
  }
  const records = [];
  for (let i = 0; i < lastCount.value; i += 1) {
    const record = rollOne(pool, store.value);
    if (!record) break;
    records.push(record);
  }
  if (!records.length) return;
  consumeQuota(quota.value, cost);
  saveStore(store.value);
  batch.value = records;
  playSfx('draw');
  startStage();
}

function onQuotaTap() {
  uni.showModal({
    title: '本日抽卡次数',
    content: '每天 0 点重置，免费 ' + DAILY_FREE + ' 抽；看一次广告 +' + AD_BONUS + ' 抽，每日最多 ' + AD_MAX + ' 次。当前剩余 ' + remaining.value + ' 抽。',
    showCancel: false,
    confirmText: '知道了'
  });
}

/** 音乐/音效共用一个开关（与设计稿口径一致）。 */
function onAudioToggle() {
  audioOn.value = toggleAudio();
  uni.showToast({ title: audioOn.value ? '背景音乐已开启' : '背景音乐已静音', icon: 'none' });
}

function onWatchAd() {
  if (quota.value.adUsed >= AD_MAX) {
    uni.showToast({ title: '今日加次已用完', icon: 'none' });
    return;
  }
  showRewardedAd({
    onResult: (res) => {
      // 广告关闭会把固定横屏页打回竖屏（微信 bug），无论成败先恢复横屏
      restoreLandscape();
      if (!res.ok) {
        if (res.reason === 'unsupported') {
          // 非微信端（H5 预览等）没有激励视频：退回测试加次弹框，方便验证次数逻辑
          confirmTestAdBonus();
          return;
        }
        // 中途关闭 / 无填充等：不发奖，只提示（本页广告的奖励是抽卡次数，「加次」措辞只在这里成立）
        uni.showToast({ title: res.code === 'incomplete' ? '看完广告才能获得加次' : res.reason, icon: 'none' });
        return;
      }
      // 完整观看：立即 +150
      grantAdBonus();
    }
  });
}

/** 发放广告加次：记账 + 顶栏/结果页状态刷新统一走这。 */
function grantAdBonus() {
  const result = addAdBonus(quota.value);
  if (!result.ok) {
    uni.showToast({ title: result.reason, icon: 'none' });
    return;
  }
  quota.value = result.quota;
  uni.showToast({ title: '+' + AD_BONUS + ' 次', icon: 'none' });
}

/** 仅非微信端使用的测试加次弹框（微信端已接激励视频，不再走此路径）。 */
function confirmTestAdBonus() {
  uni.showModal({
    title: '看广告增加次数',
    content: '当前环境没有激励视频（预览用）：确认后增加 ' + AD_BONUS + ' 次（今日剩余 ' + (AD_MAX - quota.value.adUsed) + ' 次机会）。',
    confirmText: '确认加次',
    success: (res) => {
      if (!res.confirm) return;
      grantAdBonus();
    }
  });
}

/** 返回首页；通过分享链接直接进入时也能离开抽卡板块。 */
function goHome() {
  uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/index/index' }) });
}

function goHistory() {
  uni.navigateTo({ url: '/pkg-gacha/history?pool=' + activeId.value });
}

/**
 * 出图入口。记录页点击「观测报告」时，事件是在本页还处于后台时发出的，
 * 此时 canvas 不在前台、draw 回调与导出都容易失败，所以不立刻画：
 * 先记下意图，等 onShow 回到前台后再统一出图。
 */
function onReport(payload) {
  // 记录页入口会把当前筛选的卡池带过来，保持报告范围与用户所在筛选一致
  if (payload && payload.pool && POOLS.some((pool) => pool.id === payload.pool)) activeId.value = payload.pool;
  pendingReport = true;
  // 后台态不排程，等 onShow 回到前台再画，否则定时器会在不可见页面里出图
  if (pageVisible.value) scheduleReport();
}

/** 延迟一拍再出图：让页面完成返回动画与画布重新上屏，避免后台态导出空白。 */
function scheduleReport() {
  if (reportTimer) clearTimeout(reportTimer);
  reportTimer = setTimeout(() => {
    reportTimer = null;
    if (!pendingReport) return;
    if (reportBusy.value) return;
    if (!pageVisible.value) return;
    pendingReport = false;
    generateReport();
  }, 180);
}

function generateReport() {
  // 卡池总结全量口径：全部有记录的卡池各一节（限定→常驻→新手），没有记录的卡池不出现
  const sections = buildPoolSections(store.value);
  if (!sections.length) {
    uni.showToast({ title: '还没有观测记录，先抽一次再生成', icon: 'none' });
    return;
  }
  reportSections.value = sections;
  reportMode.value = 'compact';
  reportBusy.value = true;
  uni.showLoading({ title: '生成中', mask: true });
  renderReport().catch(() => {
    uni.hideLoading();
    reportBusy.value = false;
    uni.showToast({ title: '当前环境无法出图，截屏记录页也可以', icon: 'none' });
  });
}

/** 按当前视图重绘分享图：切换视图/生成共用；画布高度随视图与内容动态计算。 */
async function renderReport() {
  console.log('[分享图] 渲染开始 · canvas 2d · 素材 v20261128c');
  const height = computeReportHeight(reportSections.value, reportMode.value);
  reportH.value = height;
  // 画布尺寸样式变化后等一拍再绘制，保证绘制表面与样式同步
  await new Promise((resolve) => setTimeout(resolve, 150));
  const images = await loadSectionImages(reportSections.value, reportMode.value);
  // #ifdef MP-WEIXIN
  await renderOnMp(height, images);
  // #endif
  // #ifndef MP-WEIXIN
  await renderOnLegacy(height, images);
  // #endif
}

/** MP：canvas 2d 节点渲染。2d 接口原生支持包内路径 drawImage 与渐变，
 *  解决旧版 canvas（canvas-id）包内图片加载失败与 createRadialGradient 缺失两处硬伤。 */
function renderOnMp(height, images) {
  return new Promise((resolve, reject) => {
    const query = uni.createSelectorQuery();
    query.select('#gachaReport').fields({ node: true, size: true }).exec((res) => {
      try {
        const info = (res && res[0]) || {};
        if (!info.node) { reject(new Error('canvas 节点获取失败')); return; }
        const node = info.node;
        const winInfo = (uni.getWindowInfo && uni.getWindowInfo()) || {};
        // 动态长图要控制像素边长：优先 2x 清晰度，最长边不超过 4096px，避免部分设备导出失败
        const dpr = Math.max(1, Math.min(winInfo.pixelRatio || 2, 2, 4096 / REPORT_W, 4096 / height));
        node.width = Math.round(REPORT_W * dpr);
        node.height = Math.round(height * dpr);
        const raw = node.getContext('2d');
        raw.scale(dpr, dpr);
        loadCanvas2dImages(node, images).then((canvasImages) => {
          paintPoolReport(adaptCtx2d(raw), REPORT_W, height, reportSections.value, reportMode.value, canvasImages, { dateText: dateTextToday() });
          // 2d drawImage 同步入栈，延迟一帧再导出，规避开发者工具渲染层尚未提交
          setTimeout(() => uni.canvasToTempFilePath({
          canvas: node,
          x: 0,
          y: 0,
          width: REPORT_W,
          height,
          destWidth: REPORT_W * dpr,
          destHeight: height * dpr,
          success: (res2) => {
            reportPath.value = res2.tempFilePath;
            reportSaved.value = false;
            reportOpen.value = true;
            uni.hideLoading();
            reportBusy.value = false;
            resolve();
          },
          fail: (err) => {
            uni.hideLoading();
            reportBusy.value = false;
            reject(err);
          }
        }), 32);
        }).catch((err) => {
          uni.hideLoading();
          reportBusy.value = false;
          reject(err);
        });
      } catch (err) {
        uni.hideLoading();
        reportBusy.value = false;
        reject(err);
      }
    });
  });
}

/** 路径图片 → canvas.createImage 对象。2d drawImage 不接受包内路径字符串，必须先创建 Image。 */
function loadCanvas2dImages(node, images) {
  const entries = Object.entries(images || {});
  return Promise.all(entries.map(([key, info]) => new Promise((resolve) => {
    if (!info || !info.path) { resolve([key, null]); return; }
    const image = node.createImage();
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve([key, value]);
    };
    const timer = setTimeout(() => finish(null), 5000);
    image.onload = () => finish({ path: image, width: image.naturalWidth || image.width || info.width || 1, height: image.naturalHeight || image.height || info.height || 1 });
    image.onerror = () => { console.warn('[分享图] createImage 失败:', info.path); finish(null); };
    image.src = info.path;
  }))).then((pairs) => Object.fromEntries(pairs));
}

/** 小程序 2d 原生上下文 → painter 所需的旧版风格接口适配层。 */
function adaptCtx2d(ctx) {
  const api = {
    setFillStyle: (v) => { ctx.fillStyle = v; },
    setStrokeStyle: (v) => { ctx.strokeStyle = v; },
    setLineWidth: (v) => { ctx.lineWidth = v; },
    setLineDash: (v) => { ctx.setLineDash(v); },
    fillRect: (x, y, w, h) => ctx.fillRect(x, y, w, h),
    fillText: (t, x, y) => ctx.fillText(t, x, y),
    measureText: (t) => ctx.measureText(t),
    drawImage: (p, x, y, w, h) => ctx.drawImage(p, x, y, w, h),
    beginPath: () => ctx.beginPath(),
    closePath: () => ctx.closePath(),
    moveTo: (x, y) => ctx.moveTo(x, y),
    lineTo: (x, y) => ctx.lineTo(x, y),
    arcTo: (a, b, c, d, r) => ctx.arcTo(a, b, c, d, r),
    fill: () => ctx.fill(),
    stroke: () => ctx.stroke(),
    clip: () => ctx.clip(),
    save: () => ctx.save(),
    restore: () => ctx.restore(),
    createLinearGradient: (x0, y0, x1, y1) => ctx.createLinearGradient(x0, y0, x1, y1),
    createRadialGradient: (x0, y0, r0, x1, y1, r1) => ctx.createRadialGradient(x0, y0, r0, x1, y1, r1),
    draw: () => {},
    setFontSize: () => {}
  };
  Object.defineProperty(api, 'textAlign', { set: (v) => { ctx.textAlign = v; }, get: () => ctx.textAlign });
  Object.defineProperty(api, 'font', { set: (v) => { ctx.font = v; }, get: () => ctx.font });
  return api;
}

/** H5 / 其他端：旧版 uni.createCanvasContext 链路。
 *  跨域立绘（tcb https）画入 H5 canvas 会污染画布 → 导出抛 SecurityError：
 *  先带全素材绘制，失败则剔除跨域图仅用本地素材重绘（金卡退首字色块），保证总能出图。 */
async function renderOnLegacy(height, images) {
  const run = async (imgMap) => {
    const ctx = uni.createCanvasContext('gachaReport');
    paintPoolReport(ctx, REPORT_W, height, reportSections.value, reportMode.value, imgMap, { dateText: dateTextToday() });
    await flushCanvas(ctx);
    return canvasToFile('gachaReport', 4000, height);
  };
  let path;
  try {
    path = await run(images);
  } catch (err) {
    const localOnly = {};
    Object.entries(images || {}).forEach(([key, val]) => {
      if (val && key.indexOf('https://') !== 0) localOnly[key] = val;
    });
    path = await run(localOnly);
  }
  reportPath.value = path;
  reportSaved.value = false;
  reportOpen.value = true;
  uni.hideLoading();
  reportBusy.value = false;
}

function dateTextToday() {
  const now = new Date();
  const pad = (v) => String(v).padStart(2, '0');
  return now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate());
}

function switchReportMode(mode) {
  if (reportBusy.value || reportMode.value === mode || !reportSections.value.length) return;
  reportMode.value = mode;
  reportBusy.value = true;
  uni.showLoading({ title: '生成中', mask: true });
  renderReport().catch(() => {
    uni.hideLoading();
    reportBusy.value = false;
    uni.showToast({ title: '当前环境无法出图，截屏记录页也可以', icon: 'none' });
  });
}

function closeReport() {
  reportOpen.value = false;
}

function saveReport() {
  if (!reportPath.value) return;
  // H5 没有「保存到相册」API：提示长按保存，避免按钮点了没反应
  if (typeof uni.saveImageToPhotosAlbum !== 'function') {
    uni.showToast({ title: '长按图片可保存', icon: 'none' });
    return;
  }
  uni.saveImageToPhotosAlbum({
    filePath: reportPath.value,
    success: () => {
      reportSaved.value = true;
      uni.showToast({ title: '已保存到相册', icon: 'none' });
    },
    fail: (error) => {
      const message = String((error && error.errMsg) || '');
      if (message.indexOf('auth') >= 0 || message.indexOf('authorize') >= 0) {
        uni.showModal({
          title: '需要相册权限',
          content: '保存分享图需要「保存到相册」权限，可在设置中开启后重试。',
          confirmText: '去设置',
          success: (res) => {
            if (res.confirm) uni.openSetting();
          }
        });
        return;
      }
      // PC 端「另存为」对话框被用户取消不算失败，静默返回（电脑端保存本来就要选目录填文件名）
      if (message.indexOf('cancel') >= 0) return;
      uni.showToast({ title: '保存失败，可长按图片保存', icon: 'none' });
    }
  });
}

onShareAppMessage(() => ({
  title: '奇波小助手--抽卡模拟｜星原观测，来试试手气',
  path: '/pkg-gacha/index?pool=' + activeId.value,
  imageUrl: gachaAsset('gacha-assets/share-icon.png') || undefined
}));
</script>

<style scoped>
.gacha {
  position: relative;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f7f4ee;
  color: #4a4550;
  overflow: hidden;
}
.gacha__bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(120% 60% at 20% 0%, #efe7f2 0%, rgba(239, 231, 242, 0) 60%),
    radial-gradient(100% 50% at 100% 10%, #e8eef4 0%, rgba(232, 238, 244, 0) 55%),
    linear-gradient(180deg, #fbf9f4 0%, #f7f4ee 100%);
}

.top {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 28rpx 32rpx 12rpx;
}
.top__brand { display: flex; flex-direction: column; }
.top__title {
  font-size: 44rpx;
  font-weight: 600;
  letter-spacing: 4rpx;
  color: #3f3a44;
}
.top__sub {
  margin-top: 8rpx;
  font-size: 22rpx;
  letter-spacing: 2rpx;
  color: #9a9189;
}
/* 音乐开关：BGM 与音效共用；开启时外圈描边旋转（与设计稿 disc-spin 同款） */
.top__audio {
  position: relative;
  width: 64rpx;
  height: 64rpx;
  margin-left: 20rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: #8a7f6d;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 4rpx 14rpx rgba(76, 67, 53, 0.12), inset 0 0 0 1rpx rgba(200, 188, 170, 0.7);
}
.top__audio--hover { transform: scale(0.94); }
.top__audio-disc { font-size: 28rpx; line-height: 1; opacity: 0.6; }
.top__audio::after {
  content: '';
  position: absolute;
  inset: 4rpx;
  border-radius: 50%;
  border: 2rpx solid transparent;
  border-top-color: #c9a15f;
  border-right-color: rgba(201, 161, 95, 0.5);
  opacity: 0;
}
.top__audio--on { color: #a47727; box-shadow: 0 4rpx 14rpx rgba(76, 67, 53, 0.16), inset 0 0 0 1rpx rgba(201, 161, 95, 0.55); }
.top__audio--on .top__audio-disc { opacity: 1; }
/* 已静音（或自动播放没起来）：图标保持静止，不做“正在播放”的旋转暗示 */
.top__audio--muted { opacity: 0.62; }
.top__audio--on::after { opacity: 1; animation: audio-spin 7.5s linear infinite; }
@keyframes audio-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .top__audio--on::after { animation-duration: 26s; }
}
.quota {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 132rpx;
  padding: 12rpx 18rpx;
  border-radius: 20rpx;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 6rpx 18rpx rgba(120, 100, 80, 0.12), inset 0 0 0 1rpx rgba(255, 255, 255, 0.9);
}
.quota--low { background: rgba(255, 243, 235, 0.95); }
.quota__num { font-size: 34rpx; font-weight: 700; color: #8a6a4f; line-height: 1.1; }
.quota__label { margin-top: 2rpx; font-size: 20rpx; color: #6c6459; letter-spacing: 1rpx; }

/* 卡池列表：外层给定位（底部渐隐要压在滚动容器上），内层只负责滚动 */
.pools-box {
  position: relative;
  flex: 1;
  min-height: 0;
}
.pools {
  position: relative;
  height: 100%;
  padding: 8rpx 24rpx 0;
  box-sizing: border-box;
}
.pools__pad { height: 24rpx; }
/* 滚动渐隐：只在内容溢出、且还没滚到底时出现（各端滚动条表现不一，用渐隐代替） */
.pools-box__fade {
  position: absolute;
  z-index: 2;
  left: 0;
  right: 0;
  bottom: 0;
  height: 48rpx;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
  background: linear-gradient(180deg, rgba(247, 244, 238, 0), rgba(247, 244, 238, 0.94));
}
.pools-box__fade--on { opacity: 1; }
.pool {
  position: relative;
  display: flex;
  align-items: center;
  gap: 20rpx;
  margin-bottom: 18rpx;
  padding: 16rpx;
  border-radius: 24rpx;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 6rpx 20rpx rgba(120, 100, 80, 0.08), inset 0 0 0 1rpx rgba(255, 255, 255, 0.7);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.pool--hover { transform: scale(0.99); }
.pool--active {
  background: #fffdf9;
  box-shadow: 0 10rpx 26rpx rgba(120, 100, 80, 0.16), inset 0 0 0 3rpx var(--accent);
}
.pool__cover {
  width: 116rpx;
  height: 148rpx;
  border-radius: 14rpx;
  flex: none;
  background: #eee7dc;
}
.pool__cover--empty { display: flex; align-items: center; justify-content: center; }
.pool__symbol { font-size: 46rpx; color: var(--accent); font-weight: 600; }
.pool__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.pool__row { display: flex; align-items: center; gap: 10rpx; }
.pool__name { font-size: 32rpx; font-weight: 600; color: #3f3a44; letter-spacing: 2rpx; }
.pool__tag {
  padding: 2rpx 10rpx;
  border-radius: 8rpx;
  font-size: 18rpx;
  color: #8d8378;
  background: rgba(140, 125, 105, 0.1);
}
.pool__tag--up { color: #fff; background: var(--accent); }
/* 新手池「限 30 抽」：横排单行 pill（原来竖排逐字太碎），与 UP 标同走行内排列 */
.pool__tag--limit {
  flex: none;
  display: inline-flex;
  align-items: center;
  padding: 2rpx 10rpx;
  line-height: 1.3;
  white-space: nowrap;
  letter-spacing: 0.5rpx;
  color: #517467;
  background: rgba(100, 140, 129, 0.16);
  box-shadow: inset 0 0 0 1rpx rgba(100, 140, 129, 0.34);
}
.pool__type { font-size: 22rpx; color: #9a9189; letter-spacing: 1rpx; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.pool__meta { display: flex; align-items: center; gap: 14rpx; font-size: 21rpx; color: #a99a8b; }
.pool__pity { color: var(--accent); }

.bar {
  position: relative;
  /* 底部多留 8rpx：水印胶囊离底边更远一点，不再贴着屏幕边 */
  padding: 16rpx 28rpx calc(28rpx + env(safe-area-inset-bottom));
  background: rgba(255, 253, 249, 0.94);
  box-shadow: 0 -8rpx 26rpx rgba(120, 100, 80, 0.1);
}
.bar__quota {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14rpx;
  font-size: 21rpx;
  color: #6c6459;
  padding-bottom: 10rpx;
}
.bar__ad { color: #b8874a; text-decoration: underline; }
.bar__actions { display: flex; gap: 18rpx; }
.btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10rpx;
  height: 96rpx;
  border-radius: 22rpx;
  font-size: 30rpx;
  letter-spacing: 2rpx;
}
.btn--main {
  color: #fffdf8;
  background: linear-gradient(135deg, var(--accent) 0%, #8d7fa8 100%);
  box-shadow: 0 10rpx 22rpx rgba(120, 100, 130, 0.28);
}
.btn--ghost {
  color: #5c5560;
  background: #fffdf8;
  box-shadow: inset 0 0 0 2rpx rgba(140, 125, 145, 0.35);
}
.btn--hover { transform: translateY(2rpx); }
.btn--disabled { opacity: 0.45; }
.btn__mat { width: 44rpx; height: 44rpx; }
.btn__text { line-height: 1; }
/* 十连消耗（资料图标右侧的 ×8）：跟随按钮字色，压暗一档当次要信息 */
.btn__cost { font-size: 22rpx; line-height: 1; letter-spacing: 0; opacity: 0.72; }
/* 折扣标：与按钮字不同色（砖红底 + 米白字），字号再小一档 */
.btn__tag {
  padding: 5rpx 9rpx;
  border-radius: 8rpx;
  font-size: 19rpx;
  line-height: 1;
  letter-spacing: 0;
  color: #fff4e4;
  background: #a8392c;
}
.bar__links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  padding-top: 14rpx;
  font-size: 22rpx;
  color: #8d8378;
}
.link { padding: 4rpx 8rpx; }
/* 转发按钮：抹掉小程序 button 默认外观，和左右的文字链接保持一致 */
.link--btn {
  margin: 0;
  padding: 4rpx 8rpx;
  border: 0;
  border-radius: 0;
  background: transparent;
  font-size: 22rpx;
  line-height: 1.5;
  color: inherit;
  letter-spacing: inherit;
}
.link--btn::after { border: 0; }
.link__dot { color: #cdc3b8; }
/* 水印徽记：竖屏是浅棕胶囊（白底上不抢眼但不至于读不清） */
.bar__mark {
  display: flex;
  align-items: center;
  width: fit-content;
  margin: 14rpx auto 0;
  padding: 7rpx 16rpx;
  border-radius: 999rpx;
  font-size: 19rpx;
  line-height: 1;
  letter-spacing: 1rpx;
  color: #6b6055;
  background: rgba(92, 78, 64, 0.09);
}

/* ===== 抽卡结果层（自 src/components/gacha-stage 内联，避免占用主包） ===== */
.stage {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  flex-direction: column;
  background: #f3ede3;
  overflow: hidden;
}
.stage__bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(58% 42% at 12% 8%, #ffffff 0%, rgba(255, 255, 255, 0) 62%),
    radial-gradient(50% 46% at 92% 92%, #ffffff 0%, rgba(255, 255, 255, 0) 60%),
    radial-gradient(80% 70% at 50% 46%, #f8f3ea 0%, #efe7da 74%, #e7ddcd 100%);
}

/* 类名 .head 与 theme.css 的全局 .head 同名：这里显式清掉全局 margin/padding 尺寸 */
.head {
  position: relative;
  display: flex;
  align-items: baseline;
  gap: 16rpx;
  margin: 0;
  padding: calc(24rpx + env(safe-area-inset-top)) 40rpx 0;
}
.head__en {
  font-size: 34rpx;
  letter-spacing: 4rpx;
  color: #5a5860;
}
.head__zh {
  font-size: 21rpx;
  letter-spacing: 1rpx;
  color: #8d877f;
  flex: 1;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.rule {
  position: relative;
  margin: 16rpx 40rpx 0;
  height: 1rpx;
  background: linear-gradient(to right, #b9b2a6 0%, #cfc8bb 60%, rgba(207, 200, 187, 0) 100%);
}

.cards {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  justify-content: center;
  gap: 12rpx;
  padding: 16rpx 40rpx;
  box-sizing: border-box;
}
.cards--solo {
  flex-wrap: nowrap;
  align-items: center;
}

.slab {
  position: relative;
  width: 118rpx;
  height: 470rpx;
  border-radius: 10rpx;
  --h5: #b98b3a;
  --h4: #7c5aa6;
  --h3: #55708f;
}
.cards--solo .slab {
  width: 400rpx;
  height: 620rpx;
}
/* 底部铭牌配色对齐设计稿（hsla(--bh,--bs,30%,.9) → hsla(--bh,--bs,14%,.95) 实测叠加值）：
   三星（--bh:214）蓝 #295182 → #162c49，四星（268）紫 #512e78 → #381f52，五星（37）金 #83591a → #47310e */
.slab--r5 {
  --rarity: var(--h5);
  --rarity-soft: rgba(255, 224, 160, 0.22);
  --bar-top: rgba(122, 82, 24, 0.95);
  --bar-bot: rgba(71, 49, 14, 0.96);
  --bar-sheen: rgba(255, 219, 150, 0.14);
  --bar-line: rgba(255, 218, 156, 0.34);
  --bar-inner: rgba(255, 232, 184, 0.28);
  --bar-halo: rgba(255, 198, 100, 0.2);
  --bar-star: #fff3d8;
  --bar-star-glow: rgba(255, 206, 112, 0.9);
  --bar-kind: rgba(249, 237, 200, 0.92);
}
.slab--r4 {
  --rarity: var(--h4);
  --rarity-soft: rgba(214, 180, 255, 0.2);
  --bar-top: rgba(81, 46, 120, 0.94);
  --bar-bot: rgba(56, 31, 82, 0.96);
  --bar-sheen: rgba(208, 166, 255, 0.15);
  --bar-line: rgba(214, 180, 255, 0.26);
  --bar-inner: rgba(233, 208, 255, 0.22);
  --bar-halo: rgba(176, 124, 240, 0.16);
  --bar-star: #f4e9ff;
  --bar-star-glow: rgba(198, 152, 255, 0.85);
  --bar-kind: rgba(226, 200, 249, 0.9);
}
.slab--r3 {
  --rarity: var(--h3);
  --rarity-soft: rgba(178, 208, 240, 0.18);
  --bar-top: rgba(41, 81, 130, 0.94);
  --bar-bot: rgba(22, 44, 73, 0.96);
  --bar-sheen: rgba(150, 200, 255, 0.14);
  --bar-line: rgba(190, 218, 255, 0.24);
  --bar-inner: rgba(206, 228, 255, 0.22);
  --bar-halo: rgba(110, 160, 235, 0.14);
  --bar-star: #eaf4ff;
  --bar-star-glow: rgba(126, 170, 255, 0.8);
  --bar-kind: rgba(200, 226, 249, 0.88);
}

.slab__pane {
  position: absolute;
  inset: 0;
  border-radius: 10rpx;
  overflow: hidden;
  border: 1rpx solid rgba(255, 255, 255, 0.82);
  box-shadow: 0 12rpx 26rpx rgba(76, 67, 53, 0.15), 0 3rpx 8rpx rgba(76, 67, 53, 0.12);
  background: radial-gradient(120% 60% at 50% 0%, #3d5878 0%, #2b3f5c 52%, #223450 100%);
}
.slab__back {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.slab__glyph {
  font-size: 46rpx;
  color: #e8d5a8;
  opacity: 0.9;
}
.slab__front {
  position: absolute;
  inset: 0;
  opacity: 0;
  transform: scale(1.04);
  transition: opacity 0.45s ease, transform 0.55s cubic-bezier(0.2, 0.8, 0.2, 1);
  background: linear-gradient(170deg, var(--rarity-soft) 0%, rgba(255, 255, 255, 0) 60%);
}
.slab--show .slab__front {
  opacity: 1;
  transform: scale(1);
}
.slab__art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.slab--soul .slab__art {
  padding: 6rpx;
  box-sizing: border-box;
  background: linear-gradient(180deg, #fffefb 0%, #fdfaf3 52%, #f3ebdc 100%);
}
/* 灵子拍立得卡面：稀有度渐变竖底（蓝/紫/金），透明底拍立得图居中显示 */
.slab--soul.slab--r5 .slab__pane {
  background: linear-gradient(180deg, #fff4d8 0%, #ffe6ab 46%, #eccf88 100%);
}
.slab--soul.slab--r4 .slab__pane {
  background: linear-gradient(180deg, #f7eeff 0%, #e6d0f9 46%, #c9a9e4 100%);
}
.slab--soul.slab--r3 .slab__pane {
  background: linear-gradient(180deg, #f0f5fb 0%, #d3e0ef 46%, #a9c0dc 100%);
}
.slab__polaroid {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.slab__scrim--lite {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0) 58%, rgba(58, 48, 38, 0.2) 100%);
}
.slab__fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ad9e87;
  font-size: 52rpx;
  font-weight: 600;
  background: #efe7da;
}
.slab__scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.18) 0%, rgba(255, 255, 255, 0) 34%, rgba(30, 26, 40, 0.16) 66%, rgba(30, 26, 40, 0.55) 100%);
}
.slab__halo {
  position: absolute;
  inset: 0;
  background: radial-gradient(60% 40% at 50% 24%, rgba(255, 226, 160, 0.55) 0%, rgba(255, 226, 160, 0) 72%);
}
.slab__shine {
  position: absolute;
  top: -20%;
  bottom: -20%;
  width: 40rpx;
  left: -60rpx;
  background: linear-gradient(100deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.7) 50%, rgba(255, 255, 255, 0) 100%);
  opacity: 0;
}
.slab--show .slab__shine {
  animation: sweep 0.85s ease-out 0.16s 1 both;
}
@keyframes sweep {
  0% { opacity: 0; transform: translateX(0); }
  20% { opacity: 0.9; }
  100% { opacity: 0; transform: translateX(340rpx); }
}

.slab__plate {
  position: absolute;
  left: 0;
  right: 0;
  top: 14rpx;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  opacity: 0;
  transition: opacity 0.4s ease 0.5s;
}
.slab--show .slab__plate { opacity: 1; }
.slab__plate-name {
  font-size: 20rpx;
  letter-spacing: 1rpx;
  color: #403d49;
  text-shadow: 0 1rpx 0 rgba(255, 255, 255, 0.8), 0 0 10rpx rgba(255, 255, 255, 0.9);
  white-space: nowrap;
}
.slab__plate-sub {
  margin-top: 4rpx;
  font-size: 16rpx;
  letter-spacing: 1rpx;
  color: rgba(60, 58, 72, 0.72);
  white-space: nowrap;
}
.cards--solo .slab__plate-name { font-size: 34rpx; }
.cards--solo .slab__plate-sub { font-size: 22rpx; }

.slab__bar {
  position: absolute;
  left: 6rpx;
  right: 6rpx;
  bottom: 8rpx;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rpx;
  padding: 8rpx 4rpx;
  border-radius: 12rpx;
  background:
    radial-gradient(120% 78% at 50% 0%, var(--bar-sheen) 0%, rgba(255, 255, 255, 0) 72%),
    linear-gradient(180deg, var(--bar-top) 0%, var(--bar-bot) 100%);
  border: 1rpx solid var(--bar-line);
  box-shadow: 0 7rpx 16rpx rgba(20, 24, 40, 0.28), 0 0 16rpx var(--bar-halo), inset 0 1rpx 0 var(--bar-inner);
  opacity: 0;
  transform: translateY(12rpx);
  transition: opacity 0.4s ease 0.42s, transform 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.42s;
}
.slab--show .slab__bar {
  opacity: 1;
  transform: none;
}
.cards--solo .slab__bar {
  left: 24rpx;
  right: 24rpx;
  bottom: 24rpx;
  gap: 6rpx;
  padding: 16rpx;
  border-radius: 18rpx;
}
.slab__stars {
  display: flex;
  gap: 2rpx;
  color: var(--bar-star);
  font-size: 16rpx;
  line-height: 1;
  text-shadow: 0 0 6rpx var(--bar-star-glow), 0 0 2rpx rgba(255, 255, 255, 0.85);
}
.cards--solo .slab__stars { font-size: 26rpx; gap: 4rpx; }
.slab__name {
  max-width: 100%;
  font-size: 18rpx;
  font-weight: 600;
  color: #f5f7fc;
  letter-spacing: 1rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cards--solo .slab__name { font-size: 32rpx; }
.slab--r5 .slab__name { text-shadow: 0 0 10rpx rgba(255, 210, 130, 0.5); }
.slab__type-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3rpx;
  max-width: 100%;
  padding: 0 2rpx;
}
.slab__elem {
  width: 16rpx;
  height: 16rpx;
  flex: none;
}
.cards--solo .slab__elem {
  width: 24rpx;
  height: 24rpx;
}
.slab__type {
  max-width: 100%;
  font-size: 15rpx;
  color: var(--bar-kind);
  letter-spacing: 1rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cards--solo .slab__type { font-size: 22rpx; }

.footer {
  position: relative;
  /* 底部留出 52rpx：给「本日剩余 n 抽」与下方水印之间留空，避免叠字 */
  padding: 0 40rpx calc(52rpx + env(safe-area-inset-bottom));
}
.footer__hint {
  display: block;
  padding-bottom: 12rpx;
  text-align: center;
  font-size: 20rpx;
  letter-spacing: 2rpx;
  color: #a49d90;
}
.footer__row {
  display: flex;
  gap: 18rpx;
}
.footer__quota {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  padding-top: 12rpx;
}
.footer__quota-text { font-size: 20rpx; color: #9a9189; letter-spacing: 1rpx; }
.footer__ad {
  font-size: 20rpx;
  color: #b8874a;
  text-decoration: underline;
}
.sbtn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2rpx;
  height: 92rpx;
  border-radius: 999rpx;
  transition: transform 0.15s ease;
}
.sbtn--hover { transform: translateY(2rpx); }
.sbtn--main {
  color: #f7f3ea;
  background: linear-gradient(180deg, #4e4c55 0%, #37363e 100%);
  box-shadow: 0 10rpx 22rpx rgba(44, 42, 50, 0.3);
}
.sbtn--ghost {
  color: #5c5560;
  background: rgba(255, 253, 249, 0.92);
  box-shadow: inset 0 0 0 2rpx rgba(180, 170, 155, 0.6);
}
.sbtn--off { opacity: 0.45; }
.sbtn__text { font-size: 28rpx; letter-spacing: 3rpx; }
.sbtn__sub { font-size: 16rpx; letter-spacing: 2rpx; opacity: 0.5; }

/* ===== 载入层 ===== */
.loading {
  position: fixed;
  inset: 0;
  z-index: 96;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(58% 58% at 50% 46%, rgba(255, 254, 250, 0.96) 0%, rgba(244, 238, 228, 0.92) 58%, rgba(232, 223, 210, 0.9) 100%);
}
.load {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18rpx;
}
.load__ring {
  position: relative;
  width: 220rpx;
  height: 220rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
.load__ring-in {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2rpx solid rgba(136, 115, 156, 0.55);
  border-top-color: rgba(0, 0, 0, 0);
  animation: load-spin 2s linear infinite;
}
.load__ring::after {
  content: '';
  position: absolute;
  inset: 40rpx;
  border-radius: 50%;
  border: 1rpx solid rgba(136, 115, 156, 0.3);
  border-right-color: rgba(0, 0, 0, 0);
  animation: load-spin 3.1s linear infinite reverse;
}
.load__star {
  font-size: 44rpx;
  color: var(--accent, #88739c);
  animation: load-pulse 1.9s ease-in-out infinite;
}
.load__track {
  width: 260rpx;
  height: 3rpx;
  border-radius: 3rpx;
  background: #e4dccd;
  overflow: hidden;
}
.load__bar {
  width: 42%;
  height: 100%;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, var(--accent, #88739c) 50%, rgba(255, 255, 255, 0) 100%);
  animation: load-slide 1.5s ease-in-out infinite;
}
.load__pool {
  max-width: 560rpx;
  text-align: center;
  line-height: 1.2;
  font-weight: 500;
  letter-spacing: 4rpx;
  color: #333d49;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: clip;
}
.load__caption {
  font-size: 18rpx;
  letter-spacing: 8rpx;
  color: #8f8678;
}
@keyframes load-spin { to { transform: rotate(360deg); } }
@keyframes load-pulse {
  0%, 100% { opacity: 0.35; transform: scale(0.92); }
  50% { opacity: 1; transform: scale(1.04); }
}
@keyframes load-slide {
  0% { transform: translateX(-110%); }
  100% { transform: translateX(340%); }
}

/* ===== 方形文字过场 ===== */
.ritual {
  position: fixed;
  inset: 0;
  z-index: 94;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(60% 55% at 50% 48%, #16203c 0%, #0b1226 58%, #05070f 100%);
}
.ritual__frame {
  position: absolute;
  border: 2rpx solid rgba(245, 217, 149, 0.45);
  box-shadow: 0 0 40rpx rgba(245, 217, 149, 0.18) inset;
}
.ritual__frame--a {
  width: 300rpx;
  height: 300rpx;
  animation: square-spin 8.5s linear infinite;
}
.ritual__frame--b {
  width: 400rpx;
  height: 400rpx;
  border-color: rgba(245, 217, 149, 0.3);
  animation: square-spin-rev 11s linear infinite;
}
.ritual__frame--c {
  width: 500rpx;
  height: 500rpx;
  border-color: rgba(245, 217, 149, 0.16);
  animation: square-spin 14s linear infinite;
}
.ritual__text {
  /* 绝对定位撑满左右 92%：uni 的 text 默认 inline-block，靠 max-width 收窄会把单行台词挤出屏 */
  position: absolute;
  left: 4%;
  right: 4%;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
  white-space: nowrap;
  text-align: center;
  line-height: 1.6;
  color: #f2e6c8;
  text-shadow: 0 0 20rpx rgba(245, 217, 149, 0.5);
  animation: ritual-in 0.9s ease both;
}
@keyframes square-spin {
  from { transform: rotate(0deg) scale(0.82); }
  to { transform: rotate(360deg) scale(1); }
}
@keyframes square-spin-rev {
  from { transform: rotate(0deg) scale(1); }
  to { transform: rotate(-360deg) scale(0.86); }
}
@keyframes ritual-in {
  from { opacity: 0; transform: translateY(12rpx); }
  to { opacity: 1; transform: none; }
}

/* ===== 五星召唤 ===== */
.summon {
  position: fixed;
  inset: 0;
  z-index: 95;
  overflow: hidden;
  background: radial-gradient(70% 55% at 50% 42%, #1a2547 0%, #0c1226 58%, #05070f 100%);
}
.summon__glow {
  position: absolute;
  left: 50%;
  top: 30%;
  width: 900rpx;
  height: 900rpx;
  margin-left: -450rpx;
  margin-top: -450rpx;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(246, 216, 148, 0.3) 0%, rgba(198, 139, 56, 0.12) 42%, rgba(0, 0, 0, 0) 70%);
}
.summon__rays {
  position: absolute;
  left: 50%;
  top: 32%;
  width: 1200rpx;
  height: 1200rpx;
  margin-left: -600rpx;
  margin-top: -600rpx;
  background: repeating-conic-gradient(from 10deg, rgba(255, 229, 161, 0.3) 0deg 1.2deg, rgba(255, 229, 161, 0) 1.2deg 18deg);
  animation: rays-spin 42s linear infinite;
  opacity: 0.5;
  mask-image: radial-gradient(circle at 50% 50%, #000 0%, rgba(0, 0, 0, 0) 62%);
  -webkit-mask-image: radial-gradient(circle at 50% 50%, #000 0%, rgba(0, 0, 0, 0) 62%);
}
.summon__art {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  width: 100%;
  height: 62%;
  animation: art-in 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.summon__fade {
  position: absolute;
  left: 0;
  right: 0;
  top: 36%;
  height: 32%;
  background: linear-gradient(180deg, rgba(5, 7, 15, 0) 0%, rgba(5, 7, 15, 0.55) 62%, #05070f 100%);
}
.summon__info {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(160rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  padding: 0 60rpx;
  animation: info-in 0.7s ease 0.24s both;
}
.summon__kicker {
  font-size: 18rpx;
  letter-spacing: 6rpx;
  color: rgba(245, 217, 149, 0.72);
}
.summon__name {
  font-size: 56rpx;
  font-weight: 600;
  letter-spacing: 6rpx;
  color: #fbf3dd;
  text-shadow: 0 4rpx 24rpx rgba(246, 216, 148, 0.4);
}
.summon__traits {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 6rpx 20rpx;
  border-radius: 999rpx;
  background: rgba(255, 244, 219, 0.1);
  border: 1rpx solid rgba(245, 217, 149, 0.3);
}
.summon__role {
  font-size: 22rpx;
  letter-spacing: 2rpx;
  color: #f4e3bd;
}
.summon__dot { color: rgba(245, 217, 149, 0.6); font-size: 22rpx; }
.summon__trait { display: flex; align-items: center; gap: 6rpx; }
.summon__trait-icon { width: 28rpx; height: 28rpx; }
.summon__trait-label { font-size: 22rpx; color: #f4e3bd; letter-spacing: 1rpx; }
.summon__summary {
  margin-top: 6rpx;
  max-width: 560rpx;
  text-align: center;
  font-size: 21rpx;
  line-height: 1.9;
  letter-spacing: 1rpx;
  color: rgba(236, 230, 216, 0.7);
}
.summon__confirm {
  position: absolute;
  left: 50%;
  bottom: calc(56rpx + env(safe-area-inset-bottom));
  width: 300rpx;
  margin-left: -150rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2rpx;
  padding: 16rpx 0;
  border-radius: 999rpx;
  background: linear-gradient(180deg, rgba(255, 244, 219, 0.96) 0%, rgba(240, 213, 156, 0.92) 100%);
  box-shadow: 0 12rpx 28rpx rgba(0, 0, 0, 0.4);
}
.summon__confirm-text {
  font-size: 26rpx;
  letter-spacing: 8rpx;
  color: #4a3413;
}
.summon__confirm-sub {
  font-size: 15rpx;
  letter-spacing: 4rpx;
  color: rgba(74, 52, 19, 0.55);
}
@keyframes rays-spin { to { transform: rotate(360deg); } }
@keyframes art-in {
  from { opacity: 0; transform: translateY(20rpx) scale(1.04); }
  to { opacity: 1; transform: none; }
}
@keyframes info-in {
  from { opacity: 0; transform: translateY(16rpx); }
  to { opacity: 1; transform: none; }
}

/* 水印徽记：原来是一行贴底的小字，被底部安全区（iPhone 横条）压掉一半且几乎看不见。
   改成右下角的胶囊徽记 —— 离底边有安全区 + 24rpx，底色自带对比，留白里也读得清。 */
.mark {
  position: absolute;
  right: calc(24rpx + env(safe-area-inset-right));
  bottom: calc(24rpx + env(safe-area-inset-bottom));
  z-index: 96;
  display: flex;
  align-items: center;
  padding: 8rpx 18rpx;
  border-radius: 999rpx;
  font-size: 20rpx;
  line-height: 1;
  letter-spacing: 1rpx;
  color: #fffaf1;
  background: rgba(38, 30, 24, 0.34);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.24);
  pointer-events: none;
}
/* 召唤页：右下角是「确认」按钮，水印临时挪到左下角 */
.summon ~ .mark {
  left: calc(24rpx + env(safe-area-inset-left));
  right: auto;
}
/* 深底（方形文字过场）上换成浅色胶囊，避免深色胶囊糊进背景 */
.mark--dark {
  color: #fff8ea;
  background: rgba(255, 255, 255, 0.16);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.32);
}

/* 分享图：离屏画布 + 预览弹层
   注意三点：
   1) 不能 opacity:0 —— 旧版 canvas（canvas-id）在完全透明时部分基础库不绘制，导出空白；
   2) 不能放在横屏可视区内 —— 750×1000 会超出屏高被裁切，导出只剩上半截；
   3) 用「移到视口外」而非 display:none —— display:none 的 canvas 同样无法出图。 */
.report-canvas {
  position: fixed;
  left: 0;
  top: -10000px;
  z-index: -1;
  width: 750px;
  pointer-events: none;
}
/* 横屏恢复兜底按钮：广告关闭把页面打回竖屏时（onResize 检测到 h>w）居中显示 */
.landscape-fix {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  z-index: 2400;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14rpx;
  padding: 40rpx 56rpx;
  background: rgba(22, 27, 38, 0.88);
  border: 2rpx solid rgba(244, 212, 142, 0.5);
  border-radius: 30rpx;
}
.landscape-fix__icon { font-size: 54rpx; color: #f4d48e; line-height: 1; }
.landscape-fix__text { font-size: 26rpx; color: #fdfcf9; letter-spacing: 4rpx; }
.report {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
}
.report__mask {
  position: absolute;
  inset: 0;
  background: rgba(28, 24, 32, 0.82);
}
.report__body {
  position: relative;
  width: 620rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18rpx;
}
.report__img {
  width: 620rpx;
  height: 900rpx;
  border-radius: 20rpx;
  box-shadow: 0 20rpx 60rpx rgba(0, 0, 0, 0.4);
}
.report__modes { display: flex; gap: 14rpx; margin-bottom: 18rpx; justify-content: center; }
.report__mode { padding: 10rpx 30rpx; border-radius: 999rpx; font-size: 22rpx; color: #8b8da7; background: rgba(255,255,255,.06); border: 1rpx solid rgba(255,255,255,.14); }
.report__mode--on { color: #3b2a12; font-weight: 700; background: linear-gradient(135deg, #ffd8f0, #f8c278); border-color: transparent; }
.report__tip {
  font-size: 20rpx;
  letter-spacing: 1rpx;
  color: rgba(240, 232, 210, 0.72);
  text-align: center;
}
.report__btns {
  display: flex;
  gap: 24rpx;
}
.report__btn {
  min-width: 200rpx;
  padding: 18rpx 28rpx;
  border-radius: 999rpx;
  text-align: center;
  font-size: 26rpx;
  color: #f6efe2;
  background: rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 0 0 1rpx rgba(255, 255, 255, 0.28);
}
.report__btn--main {
  color: #3f3a44;
  background: linear-gradient(180deg, #fdf7ea, #efe2c8);
  box-shadow: 0 8rpx 20rpx rgba(0, 0, 0, 0.24);
}


.scene, .scene-info, .top__back, .summon__portrait { display: none; }
@media screen and (orientation: landscape) {
  .gacha { --safe-left: max(44px, env(safe-area-inset-left)); --safe-right: max(24px, env(safe-area-inset-right)); position: fixed; inset: 0; width: auto; height: auto; }
  .scene { display: block; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(112deg, #fbf9f4, var(--soft) 52%, #fdfcf9); }
  .scene__poster { position: absolute; inset: 0; width: 100%; height: 100%; }
  /* 海报左侧压在卡池列表下：原来的 #1a 太淡，白字标题和半透明卡片会糊在亮画面上，
     压到 42% 让列表区始终是"暗底 + 画面"，右侧仍保持原样 */
  .scene--poster .scene__veil { background: linear-gradient(90deg, #211e306b, #211e3038 16%, transparent 34%, transparent 66%, #faf8f526); }
  .scene__backdrop { position: absolute; inset: -10%; width: 120%; height: 120%; filter: blur(16px); opacity: .42; }
  .scene__art { position: absolute; left: 12%; top: 0; width: 60%; height: 100%; }
  .scene__art--cover { left: 0; top: 0; width: 100%; height: 100%; opacity: .85; }
  .scene__portrait { position: absolute; right: -4%; top: -6%; width: 45%; height: 112%; opacity: .12; }
  .scene__cover { position: absolute; inset: 0; }
  .scene__card { position: absolute; filter: drop-shadow(0 10px 14px #2c224642); }
  /* 拼贴外圈（far）：轻微虚焦 + 压透明度（o 在行内样式），对齐线上观测页的景深 */
  .scene__card--far { filter: blur(1.4px) drop-shadow(0 10px 14px #2c224642); }
  .scene__veil { position: absolute; inset: 0; background: linear-gradient(94deg, transparent 40%, #faf6ee70 60%, #faf6eef0 78%); }
  /* 海报底是浅色人物画，白字需要重描影才立得住（叠在围裙/裙摆上时尤其明显） */
  .scene__theme { position: absolute; left: 30%; bottom: 15%; display: flex; flex-direction: column; gap: 3px; color: #fff; text-shadow: 0 2px 12px rgba(18, 14, 30, 0.9), 0 0 3px rgba(18, 14, 30, 0.75), 0 1px 2px rgba(18, 14, 30, 0.6); }
  .scene__theme-en { font-size: 10px; letter-spacing: 3px; }
  .scene__theme-title { font-size: clamp(18px, 5.8vh, 28px); letter-spacing: 4px; }
  .scene__theme-caption { font-size: 10px; color: #f6e6c2; }
  /* 灵子池：主卡放大铺满屏幕中部，背景只作氛围虚化 */
  .scene--feature .scene__backdrop { inset: -8%; width: 116%; height: 116%; filter: blur(4px) saturate(1.05); opacity: .5; }
  .scene--feature .scene__veil {
    background:
      linear-gradient(0deg, rgba(32, 26, 48, 0.62) 0%, rgba(32, 26, 48, 0.16) 26%, rgba(32, 26, 48, 0) 44%),
      linear-gradient(94deg, rgba(32, 26, 48, 0.45) 0%, rgba(32, 26, 48, 0) 30%),
      /* 右侧白洗：灵子池右栏是深色文字（线上观测页样式），UP 池深底上要垫一层浅色 */
      linear-gradient(270deg, #faf6eecc 0%, #faf6ee8f 16%, rgba(250, 246, 238, 0) 42%);
  }
  /* 主卡是 1:1 方图（2026-11-28 对齐线上 UP 池）：放大到全高、向左压，右缘交给白色渐隐过渡到信息栏。
     纵向溢出屏幕上下各 ~3%，横屏按钮带在 12% 以下不受影响；左下名牌（feat）叠在白框上，阴影保可读。 */
  .scene__hero { position: absolute; left: 2%; top: -3%; width: 74%; height: 106%; filter: drop-shadow(0 18px 28px rgba(44, 34, 70, 0.28)); }
  /* 位置 = 卡池列表右缘 + 12px（原来 22% 会压到列表上），纵向落在卡面下方、
     「观测记录·分享」胶囊上方的空白带里，两者都不再遮住名字和五星 */
  .feat { position: absolute; z-index: 2; left: calc(var(--safe-left) + 19% + 12px); bottom: calc(46px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 6px; }
  .feat__name {
    font-family: SimSun, serif;
    font-size: clamp(18px, 5.8vh, 28px);
    font-weight: 600;
    letter-spacing: 4px;
    color: #fff;
    text-shadow: 0 2px 10px rgba(22, 18, 36, 0.75);
  }
  .feat__row { display: flex; align-items: center; gap: 8px; }
  /* 定位徽记：灰黑底 + 白字，圆角与「观测一次/十次」按钮同一弧度 */
  .feat__pill {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 4px 12px;
    border-radius: 999rpx;
    background: rgba(42, 38, 50, 0.78);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2), 0 4px 12px rgba(20, 16, 32, 0.32);
  }
  .feat__pill-icon { width: 16px; height: 16px; filter: brightness(0) invert(1); opacity: 0.95; }
  .feat__pill-text { font-size: 12px; line-height: 1.15; letter-spacing: 2px; color: #fff; }
  .feat__stars { display: flex; align-items: center; gap: 2px; }
  .feat__star { width: 12px; height: 12px; filter: drop-shadow(0 0 4px rgba(255, 214, 140, 0.72)); }
  .top { position: absolute; z-index: 3; left: var(--safe-left); right: var(--safe-right); top: max(8px, env(safe-area-inset-top)); height: 38px; padding: 0; align-items: center; gap: 12px; }
  .top__back { display: flex; align-items: center; justify-content: center; flex: none; width: 36px; height: 36px; border-radius: 50%; background: #fffdf8d9; }
  /* CSS 画的左箭头：字符「‹」受字体基线影响难以视觉居中 */
  .top__back-icon { width: 10px; height: 10px; border-left: 2.5px solid #5c5560; border-bottom: 2.5px solid #5c5560; transform: rotate(45deg); margin-left: 4px; }
  .top__brand { flex: 1; }
  .top__title { font-size: 16px; letter-spacing: 2px; color: #fff; text-shadow: 0 1px 5px #28233b; }
  .top__sub { margin-top: 1px; font-size: 10px; letter-spacing: 1px; color: #fff; text-shadow: 0 1px 2px #1e1830, 0 0 8px #1e1830b3; }
  .top__audio { flex: none; width: 36px; height: 36px; margin-left: 0; background: rgba(255, 253, 248, 0.85); box-shadow: 0 2px 8px rgba(28, 39, 64, 0.2), inset 0 0 0 1px rgba(255, 255, 255, 0.6); }
  .top__audio-disc { font-size: 16px; }
  .top__audio::after { inset: 2px; border-width: 1px; }
  .quota { min-width: 58px; padding: 4px 10px; margin-right: 110px; border-radius: 12px; }
  .quota__num { font-size: 18px; }
  .quota__label { font-size: 10px; }
  /* 卡池列：顶部对齐顶栏下沿，底部让出「观测记录」胶囊 —— 5 个池正好一屏收完 */
  .pools-box { position: absolute; z-index: 3; left: var(--safe-left); top: 60px; bottom: calc(52px + env(safe-area-inset-bottom)); width: 19%; min-width: 136px; max-width: 174px; }
  .pools { position: static; width: 100%; height: 100%; padding: 2px 4px 0 0; }
  .pools-box__fade { height: 16px; background: linear-gradient(180deg, rgba(28, 23, 42, 0), rgba(28, 23, 42, 0.55)); }
  .pool { box-sizing: border-box; width: 100%; min-height: 0; height: 48px; margin-bottom: 6px; gap: 7px; padding: 4px 16px 4px 4px; border-radius: 8px; background: #28233bb0; box-shadow: inset 0 0 0 1px #ffffff42; }
  /* 选中态：accent 上压一层深色，白字对比从 ~3.3:1 提到 ≥6:1 */
  .pool--active { background: linear-gradient(0deg, #16121e59, #16121e59), var(--accent); box-shadow: inset 0 0 0 2px #fff, 0 4px 10px #1c274033; }
  .pool--active .pool__name { font-weight: 600; }
  .pool__cover { width: 40px; height: 40px; border-radius: 4px; }
  .pool__body { gap: 2px; }
  .pool__row { gap: 4px; }
  .pool__name { font-size: 12px; white-space: nowrap; letter-spacing: 1px; color: #fff; }
  .pool__tag { padding: 1px 4px; border-radius: 4px; font-size: 10px; background: #ffffff2b; color: #fff; }
  /* 限定标：横排压到缩略图底部（窄卡片里不跟卡名抢一行），字距收紧、字号 10px 保可读 */
  .pool--limit { position: relative; }
  .pool--limit .pool__tag--limit {
    position: absolute;
    left: 4px;
    bottom: 4px;
    width: 40px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1px 0;
    border-radius: 0 0 4px 4px;
    font-size: 10px;
    line-height: 1.2;
    letter-spacing: 0.5px;
    color: #fff;
    background: rgba(24, 20, 34, 0.74);
    box-shadow: none;
  }
  /* 横屏卡片高度有限：类型行与 meta 里的卡种重复，直接收起，只留名称 + 保底进度 */
  .pool__type { display: none; }
  .pool__meta { gap: 3px; font-size: 10px; color: #f5f3ed; }
  .pool__meta > text:first-child { display: none; }
  .pool__pity { color: #fff; }
  /* 距保底数字走强调橙（与右栏「N 次观测必定获得」同口径） */
  .pool__pity-num { color: #e8973c; font-weight: 700; }
  .pools__pad { height: 2px; }
  .scene-info { position: absolute; z-index: 2; right: var(--safe-right); top: 58px; bottom: 100px; width: 29%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .scene-info__overline { font-size: 10px; color: #6f675c; letter-spacing: 1px; }
  .scene-info__title { font-family: SimSun, serif; font-size: clamp(24px, 8vh, 40px); font-weight: 600; letter-spacing: 4px; color: var(--accent); margin: 6px 0 8px; }
  .scene-info__tag { padding: 4px 10px; background: linear-gradient(0deg, #16121e40, #16121e40), var(--accent); color: #fff; font-size: 10px; border-radius: 999px; }
  /* 灵子池/UP 角色池右栏（线上观测页样式）：徽记沿用 __tag，保底文案「10」走强调橙，
     UP 池附四星缩略——角色圆徽（参考线上桃笺为契）/灵子白框拍立得圆角方（参考绯影入怀） */
  .pool-guarantee { margin-top: 10px; display: flex; align-items: baseline; justify-content: center; font-size: 11px; color: #6d6a72; }
  .pool-guarantee__num { font-size: 14px; font-weight: 700; color: #e8973c; }
  .pool-guarantee__extra { margin-top: 4px; font-size: 11px; color: #6d6a72; }
  .pool-thumbs { margin-top: 14px; display: flex; align-items: center; justify-content: center; gap: 10px; }
  .pool-thumbs__item { width: 60px; height: 60px; border-radius: 10px; background: #fff; box-shadow: 0 4px 12px rgba(44, 34, 70, 0.18), inset 0 0 0 1px rgba(255, 255, 255, 0.8); }
  .pool-thumbs__item--round { border-radius: 50%; box-shadow: 0 4px 12px rgba(44, 34, 70, 0.18), inset 0 0 0 2px #fff, 0 0 0 1px rgba(44, 34, 70, 0.1); }
  .bar { position: absolute; z-index: 3; left: var(--safe-left); right: var(--safe-right); bottom: calc(10px + env(safe-area-inset-bottom)); width: auto; height: 76px; box-sizing: border-box; padding: 0; background: transparent; box-shadow: none; pointer-events: none; }
  .bar__quota, .bar__actions { position: absolute; left: auto; right: 0; width: 36%; box-sizing: border-box; pointer-events: auto; }
  .bar__quota { top: 0; padding: 0; font-size: 10px; gap: 6px; justify-content: flex-end; }
  .bar__actions { top: 18px; gap: 8px; }
  .btn { box-sizing: border-box; flex: 1; width: 0; min-width: 0; height: 40px; border-radius: 999px; font-size: 12px; letter-spacing: 0; gap: 5px; }
  .btn--main { color: #5d4423; background: linear-gradient(135deg, #f9e79a, #eecf5e 55%, #e0ba4a); }
  .btn__mat { width: 20px; height: 20px; }
  .btn__cost { font-size: 10px; opacity: 0.72; }
  .btn__tag { padding: 2px 5px; border-radius: 4px; font-size: 10px; }
  .bar__links { position: absolute; left: 0; bottom: 0; gap: 4px; padding: 4px 12px; font-size: 11px; pointer-events: auto; border-radius: 999px; background: rgba(255, 253, 248, 0.82); color: #5c5560; box-shadow: 0 2px 8px rgba(28, 39, 64, 0.16); }
  .link { padding: 5px 2px; }
  .link--btn { padding: 5px 2px; font-size: 11px; }
  /* 水印：底部居中的深色胶囊（与左侧「观测记录」胶囊同一条基线），压在留白上，不再贴边小字 */
  .bar__mark {
    position: absolute;
    left: 50%;
    right: auto;
    bottom: 2px;
    margin: 0;
    transform: translateX(-50%);
    width: auto;
    padding: 5px 13px;
    border-radius: 999px;
    font-size: 11px;
    letter-spacing: 0.5px;
    color: #fffaf1;
    background: rgba(28, 22, 18, 0.44);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
  }
  /* 灵子池底色偏暗，胶囊换成浅色 */
  .bar__mark--light { color: #fff8ec; background: rgba(255, 255, 255, 0.18); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.32); }
  .head { flex: none; box-sizing: border-box; height: 44px; margin: 0; padding: 12px calc(var(--safe-right) + 110px) 0 var(--safe-left); gap: 12px; align-items: baseline; }
  .head__en { font-size: 14px; letter-spacing: 2px; white-space: nowrap; }
  .head__zh { font-size: 10px; letter-spacing: 0; }
  .rule { flex: none; height: 1px; margin: 0 var(--safe-right) 0 var(--safe-left); }
  .cards { position: absolute; left: var(--safe-left); right: var(--safe-right); top: 54px; bottom: calc(100px + env(safe-area-inset-bottom)); padding: 0; flex-wrap: nowrap; align-items: center; justify-content: center; gap: .7%; }
  .slab { flex: none; width: 9.37%; height: 100%; max-height: 270px; border-radius: 8px; }
  .slab__pane { border-radius: 8px; }
  .slab__front { transform: scaleY(0); transform-origin: top; transition: transform .48s cubic-bezier(.2,.8,.2,1), opacity .3s; }
  .slab--show .slab__front { transform: scaleY(1); }
  .slab__glyph { font-size: 24px; }
  .slab__plate { top: 8px; }
  .slab__plate-name { font-size: 10px; letter-spacing: 0; }
  /* 十连里铭牌副行挤不下且与底部铭牌重复，只在单抽大卡保留 */
  .slab__plate-sub { display: none; }
  .slab__bar { left: 2px; right: 2px; bottom: 4px; padding: 5px 1px; gap: 2px; border-radius: 6px; }
  .slab__stars { font-size: 9px; gap: 0; }
  .slab__name { font-size: 10px; letter-spacing: 0; }
  .slab__type { font-size: 10px; letter-spacing: 0; }
  .slab__elem { width: 10px; height: 10px; }
  .cards--solo .slab { width: 30%; max-width: 210px; height: 100%; }
  .cards--solo .slab__plate-name { font-size: 15px; }
  .cards--solo .slab__plate-sub { display: block; font-size: 10px; }
  .cards--solo .slab__bar { left: 10px; right: 10px; bottom: 8px; padding: 6px; gap: 3px; }
  .cards--solo .slab__stars { font-size: 12px; }
  .cards--solo .slab__name { font-size: 15px; }
  .cards--solo .slab__type { font-size: 10px; }
  .cards--solo .slab__elem { width: 14px; height: 14px; }
  /* 底部留 24px：让「本日剩余」这一行与水印之间留出呼吸，不再贴在一起 */
  .footer { position: absolute; left: var(--safe-left); right: var(--safe-right); bottom: calc(24px + env(safe-area-inset-bottom)); padding: 0; }
  .footer__hint { padding-bottom: 6px; font-size: 10px; letter-spacing: 1px; }
  .footer__row { justify-content: center; gap: 14px; }
  .sbtn { flex: none; width: 28%; height: 40px; gap: 1px; }
  .sbtn__text { font-size: 13px; letter-spacing: 2px; }
  .sbtn__sub { font-size: 10px; letter-spacing: 1px; opacity: 0.62; }
  .footer__quota { padding-top: 5px; gap: 6px; }
  .footer__quota-text, .footer__ad { font-size: 10px; letter-spacing: 0; }
  /* 离底边 = 安全区 + 4px（无安全区的浏览器里也有 16px），不再贴边 */
  .mark { right: calc(12px + env(safe-area-inset-right)); bottom: calc(max(12px, env(safe-area-inset-bottom)) + 4px); padding: 4px 11px; border-radius: 999px; font-size: 11px; letter-spacing: 0.5px; background: rgba(38, 30, 24, 0.44); }
  .load { gap: 12px; }
  .load__ring { width: 32vh; height: 32vh; }
  .load__ring::after { inset: 6vh; }
  .load__star { font-size: 26px; }
  .load__track { width: 36vw; height: 2px; }
  .load__pool { font-size: 20px !important; max-width: 80vw; letter-spacing: 2px; }
  .load__caption { font-size: 10px; letter-spacing: 5px; }
  .ritual__frame { animation-duration: 1.5s; animation-iteration-count: 1; animation-fill-mode: both; }
  .ritual__frame--a { width: 45vh; height: 45vh; }
  .ritual__frame--b { width: 65vh; height: 65vh; }
  .ritual__frame--c { width: 90vh; height: 90vh; }
  .ritual__core { position: absolute; width: 45vh; height: 45vh; border-radius: 50%; background: radial-gradient(circle, #f3dea866, #f3dea800 68%); animation: load-pulse 1s ease-in-out infinite; }
  /* 台词实际字号/字距由脚本按字数算在行内样式里，这里只留兜底，不要再用 max-width 收窄（会挤出屏） */
  .ritual__text { font-size: 15px; letter-spacing: 3px; }
  .summon { background: radial-gradient(ellipse at 38% 40%, #fffaf0, #efe0c9 66%, #d5c3ad); }
  .summon__glow { left: 35%; top: 48%; width: 90vh; height: 90vh; margin: -45vh 0 0 -45vh; background: radial-gradient(circle, #fff5d7dd, #f9df9a55 45%, transparent 70%); }
  .summon__rays { left: 35%; top: 48%; width: 140vh; height: 140vh; margin: -70vh 0 0 -70vh; opacity: .32; }
  .summon__art { left: 3%; right: auto; top: 0; width: 61%; height: 100%; }
  .summon__portrait { display: block; position: absolute; right: -7%; top: -9%; width: 46%; height: 118%; opacity: .12; }
  .summon__fade { left: 45%; right: 0; top: 0; width: auto; height: 100%; background: linear-gradient(90deg, transparent, #f6ead4bb 50%, #f6ead4e6); }
  .summon__info { left: 60%; right: var(--safe-right); top: 18%; bottom: 80px; padding: 0; gap: 7px; align-items: flex-start; justify-content: center; }
  .summon__kicker { font-size: 10px; letter-spacing: 3px; color: #806c48; }
  .summon__name { font-family: SimSun, serif; font-size: clamp(24px, 8vh, 42px); letter-spacing: 4px; color: #4a3a28; text-shadow: 0 2px 14px #fff; }
  .summon__stars { color: #a47727; font-size: 16px; letter-spacing: 3px; }
  .summon__traits { gap: 5px; padding: 5px 9px; background: #fff9ed88; border-color: #a4772744; }
  .summon__role, .summon__trait-label, .summon__dot { font-size: 11px; color: #665137; letter-spacing: 0; }
  .summon__trait { gap: 3px; }
  .summon__trait-icon { width: 16px; height: 16px; }
  .summon__summary { margin-top: 2px; max-width: 100%; max-height: 54px; overflow: hidden; text-align: left; font-size: 11px; line-height: 1.6; letter-spacing: 0; color: #6e6557; }
  .summon__confirm { left: 60%; right: var(--safe-right); bottom: calc(24px + env(safe-area-inset-bottom)); width: auto; margin: 0; padding: 9px 0; }
  .summon__confirm-text { font-size: 13px; letter-spacing: 5px; }
  .summon__confirm-sub { font-size: 10px; letter-spacing: 3px; }
  /* 深底（方形文字过场 / 竖屏召唤）用浅色胶囊 */
  .mark--dark { color: #fff8ea; background: rgba(255, 255, 255, 0.18); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.34); }
  /* 横屏召唤页是浅米底（与竖屏深底相反），这里换回默认的深色胶囊 */
  .summon ~ .mark--dark { color: #fffaf1; background: rgba(38, 30, 24, 0.44); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22); }
  /* 召唤页右下角被「确认」按钮占住：水印临时挪到左下角，别压在 CTA 上 */
  .summon ~ .mark { left: calc(12px + env(safe-area-inset-left)); right: auto; }
  .report__body { width: auto; max-width: 88vw; max-height: 94vh; gap: 6px; }
  .report__modes { margin-bottom: 2px; }
  .report__mode { padding: 4px 16px; font-size: 12px; }
  /* 手机横屏（本页锁定 landscape）：按屏高约束图框，长图 aspectFit 完整可见，按钮不再被挤出屏幕 */
  .report__img { width: 34vh; height: 52vh; border-radius: 10px; flex: none; }
  .report__tip { max-width: 70vw; font-size: 10px; letter-spacing: 0; }
  .report__btns { gap: 10px; }
  .report__btn { min-width: 90px; padding: 8px 12px; font-size: 12px; }
}
</style>

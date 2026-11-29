<template>
  <view class="page eq-detail" :class="{ 'theme-dark': isDark }">
    <!-- 顶部卡（压缩 15%）：图标轮播位 + 名称/星级/chips + 套装行（点击滚动到套装区） + 右上角收藏图标 -->
    <!-- v-if="item"：首帧 attach 时 onLoad 未回填 id，item 为 null，直接渲染 item.name 会抛 TypeError -->
    <view v-if="item" class="eq-hero" :style="{ background: heroBg }">
      <view class="eq-hero__fav" hover-class="tap-hover" @tap="toggleFavState">{{ isFavNow ? '★' : '☆' }}</view>
      <view class="eq-hero__main">
        <view class="eq-hero__figure">
          <image v-if="heroIcon" class="eq-hero__img" :src="heroIcon" mode="aspectFit" @error="onHeroError" />
          <text v-else class="eq-hero__glyph">{{ (item.name || '?').slice(0, 1) }}</text>
          <view v-if="heroVariants.length > 1" class="eq-hero__dots">
            <view v-for="(v, i) in heroVariants" :key="i" class="eq-hero__dot" :class="{ 'eq-hero__dot--on': heroStage === i }" />
          </view>
        </view>
        <view class="eq-hero__meta">
          <view class="eq-hero__name">{{ item.name }}</view>
          <view class="eq-hero__stars">
            <text v-for="n in starCount" :key="n" class="eq-hero__star">★</text>
            <text class="eq-hero__star-num">{{ starCount }}星</text>
          </view>
          <view class="eq-hero__chips">
            <text v-if="equip.slot" class="eq-hero__chip">{{ equip.slot }}</text>
            <text v-if="equip.profession" class="eq-hero__chip">{{ equip.profession }}</text>
            <text v-if="equip.maxEnhance" class="eq-hero__chip">强化上限 +{{ equip.maxEnhance }}</text>
          </view>
        </view>
      </view>
      <view class="eq-hero__suit" hover-class="tap-hover" @tap="scrollTo('sec-suit')">
        <text class="eq-hero__suit-label">套装</text>
        <text class="eq-hero__suit-name">{{ equip.suit || '暂无套装' }}</text>
        <text class="eq-hero__suit-arrow">›</text>
      </view>
    </view>

    <!-- 区块：图鉴描述 -->
    <view id="sec-desc" class="panel card eq-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">图鉴描述</text><text class="sec-head__en">DESCRIPTION</text></view>
      <view v-if="item && item.summary" class="panel__desc panel__desc--first">{{ item.summary }}</view>
      <view v-if="descBody" class="eq-desc">{{ descBody }}</view>
      <view v-if="obtain" class="eq-obtain"><text class="eq-obtain__label">获取方式</text>{{ obtain }}</view>
    </view>

    <!-- 区块：套装 -->
    <view id="sec-suit" class="panel card eq-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">套装 · {{ equip.suit || '无' }}</text><text class="sec-head__en">SUITS</text></view>
      <template v-if="equip.suit">
        <view class="eq-suit-effect">
          <text class="eq-suit-effect__badge">2件套</text>
          <text class="eq-suit-effect__text">{{ equip.suitTwo || '暂无数据' }}</text>
        </view>
        <view class="eq-suit-effect eq-suit-effect--four">
          <text class="eq-suit-effect__badge eq-suit-effect__badge--four">4件套</text>
          <text class="eq-suit-effect__text">{{ equip.suitFour || '暂无数据' }}</text>
        </view>
      </template>
      <view v-else class="panel__desc">该装备暂无套装数据。</view>
      <view v-if="suitMembers.length" class="eq-suit-parts">
        <view class="eq-suit-parts__title">套装部件（{{ suitMembers.length }}）</view>
        <scroll-view scroll-x enable-flex class="eq-suit-parts__row">
          <view
            v-for="member in suitMembers"
            :key="member.id"
            class="eq-part"
            :class="{ 'eq-part--current': member.id === item.id }"
            hover-class="tap-hover"
            @tap="goEquipment(member.id)"
          >
            <image v-if="srcOf(member, 'equipment', 'icon')" class="eq-part__img" :src="srcOf(member, 'equipment', 'icon')" mode="aspectFit" lazy-load @error="onImageError(member, 'icon')" />
            <text class="eq-part__name">{{ member.name }}</text>
          </view>
        </scroll-view>
      </view>
    </view>

    <!-- 区块：推荐穿戴角色（反向索引自角色推荐配置） -->
    <view v-if="recChars.length" class="panel card eq-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">推荐穿戴角色</text><text class="sec-head__en">WORN BY</text></view>
      <view class="rec-chars">
        <view v-for="ch in recChars" :key="ch.id" class="rec-chip" hover-class="rec-chip--hover" @tap="goCharacter(ch.id)">
          <image v-if="ch.icon" class="rec-chip__icon" :src="ch.icon" mode="aspectFit" />
          <text v-else class="rec-chip__icon rec-chip__icon--glyph">{{ ch.name.slice(0, 1) }}</text>
          <text class="rec-chip__name">{{ ch.name }}</text>
          <text class="rec-chip__go">›</text>
        </view>
      </view>
    </view>

    <!-- 区块：主属性（品质 × 强化等级，保留交互滑条） -->
    <view id="sec-stats" v-if="equip.stats && equip.stats.length" class="panel card eq-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">主属性（品质 × 强化等级）</text><text class="sec-head__en">MAIN STATS</text></view>
      <view class="eq-quality-row">
        <view
          v-for="(quality, q) in QUALITIES"
          :key="quality"
          class="eq-quality-chip"
          :class="{ 'eq-quality-chip--on': qualityIdx === q }"
          hover-class="tap-hover"
          @tap="qualityIdx = q"
        >{{ quality }}</view>
      </view>
      <view class="eq-enhance">
        <view class="eq-enhance__lv">强化等级 <text class="eq-enhance__num">+{{ enhanceLv }}</text></view>
        <slider class="eq-enhance__slider" :value="enhanceLv" :min="0" :max="equip.maxEnhance || 15" activeColor="#ff8a3d" block-size="20" @change="onEnhanceChange" @changing="onEnhanceChanging" />
        <view class="eq-enhance__range"><text>+0</text><text>满级 +{{ equip.maxEnhance || 15 }}</text></view>
      </view>
      <view class="eq-stat-table">
        <view class="eq-stat-table__head"><text>词条</text><text>强化 +{{ enhanceLv }}</text></view>
        <view v-for="stat in equip.stats" :key="stat.name" class="eq-stat-table__row">
          <text class="eq-stat-table__name">{{ stat.name }}</text>
          <text class="eq-stat-table__value" :class="{ 'eq-stat-table__value--pct': stat.percent }">{{ statValueAt(stat) }}</text>
        </view>
      </view>
      <view class="eq-note">+0 / 满级（+{{ equip.maxEnhance || 15 }}）为实测值，中间等级按线性推算；品质不同强化素材批次不同，以游戏内为准。</view>
    </view>

    <!-- 区块：强化材料 -->
    <view v-if="SHOW_ENHANCE_SECTION" id="sec-enhance" class="panel card eq-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">强化材料</text><text class="sec-head__en">ENHANCE</text></view>
      <view class="eq-enh-stages">
        <view
          v-for="stage in enhanceStages"
          :key="stage.from"
          class="eq-enh-stage"
          :class="{ 'eq-enh-stage--on': enhanceStageIdx === stage.from }"
          hover-class="tap-hover"
          @tap="enhanceStageIdx = stage.from"
        >
          <text class="eq-enh-stage__range">{{ stage.label }}</text>
          <text class="eq-enh-stage__arrow">›</text>
        </view>
      </view>
      <view class="eq-note">各阶段材料明细整理中，补齐后在此展示消耗清单。</view>
      <view class="eq-simulate" hover-class="tap-hover" @tap="simulateEnhance">模拟强化（{{ enhanceStages[enhanceStageIdx]?.label || '' }}）</view>
    </view>

    <!-- 区块：升星词条（P2 v3：自带/升星分组 + 行卡三列网格 + 当前星级三重标识） -->
    <view id="sec-affix" v-if="equip.affixes && equip.affixes.length" class="panel card eq-sec">
      <view class="sec-head"><view class="sec-head__bar" /><text class="sec-head__cn">升星词条</text><text class="sec-head__en">STAR AFFIXES</text></view>

      <view v-if="innateAffix" class="eq-affix-group">
        <view class="eq-affix-group__title">自带词条</view>
        <view class="eq-affix">
          <view class="eq-affix__pill" :class="'eq-pill--' + affixColorKeyOf(innateAffix.name)">
            <text class="eq-affix__pill-name">{{ innateAffix.name }}</text>
            <text class="eq-affix__pill-lv">Lv.{{ innateAffix.lv }}</text>
          </view>
          <view class="eq-affix__content">
            <view class="eq-affix__desc">
              <text v-for="(part, i) in affixDescParts(innateAffix.desc)" :key="i" :class="{ 'eq-affix__strong': isStatPart(part) }">{{ part }}</text>
            </view>
            <view class="eq-affix__meta"><text class="eq-affix__unlock">自带词条 · 无需升星</text></view>
          </view>
        </view>
      </view>

      <view v-if="starAffixes.length" class="eq-affix-group">
        <view class="eq-affix-group__title">升星词条（{{ starAffixes.length }} 阶）</view>
        <view
          v-for="affix in starAffixes"
          :key="affix.index"
          class="eq-affix"
          :class="{ 'eq-affix--current': affix.index === starCount }"
        >
          <view v-if="affix.index === starCount" class="eq-affix__badge">当前</view>
          <view class="eq-affix__pill" :class="'eq-pill--' + affixColorKeyOf(affix.name)">
            <text class="eq-affix__pill-name">{{ affix.name }}</text>
            <text class="eq-affix__pill-lv">Lv.{{ affix.lv }}</text>
          </view>
          <view class="eq-affix__content">
            <view class="eq-affix__desc">
              <text v-for="(part, i) in affixDescParts(affix.desc)" :key="i" :class="{ 'eq-affix__strong': isStatPart(part) }">{{ part }}</text>
            </view>
            <view class="eq-affix__meta">
              <text class="eq-affix__unlock">升至{{ affix.index }}星解锁</text>
              <text class="eq-affix__star" :class="{ 'eq-affix__star--on': affix.index === starCount }">● {{ affix.index }}星</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- P2：固定底部半透明栏（返回列表） -->
    <view class="eq-bottombar">
      <view class="eq-bottombar__btn" hover-class="tap-hover" @tap="goBack">返回列表</view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';
import { getCatalog } from '@/services/content.js';
import { useTheme } from '@/utils/theme.js';
import { isFav, toggleFav } from '@/utils/favorites.js';
import { useImageSources } from '@/utils/image-source.js';
import { goDetail } from '@/utils/nav.js';
import { recReverseIndex } from '@/utils/character-recs.js';

const { isDark } = useTheme();
const id = ref('');
const isFavNow = ref(false);
const qualityIdx = ref(4); // 默认传奇（最高品质档）
const enhanceLv = ref(15); // 默认满级
const enhanceStageIdx = ref(0);
const heroStage = ref(0);
const QUALITIES = ['新手', '进阶', '精良', '史诗', '传奇'];
// 强化材料明细待补采 csxylic 装备详情（BWIKI 模板未含），补齐后置 true 恢复该区块
const SHOW_ENHANCE_SECTION = false;

const item = computed(() => ((getCatalog('equipment').data || {}).items || []).filter((entry) => entry.id === id.value)[0] || null);
// 富数据（BWIKI 装备图鉴模板解析）：未命中时字段为空，各区块显空态
const equip = computed(() => (item.value && item.value.equip) || {});
const starCount = computed(() => parseInt(item.value?.rarity, 10) || 0);

const { srcOf, onError: nextImageSource } = useImageSources();
function onImageError(item, role) { nextImageSource(item, role); }
const heroVariants = computed(() => [...new Set([srcOf(item.value, 'equipment', 'icon')].filter(Boolean))]);
const heroIcon = computed(() => heroVariants.value[heroStage.value] || '');
const heroBg = computed(() => `linear-gradient(135deg, var(--brand, #2f6bff) 0%, rgba(255, 255, 255, 0.08) 130%)`);
function onHeroError() { heroStage.value = Math.min(heroStage.value + 1, heroVariants.value.length); }
watch(id, () => { heroStage.value = 0; });

// 区块锚点滚动（顶部套装行点击 → 套装区）
function scrollTo(sectionId) {
  uni.createSelectorQuery()
    .select('#' + sectionId)
    .boundingClientRect((rect) => {
      if (!rect) return;
      uni.pageScrollTo({ duration: 260, top: rect.top + getCurrentScrollTop() - 12 });
    })
    .exec();
}
function getCurrentScrollTop() {
  // H5 支持 window.scrollY；MP 端 boundingClientRect 的 top 已是视口相对值，直接用作滚动增量目标
  return 0;
}

// 描述拆分：正文与「获取：…」
const descBody = computed(() => {
  const raw = String(equip.value.desc || item.value?.desc || '');
  return raw.split('；获取：')[0].trim();
});
const obtain = computed(() => {
  if (equip.value.obtain) return equip.value.obtain;
  const raw = String(item.value?.desc || '');
  const hit = raw.split('；获取：')[1];
  return hit ? hit.trim() : '';
});

// 主属性：品质 × 强化等级线性插值（+0/满级为实测点，中间线性推算）
function statValueAt(stat) {
  const num = (value) => parseFloat(String(value).replace(/[^\d.]/g, '')) || 0;
  const q = qualityIdx.value / (QUALITIES.length - 1);
  const b0 = num(stat.base0);
  const bMax = num(stat.baseMax);
  const i0 = num(stat.init);
  const iMax = num(stat.max);
  const base = b0 + (i0 - b0) * q;
  const full = bMax + (iMax - bMax) * q;
  const value = base + (full - base) * (enhanceLv.value / (equip.value.maxEnhance || 15));
  return stat.percent ? value.toFixed(1) + '%' : Math.round(value).toLocaleString('en-US');
}
function onEnhanceChange(event) { enhanceLv.value = event.detail.value; }
function onEnhanceChanging(event) { enhanceLv.value = event.detail.value; }

const enhanceStages = computed(() => {
  const max = equip.value.maxEnhance || 15;
  const stages = [];
  for (let lv = 0; lv < max; lv += 1) stages.push({ from: lv, to: lv + 1, label: `+${lv} → +${lv + 1}` });
  stages.push({ from: max, to: max, label: `+${max} → 满级` });
  return stages;
});
function simulateEnhance() {
  const stage = enhanceStages.value[enhanceStageIdx.value];
  uni.showToast({ title: `模拟强化：${stage ? stage.label : ''}（材料消耗演示）`, icon: 'none' });
}

// 套装部件：同套装的其他装备
const suitMembers = computed(() => {
  const suit = equip.value.suit;
  if (!suit) return [];
  return ((getCatalog('equipment').data || {}).items || [])
    .filter((entry) => entry.equip && entry.equip.suit === suit)
    .map((entry) => ({ id: entry.id, name: entry.name, icon: entry.icon }));
});
function goEquipment(targetId) {
  if (targetId === id.value) return;
  goDetail('/pages/equipment/detail?id=' + targetId);
}

// —— 反向推荐：推荐穿戴角色（构建期索引，见 utils/character-recs.js）——
const recCharName = (value) => String(value || '').replace(/\s/g, '');
const recChars = computed(() => {
  const it = item.value;
  if (!it || !it.name) return [];
  const characters = ((getCatalog('character').data || {}).items || []);
  return (recReverseIndex().gear.get(recCharName(it.name)) || [])
    .map((name) => characters.find((entry) => recCharName(entry.name) === recCharName(name)))
    .filter((entry) => entry && entry.id)
    .map((entry) => ({ id: entry.id, name: entry.name, icon: entry.icon || '' }));
});
function goCharacter(cid) {
  goDetail('/pkg-character/detail?id=' + cid);
}

// 词条名称配色（对齐竞品的彩色词条徽章）
// WXSS 不支持中文类名（编译为转义选择器后失效），词条徽章统一用 ASCII 颜色 key
const AFFIX_COLOR_KEYS = { 坚守: 'blue', 劲贯伤害: 'red', 锐守: 'green', 强御: 'orange', 灵息: 'purple' };
function affixColorKeyOf(name) {
  return AFFIX_COLOR_KEYS[name] || 'brand';
}

// P2 v3：词条分组（index 0 = 自带词条；1..6 = 升星词条）与 desc 数值强调拆分
const innateAffix = computed(() => (equip.value.affixes || []).find((affix) => affix.index === 0) || null);
const starAffixes = computed(() => (equip.value.affixes || [])
  .filter((affix) => affix.index > 0)
  .sort((a, b) => a.index - b.index));
function affixDescParts(desc) {
  return String(desc || '').split(/([\d.]+%|[\d,]+点|[\d.]+倍)/).filter((part) => part !== '');
}
function isStatPart(part) {
  return /(%|点|倍)$/.test(part);
}

// 收藏（右上角图标态）
watch(item, (current) => { isFavNow.value = current ? isFav('equipment', current.id) : false; }, { immediate: true });
function toggleFavState() {
  const current = item.value || {};
  isFavNow.value = toggleFav({ type: 'equipment', id: current.id, name: current.name || '', icon: heroIcon.value });
  uni.showToast({ title: isFavNow.value ? '已收藏' : '已取消收藏', icon: 'none' });
}

function goBack() { uni.navigateBack(); }

onLoad((options) => { id.value = (options && options.id) || ''; });

onShareAppMessage(() => shareCard(
  item.value ? item.value.name + ' · 装备图鉴' : '装备图鉴',
  '/pages/equipment/detail?id=' + id.value,
  heroIcon.value
));
</script>

<style>
/* ===== P2 v2：单页流排版（对齐竞品：分区色条标题 + 图标化信息 + 统一版式） ===== */
.eq-detail { padding-bottom: 150rpx; }

/* 顶部卡（压缩后） */
.eq-hero {
  position: relative;
  padding: 20rpx 24rpx 18rpx;
  border-radius: var(--radius-lg);
  color: #fff;
}
.eq-hero__fav {
  position: absolute; top: 14rpx; right: 18rpx;
  width: 56rpx; height: 56rpx; line-height: 54rpx; text-align: center;
  border: 1rpx solid rgba(255, 255, 255, 0.55); border-radius: 50%;
  background: rgba(255, 255, 255, 0.14); color: #fff; font-size: 26rpx;
}
.eq-hero__main { display: flex; gap: 20rpx; align-items: center; }
.eq-hero__figure {
  position: relative; width: 176rpx; height: 176rpx; flex: none;
  border: 2rpx solid rgba(255, 255, 255, 0.4); border-radius: 20rpx;
  background: rgba(255, 255, 255, 0.16);
  display: flex; align-items: center; justify-content: center;
}
.eq-hero__img { width: 148rpx; height: 148rpx; }
.eq-hero__glyph { font-size: 60rpx; font-weight: 800; color: #fff; }
.eq-hero__dots { position: absolute; bottom: 8rpx; left: 0; right: 0; display: flex; justify-content: center; gap: 8rpx; }
.eq-hero__dot { width: 10rpx; height: 10rpx; border-radius: 50%; background: rgba(255, 255, 255, 0.4); }
.eq-hero__dot--on { background: var(--card-bg); }
.eq-hero__meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10rpx; }
.eq-hero__name { font-size: 38rpx; font-weight: 600; overflow-wrap: anywhere; }
.eq-hero__stars { display: flex; align-items: center; gap: 2rpx; }
.eq-hero__star { color: #ffd76e; font-size: 26rpx; }
.eq-hero__star-num { margin-left: 6rpx; color: rgba(255, 255, 255, 0.85); font-size: 20rpx; }
.eq-hero__chips { display: flex; flex-wrap: wrap; gap: 8rpx; }
.eq-hero__chip { padding: 2rpx 16rpx; border-radius: 999rpx; background: rgba(255, 255, 255, 0.2); font-size: 20rpx; }
.eq-hero__suit {
  margin-top: 14rpx; padding: 10rpx 18rpx;
  display: flex; align-items: center; gap: 12rpx;
  border-radius: 12rpx; background: rgba(255, 255, 255, 0.14);
}
.eq-hero__suit-label { font-size: 20rpx; opacity: 0.8; }
.eq-hero__suit-name { flex: 1; font-size: 23rpx; font-weight: 700; }
.eq-hero__suit-arrow { color: rgba(255, 255, 255, 0.7); }

/* 分区头（与奇波详情同语言：色条 + 中文粗体 + 英文胶囊） */
.eq-sec { margin-top: 16rpx; }
.sec-head { display: flex; align-items: baseline; gap: 12rpx; margin-bottom: 6rpx; }
.sec-head__bar { align-self: center; width: 8rpx; height: 30rpx; border-radius: 4rpx; background: #ff8a3d; }
.sec-head__cn { color: var(--ink); font-size: 29rpx; font-weight: 700; }
.sec-head__en { padding: 2rpx 14rpx; border-radius: 999rpx; background: rgba(255, 138, 61, 0.14); color: #d9742a; font-size: 18rpx; font-weight: 600; letter-spacing: 2rpx; }

.eq-desc { color: var(--ink-2); font-size: 23rpx; line-height: 1.7; white-space: pre-wrap; }
.eq-obtain { margin-top: 12rpx; color: var(--ink-2); font-size: 21rpx; }
.eq-obtain__label { margin-right: 10rpx; color: var(--ink-3); }

.eq-suit-effect { display: flex; align-items: flex-start; gap: 12rpx; margin-top: 12rpx; padding: 14rpx; border-radius: 14rpx; background: var(--brand-soft, #eaf0ff); }
.eq-suit-effect--four { background: rgba(255, 138, 61, 0.12); }
.eq-suit-effect__badge { flex: none; padding: 2rpx 14rpx; border-radius: 999rpx; background: var(--brand, #2f6bff); color: #fff; font-size: 20rpx; font-weight: 700; }
.eq-suit-effect__badge--four { background: #ff8a3d; }
.eq-suit-effect__text { color: var(--ink); font-size: 22rpx; line-height: 1.6; }

.eq-suit-parts { margin-top: 16rpx; }
.eq-suit-parts__title { color: var(--ink-2); font-size: 22rpx; font-weight: 700; }
.eq-suit-parts__row { display: flex; white-space: nowrap; margin-top: 10rpx; }
.eq-part {
  display: inline-flex; flex-direction: column; align-items: center; gap: 6rpx;
  width: 160rpx; margin-right: 16rpx; padding: 12rpx 8rpx;
  border: 1rpx solid var(--line); border-radius: 14rpx; background: var(--soft);
}
.eq-part--current { border-color: #ff8a3d; border-width: 2rpx; background: rgba(255, 138, 61, 0.1); }
.eq-part__img { width: 96rpx; height: 96rpx; border-radius: 12rpx; background: var(--soft); }
.theme-dark .eq-part__img { background: var(--soft); }
.eq-part__name { width: 100%; color: var(--ink-2); font-size: 22rpx; text-align: center; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

.eq-quality-row { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 12rpx; }
.eq-quality-chip { padding: 8rpx 22rpx; border-radius: 999rpx; background: var(--soft); color: var(--ink-2); font-size: 22rpx; }
.eq-quality-chip--on { background: #ff8a3d; color: #fff; font-weight: 700; }
.eq-enhance { margin-top: 16rpx; padding: 14rpx; border-radius: 14rpx; background: var(--soft); }
.eq-enhance__lv { color: var(--ink-2); font-size: 22rpx; }
.eq-enhance__num { color: #d9742a; font-size: 26rpx; font-weight: 800; }
.eq-enhance__slider { margin: 4rpx 0; }
.eq-enhance__range { display: flex; justify-content: space-between; color: var(--ink-3); font-size: 19rpx; }
.eq-stat-table { margin-top: 14rpx; }
.eq-stat-table__head, .eq-stat-table__row { display: flex; align-items: center; justify-content: space-between; padding: 10rpx 4rpx; }
.eq-stat-table__head { color: var(--ink-3); font-size: 20rpx; border-bottom: 1rpx solid var(--line); }
.eq-stat-table__row { border-bottom: 1rpx dashed var(--line); }
.eq-stat-table__name { color: var(--ink); font-size: 23rpx; }
.eq-stat-table__value { color: #d9742a; font-size: 23rpx; font-weight: 700; font-variant-numeric: tabular-nums; }
.eq-stat-table__value--pct { color: #b9880f; }
.eq-note { margin-top: 14rpx; color: var(--ink-3); font-size: 20rpx; line-height: 1.6; }

.eq-enh-stages { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10rpx; }
.eq-enh-stage {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12rpx 16rpx; border-radius: 12rpx;
  border: 1rpx solid var(--line); background: var(--soft);
  color: var(--ink-2); font-size: 22rpx;
}
.eq-enh-stage--on { border-color: #ff8a3d; background: rgba(255, 138, 61, 0.12); color: #d9742a; font-weight: 700; }
.eq-enh-stage__arrow { color: var(--ink-3); }
.eq-simulate {
  margin-top: 16rpx; min-height: 72rpx; border-radius: 999rpx;
  display: flex; align-items: center; justify-content: center;
  background: #ff8a3d; color: #fff; font-size: 24rpx; font-weight: 700;
}

/* ===== P2 v3：升星词条行卡（三列网格 + 当前星级三重标识 + 分组） ===== */
.eq-affix-group { margin-top: 16rpx; }
.eq-affix-group:first-of-type { margin-top: 4rpx; }
.eq-affix-group__title { color: var(--ink-2); font-size: 22rpx; font-weight: 700; margin-bottom: 10rpx; }
.eq-affix {
  position: relative;
  display: flex; gap: 16rpx; align-items: stretch;
  padding: 16rpx; margin-bottom: 12rpx;
  border-radius: 14rpx; background: var(--soft);
  border-left: 4rpx solid transparent;
}
.eq-affix--current {
  background: rgba(255, 138, 61, 0.12);
  border-left-color: #ff8a3d;
}
.eq-affix__badge {
  position: absolute; top: 10rpx; right: 12rpx;
  padding: 0 12rpx; border-radius: 999rpx;
  border: 1rpx solid #ff8a3d; color: #d9742a;
  font-size: 18rpx; line-height: 32rpx;
}
.eq-affix__pill {
  width: 160rpx; flex: none;
  border-radius: 12rpx; padding: 12rpx 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4rpx;
  color: #fff;
}
.eq-pill--blue { background: #3f8cff; }
.eq-pill--red { background: #e0553f; }
.eq-pill--green { background: #28b37a; }
.eq-pill--orange { background: #ff8a3d; }
.eq-pill--purple { background: #8a6cff; }
.eq-pill--brand { background: #8a93a8; }
.eq-affix__pill-name { font-size: 22rpx; font-weight: 700; text-align: center; padding: 0 8rpx; overflow-wrap: anywhere; }
.eq-affix__pill-lv { font-size: 20rpx; opacity: 0.92; }
.eq-affix__content { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; justify-content: center; }
.eq-affix__desc { color: var(--ink-2); font-size: 22rpx; line-height: 1.6; }
.eq-affix__strong { color: #d9742a; font-weight: 700; }
.eq-affix__meta { display: flex; align-items: center; justify-content: space-between; gap: 10rpx; margin-top: auto; }
.eq-affix__unlock { color: var(--ink-3); font-size: 19rpx; }
.eq-affix__star { color: var(--ink-2); font-size: 20rpx; font-weight: 700; }
.eq-affix__star--on { color: #ff8a3d; }
.theme-dark .eq-pill--blue { background: #5b9bff; }
.theme-dark .eq-pill--red { background: #ff6b4a; }
.theme-dark .eq-pill--green { background: #2fc48c; }
.theme-dark .eq-pill--orange { background: #ff9d5c; }
.theme-dark .eq-pill--purple { background: #9d85ff; }

.eq-bottombar {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 20;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(10px);
  border-top: 1rpx solid var(--line);
}
.eq-bottombar__btn {
  min-height: 76rpx; border-radius: 999rpx;
  display: flex; align-items: center; justify-content: center;
  background: #ff8a3d; color: #fff; font-size: 26rpx; font-weight: 700;
}
.theme-dark .eq-bottombar { background: rgba(26, 34, 50, 0.85); }
/* 推荐穿戴角色：角色 chip，点击跳角色详情 */
.rec-chars {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
  margin-top: 16rpx;
}
.rec-chip {
  display: flex;
  align-items: center;
  gap: 10rpx;
  padding: 10rpx 18rpx;
  border: 1rpx solid var(--line);
  border-radius: 999rpx;
  background: var(--soft, #f7f5ee);
}
.rec-chip--hover {
  transform: scale(0.97);
  opacity: 0.85;
}
.rec-chip__icon {
  width: 40rpx;
  height: 40rpx;
  border-radius: 50%;
  background: var(--soft, #f7f5ee);
}
.rec-chip__icon--glyph {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ink-2, #666);
  font-size: 22rpx;
}
.rec-chip__name {
  color: var(--ink);
  font-size: 24rpx;
  font-weight: 600;
}
.rec-chip__go {
  color: var(--ink-3, #98a);
  font-size: 26rpx;
}
</style>

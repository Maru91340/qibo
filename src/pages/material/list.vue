<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="material"
    search-placeholder="搜材料名称、类别、星级"
    accent="#00b3a4"
    :facets="['category', 'rarity']"
    :quick-facets="['category', 'rarity']"
    badge="category"
    detail-path="/pages/material/detail"
    visual-mode
    :columns="3"
    compact-badge
    status-bar
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline, onShow } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
// 从详情页返回时同步收藏状态（筛选条件保持）
onShow(() => listRef.value?.refreshStatus());
onShareAppMessage(() => shareCard('材料图鉴 · 奇波小助手', '/pages/material/list'));
onShareTimeline(() => ({ title: '材料图鉴 · 奇波小助手' }));
</script>

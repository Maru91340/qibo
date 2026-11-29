<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="material"
    search-placeholder="搜材料名称、用途"
    accent="#00b3a4"
    :facets="['category', 'rarity', 'usage', 'tags']"
    badge="category"
    detail-path="/pages/material/detail"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('材料图鉴 · 奇波小助手', '/pages/material/list'));
onShareTimeline(() => ({ title: '材料图鉴 · 奇波小助手' }));
</script>

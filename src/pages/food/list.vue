<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="food"
    search-placeholder="搜料理名称、效果"
    accent="#ff5b7f"
    :facets="['category', 'rarity', 'tags']"
    badge="category"
    detail-path="/pages/food/detail"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('美食图鉴 · 奇波小助手', '/pages/food/list'));
onShareTimeline(() => ({ title: '美食图鉴 · 奇波小助手' }));
</script>

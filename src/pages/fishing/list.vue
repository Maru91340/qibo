<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="fishing"
    search-placeholder="搜鱼类、鱼竿、钓点"
    accent="#12a5c9"
    :facets="['category', 'rarity', 'tags']"
    badge="tag"
    detail-path="/pages/fishing/detail"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('钓鱼图鉴 · 奇波小助手', '/pages/fishing/list'));
onShareTimeline(() => ({ title: '钓鱼图鉴 · 奇波小助手' }));
</script>

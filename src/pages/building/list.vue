<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="building"
    search-placeholder="搜建筑名称、功能"
    accent="#0aa06e"
    :facets="['category', 'tags']"
    badge="category"
    detail-path="/pages/building/detail"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('家园建筑 · 奇波小助手', '/pages/building/list'));
onShareTimeline(() => ({ title: '家园建筑 · 奇波小助手' }));
</script>

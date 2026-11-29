<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="dungeon"
    search-placeholder="搜副本名称、类型"
    accent="#5a6ad0"
    :facets="['category', 'rarity', 'area', 'tags']"
    :quick-facets="['category', 'rarity', 'area']"
    badge="category"
    detail-path="/pages/dungeon/detail"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('副本图鉴 · 奇波小助手', '/pages/dungeon/list'));
onShareTimeline(() => ({ title: '副本图鉴 · 奇波小助手' }));
</script>

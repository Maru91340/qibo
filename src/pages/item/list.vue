<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="item"
    search-placeholder="搜物品名称、功能"
    accent="#2f6bff"
    :facets="['kind', 'category', 'rarity']"
    :quick-facets="['kind', 'rarity', 'category']"
    badge="category"
    detail-path="/pages/item/detail"
    visual-mode
    :columns="3"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('物品图鉴 · 奇波小助手', '/pages/item/list'));
onShareTimeline(() => ({ title: '物品图鉴 · 奇波小助手' }));
</script>

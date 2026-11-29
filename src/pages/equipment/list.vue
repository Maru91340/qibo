<template>
  <page-meta :page-style="sheetOpen ? 'overflow: hidden;' : ''" />
  <catalog-list
    ref="listRef"
    @sheet="sheetOpen = $event"
    type="equipment"
    search-placeholder="搜装备名称、套装"
    accent="#ff8a3d"
    :facets="['category', 'suit', 'profession', 'rarity']"
    :quick-facets="['category', 'rarity', 'suit', 'profession']"
    rarity-visual
    visual-mode
    :columns="3"
    badge="category"
    detail-path="/pages/equipment/detail"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const sheetOpen = ref(false);
const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('装备图鉴 · 奇波小助手', '/pages/equipment/list'));
onShareTimeline(() => ({ title: '装备图鉴 · 奇波小助手' }));
</script>

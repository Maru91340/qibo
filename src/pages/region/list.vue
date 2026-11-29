<template>
  <catalog-list
    ref="listRef"
    type="region"
    search-placeholder="搜地区名称、阵营"
    accent="#3f7fe0"
    :facets="['category', 'rarity']"
    badge="category"
    detail-path="/pages/region/detail"
    :columns="1"
    hide-empty-icon
  />
</template>

<script setup>
import { ref } from 'vue';
import { onReachBottom, onShareAppMessage, onShareTimeline } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const listRef = ref(null);
onReachBottom(() => listRef.value?.loadMore());
onShareAppMessage(() => shareCard('地区阵营 · 奇波小助手', '/pages/region/list'));
onShareTimeline(() => ({ title: '地区阵营 · 奇波小助手' }));
</script>

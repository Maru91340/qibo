<template>
  <content-list
    type="tutorial"
    detail-path="/pages/tutorial/detail"
    accent="#7f5bff"
    search-placeholder="搜教程标题、摘要或标签"
  />
</template>

<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

onShareAppMessage(() => shareCard('教程合集 · 奇波小助手', '/pages/tutorial/list'));
</script>

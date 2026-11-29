<template>
  <content-detail
    type="story"
    :id="id"
    list-path="/pages/story/list"
    accent="#d9a514"
  />
</template>

<script setup>
import { ref } from 'vue';
import { onLoad, onShareAppMessage } from '@dcloudio/uni-app';
import { shareCard } from '@/utils/share.js';

const id = ref('');
onLoad((options) => {
  id.value = (options && options.id) || '';
});
onShareAppMessage(() => shareCard('剧情读物 · 奇波小助手', '/pages/story/list'));
</script>

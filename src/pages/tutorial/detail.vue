<template>
  <content-detail
    type="tutorial"
    :id="id"
    list-path="/pages/tutorial/list"
    accent="#7f5bff"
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
onShareAppMessage(() => shareCard('教程合集 · 奇波小助手', '/pages/tutorial/list'));
</script>

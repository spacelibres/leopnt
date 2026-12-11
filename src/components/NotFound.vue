<script setup lang="ts">
import {ArrowLeft} from '@lucide/vue';
import {RouterLink} from 'vue-router';
import {useLanguage} from '@/lib/i18n';
import OrbitStatus from './OrbitStatus.vue';

const {t} = useLanguage();
</script>

<template>
  <OrbitStatus state="missing" :title="t('404 · 找不到这个页面','404 · Page not found')"
    :description="t('请检查地址，或返回图谱继续查看星链轨道。','Check the address or return to the atlas to explore Starlink orbits.')">
    <RouterLink class="orbit-nav-button" to="/atlas"><ArrowLeft :size="15"/>{{ t('返回星链轨道图谱','Return to the orbit atlas') }}</RouterLink>
  </OrbitStatus>
</template>

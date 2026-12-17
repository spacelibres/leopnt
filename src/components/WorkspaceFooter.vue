<script setup lang="ts">
import {ArrowUpRight, BookOpen, Network, Newspaper} from '@lucide/vue';
import {RouterLink} from 'vue-router';
import {useLanguage} from '@/lib/i18n';
import {APP_VERSION, RELEASE_URL} from '@/lib/version';
const {t} = useLanguage();
</script>

<template>
  <footer class="workspace-colophon">
    <div class="workspace-signature">
      <a href="https://spacelibre.cn" target="_blank" rel="noreferrer">
        <img src="/brand/spacelibre-white.svg" alt="spacelibre">
      </a>
      <span>LEOPNT</span>
      <a class="workspace-version" :href="RELEASE_URL" target="_blank" rel="noreferrer"
        :title="t(`当前版本 v${APP_VERSION}`, `Current version v${APP_VERSION}`)">v{{ APP_VERSION }}</a>
    </div>
    <nav :aria-label="t('页脚导航','Footer navigation')">
      <a class="orbit-nav-button" href="https://leosop.com" target="_blank" rel="noreferrer">LeoSOP</a>
      <RouterLink class="orbit-nav-button" to="/atlas"><Network/>{{ t('星座图谱','Atlas') }}</RouterLink>
      <RouterLink class="orbit-nav-button" to="/docs"><BookOpen/>{{ t('开发文档','Docs') }}</RouterLink>
      <RouterLink class="orbit-nav-button" to="/research"><Newspaper/>{{ t('研究与报道','Research') }}</RouterLink>
      <a class="orbit-nav-button" href="https://vi.spacelibre.cn/" target="_blank" rel="noreferrer">
        {{ t('视觉规范','Brand guidelines') }}<ArrowUpRight/>
      </a>
    </nav>
  </footer>
</template>

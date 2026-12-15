<script setup lang="ts">
import {computed, onErrorCaptured, onScopeDispose, ref, watchEffect} from 'vue';
import {RouterView, useRoute, useRouter} from 'vue-router';
import {RotateCcw} from '@lucide/vue';
import {initializeLanguage, useLanguage} from './lib/i18n';
import {pageInfo, SITE_DESCRIPTION, SITE_URL} from './lib/site';
import {initializeTheme, isReadingPage, themeStyle, useTheme} from './components/theme-provider';
import {provideCatalog} from './components/catalog-provider';
import WorkspaceHeader from './components/WorkspaceHeader.vue';
import WorkspaceFooter from './components/WorkspaceFooter.vue';
import OrbitStatus from './components/OrbitStatus.vue';

initializeLanguage();
initializeTheme();
provideCatalog();

const {t} = useLanguage();
const theme = useTheme();
const route = useRoute();
const router = useRouter();
const home = computed(() => route.path === '/');
const atlas = computed(() => route.path === '/atlas');
const pitch = computed(() => route.path === '/pitch');
const surface = computed(() => pitch.value ? 'pitch-site' : isReadingPage(route.path) ? 'vi-site vi-dark' : atlas.value ? 'atlas-workspace' : 'app-shell');

watchEffect(() => {
  const page = pageInfo.find(item => item.path === route.path);
  const title = page ? t(page.title[0], page.title[1]) + (home.value ? '' : ' | LEOPNT') : t('找不到这个页面', 'Page not found') + ' | LEOPNT';
  const description = page ? t(page.description[0], page.description[1]) : SITE_DESCRIPTION;
  if (!pitch.value) document.title = title;
  const robots = document.querySelector('meta[name="robots"]');
  if (page) robots?.remove();
  else if (!robots) {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.append(meta);
  }
  const url = SITE_URL + route.path;
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
});

const failedPath = ref('');
onErrorCaptured(error => {
  console.error(error);
  failedPath.value = route.fullPath;
  return false;
});
onScopeDispose(router.onError((error, to) => {
  console.error(error);
  failedPath.value = to.fullPath;
}));
onScopeDispose(router.afterEach((_to, _from, failure) => {
  if (!failure) failedPath.value = '';
}));
function retry() {
  window.location.assign(router.resolve(failedPath.value).href);
}
</script>

<template>
  <div class="vi-root" :style="themeStyle" :data-vi-palette="theme.palette.name" data-vi-appearance="dark">
    <div class="workspace-backdrop">
      <div :class="['workspace-frame', surface, {'landing-site': home}]" data-vi-version="1.5.34" :data-vi-palette="theme.palette.name">
        <WorkspaceHeader v-if="!pitch"/>
        <main id="main-content" :class="pitch ? 'pitch-main' : home ? 'main-frame public-home' : 'main-frame'">
          <OrbitStatus v-if="failedPath" state="error" :title="t('页面加载失败','Unable to load this page')"
            :description="t('可以重新载入本地工作空间。','Try reloading the local workspace.')">
            <button class="orbit-nav-button" type="button" @click="retry"><RotateCcw :size="15"/>{{ t('重新尝试','Try again') }}</button>
          </OrbitStatus>
          <RouterView v-else v-slot="{Component}">
            <component v-if="Component" :is="Component" :key="route.path"/>
            <OrbitStatus v-else state="loading" :title="t('正在载入轨道工作空间…','Loading the orbit workspace…')"/>
          </RouterView>
        </main>
        <WorkspaceFooter v-if="!atlas && !pitch"/>
      </div>
    </div>
  </div>
</template>

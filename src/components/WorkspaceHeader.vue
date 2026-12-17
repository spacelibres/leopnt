<script setup lang="ts">
import {computed} from 'vue';
import {RouterLink, useRoute} from 'vue-router';
import {BookOpen, Check, Compass, Globe2, House, Languages, Layers3, Menu, Network, Presentation, ScanLine, Newspaper} from '@lucide/vue';
import {languages, locales, useLanguage} from '@/lib/i18n';
import {pageInfo} from '@/lib/site';
import {ATLAS_OVERVIEW_EVENT} from '@/lib/orbit-explorer';
import {PalettePicker, themeAsset, useTheme} from './theme-provider';
import {ToolbarMenu} from './toolbar-menu';

const icons = {'/': House, '/atlas': Network, '/console': Globe2, '/opportunities': ScanLine,
  '/guide': Compass, '/technology': Layers3, '/docs': BookOpen, '/pitch': Presentation, '/research': Newspaper};
const route = useRoute();
const theme = useTheme();
const language = useLanguage();
const {t, setLocale} = language;
const current = computed(() => languages[language.locale]);
const menuLabel = computed(() => {
  const active = pageInfo.find(page => page.path === route.path);
  return active ? t(active.name[0], active.name[1]) : t('菜单', 'Menu');
});
function selectPage(event: MouseEvent, path: string, navigate: (event: MouseEvent) => unknown) {
  if (path === '/atlas' && route.path === path && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    window.dispatchEvent(new Event(ATLAS_OVERVIEW_EVENT));
  } else {
    navigate(event);
  }
}
</script>

<template>
  <header class="workspace-header">
    <RouterLink class="workspace-brand" to="/" :aria-label="t('LEOPNT 首页','LEOPNT home')">
      <img :src="themeAsset(theme.palette.name,'icon-on-dark')" width="48" height="48" alt="">
      <span>LEO<b>PNT</b><small>{{ t('spacelibre · 低轨机会导航','spacelibre · LEO navigation') }}</small></span>
    </RouterLink>
    <div :key="route.path" class="workspace-tools">
      <ToolbarMenu class="workspace-navigation" :label="menuLabel">
        <template #trigger><Menu aria-hidden="true"/><span>{{ menuLabel }}</span></template>
        <nav class="workspace-route-list" :aria-label="t('主导航', 'Main navigation')">
          <RouterLink v-for="page in pageInfo" :key="page.path" :to="page.path" custom v-slot="{href, navigate, isExactActive}">
            <a :href="href" class="orbit-nav-button" :aria-current="isExactActive ? 'page' : undefined"
              @click="selectPage($event, page.path, navigate)">
              <component :is="icons[page.path]" aria-hidden="true"/><span>{{ t(page.name[0], page.name[1]) }}</span>
            </a>
          </RouterLink>
        </nav>
      </ToolbarMenu>
      <ToolbarMenu class="workspace-language" :label="t('选择语言','Choose a language')" close-on-mouse-leave>
        <template #trigger><Languages aria-hidden="true"/><span :lang="current.tag">{{ current.shortName }}</span></template>
        <div class="workspace-language-options" role="listbox" :aria-label="t('选择语言','Choose a language')">
          <button v-for="item in locales" :key="item" type="button" class="orbit-nav-button" role="option"
            :aria-selected="item === language.locale" @click="setLocale(item)">
            <span :lang="languages[item].tag">{{ languages[item].nativeName }}</span>
            <Check v-if="item === language.locale" aria-hidden="true"/>
          </button>
        </div>
      </ToolbarMenu>
      <PalettePicker/>
    </div>
  </header>
</template>

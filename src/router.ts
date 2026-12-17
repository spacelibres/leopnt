import {createRouter, createWebHistory} from 'vue-router';
import NotFound from './components/NotFound.vue';

export const router = createRouter({
  history: createWebHistory(),
  sensitive: true,
  routes: [
    {path: '/', component: () => import('./components/landing').then(m => m.Landing)},
    {path: '/atlas', component: () => import('./components/orbit-explorer').then(m => m.OrbitExplorer)},
    {path: '/console', component: () => import('./components/dashboard').then(m => m.Dashboard), props: {consoleMode: true}},
    {path: '/opportunities', component: () => import('./components/analysis').then(m => m.Analysis)},
    {path: '/guide', component: () => import('./components/home').then(m => m.Home)},
    {path: '/research', component: () => import('./components/ResearchChannel.vue')},
    {path: '/technology', component: () => import('./components/information').then(m => m.Technology)},
    {path: '/docs', component: () => import('./components/information').then(m => m.Documentation)},
    {path: '/pitch', component: () => import('./components/pitch-deck').then(m => m.PitchDeck)},
    {path: '/:pathMatch(.*)*', component: NotFound},
  ],
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    const element = to.hash && document.getElementById(to.hash.slice(1));
    if (to.path === '/technology' && from.path === to.path && element && element.matches('.pa-scene-detail')) return false;
    if (element) return {el: element};
    if (to.path !== from.path) return {top: 0};
  },
});


router.beforeEach(to => {
  const path = to.path === '/index.html' ? '/' : to.path.replace(/\/+$/, '') || '/';
  if (path !== to.path) return {path, query: to.query, hash: to.hash, replace: true};
});

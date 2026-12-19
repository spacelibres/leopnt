<script setup lang="ts">
import {computed, onBeforeUnmount, ref, watch} from 'vue';
import {useRoute, useRouter} from 'vue-router';
import {ArrowUpRight, ArrowRight, ArrowLeft, Search, BookOpen, Newspaper, Clock3, RefreshCw, FileDown, ChevronDown, Radio} from '@lucide/vue';
import {useLanguage, languages} from '@/lib/i18n';
import type {ResearchItem} from '../../server/research/feeds';
import './research-channel.css';

type Payload = {items: ResearchItem[]; total: number; updatedAt: string | null;
  stats: {all: number; papers: number; news: number; pdfs: number};
  sources: {name: string; status: string}[]};
const {t} = useLanguage();
const language = useLanguage();
const route = useRoute(); const router = useRouter();
const pageSize = 12;
const value = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : '';
const kind = computed(() => ['paper', 'news'].includes(value('kind')) ? value('kind') : '');
const q = computed(() => value('q').slice(0, 200));
const sort = computed(() => value('sort') === 'updated' ? 'updated' : 'published');
const page = computed(() => Math.min(100000, Math.max(1, Math.floor(Number(value('page'))) || 1)));
const search = ref(q.value); const loading = ref(true); const error = ref(''); const data = ref<Payload | null>(null);
let controller: AbortController | null = null;
const failedSources = computed(() => data.value?.sources.filter(s => s.status !== 'ok').length ?? 0);
const pages = computed(() => Math.max(1, Math.ceil((data.value?.total ?? 0) / pageSize)));
const stale = computed(() => data.value?.updatedAt && Date.now() - Date.parse(data.value.updatedAt) > 48 * 3600000);
const topics = [['Starlink', 'Starlink'], ['多普勒', 'Doppler'], ['精密定位', 'carrier phase'], ['韧性导航', 'resilien'], ['Xona Pulsar', 'Xona']] as const;
function date(value: string | null, withTime = false) {
  if (!value || !Number.isFinite(Date.parse(value))) return t('等待首次采集', 'Awaiting first collection');
  return new Intl.DateTimeFormat(languages[language.locale].tag, {timeZone: 'Asia/Shanghai', year: 'numeric', month: /^\d{4}$/.test(value) ? undefined : 'short', day: /^\d{4}(?:-\d{2})?$/.test(value) ? undefined : 'numeric',
    ...(withTime ? {hour: '2-digit', minute: '2-digit'} as const : {})}).format(new Date(value));
}
function update(changes: Record<string, string>) {
  const query = {...route.query, page: undefined, ...changes};
  return router.push({path: '/research', query: Object.fromEntries(Object.entries(query).filter(([, v]) => v !== '' && v !== undefined))});
}
function submit() { void update({q: search.value.trim()}); }
function reset() { search.value = ''; void update({q: '', kind: ''}); }
async function load() {
  controller?.abort(); const task = new AbortController(); controller = task;
  loading.value = true; error.value = ''; data.value = null;
  const params = new URLSearchParams({lang: language.locale, kind: kind.value, q: q.value, sort: sort.value, limit: String(pageSize), offset: String((page.value - 1) * pageSize)});
  try {
    const response = await fetch('/api/research?' + params, {signal: task.signal, cache: 'no-store'});
    if (!response.ok) throw new Error(String(response.status));
    const result: Payload = await response.json();
    if (!Array.isArray(result.items) || !result.stats || !Array.isArray(result.sources)) throw new Error('Invalid response');
    if (controller === task) data.value = result;
  } catch {
    if (!task.signal.aborted) error.value = t('暂时无法读取研究频道，请稍后重试。', 'Unable to load the research channel. Please try again.');
  } finally { if (controller === task) loading.value = false; }
}
watch(() => route.fullPath, (_next, previous) => {
  search.value = q.value;
  void load();
  if (previous && window.scrollY > 500) document.querySelector('.research-feed')?.scrollIntoView({block: 'start'});
}, {immediate: true});
onBeforeUnmount(() => controller?.abort());
watch(() => language.locale, () => {void load();});
const safeUrl = (url?: string) => { try {const u = new URL(url ?? ''); return ['https:', 'http:'].includes(u.protocol) ? u.href : undefined;} catch {return undefined;} };
function summary(item: ResearchItem) {
  if (item.introduction) return item.introduction.summary;
  if (item.kind === 'paper') return item.summary;
  const clean = item.summary.replace(/&nbsp;|&#160;|&#xA0;/gi, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const title = item.title.endsWith(' - ' + item.source) ? item.title.slice(0, -item.source.length - 3) : item.title;
  return [title, item.title, title + ' ' + item.source].includes(clean) ? '' : clean;
}
</script>

<template>
  <div class="research-channel">
    <section class="research-hero" aria-labelledby="research-title">
      <div class="research-eyebrow"><span></span> LEOPNT JOURNAL <i>/</i> {{ t('研究与报道', 'Research & news') }}</div>
      <h1 id="research-title">{{ t('看见低轨导航的', 'Follow the future of') }}<br><em>{{ t('下一步。', 'LEO navigation.') }}</em></h1>
      <p class="research-intro">{{ t('从一篇论文，到一次在轨验证。持续关注全球低轨定位、导航与授时的新想法、新证据和新进展。', 'From a research paper to an in-orbit demonstration. Follow new ideas, evidence and developments in low Earth orbit positioning, navigation and timing.') }}</p>
      <div class="research-masthead">
        <span><Radio :size="15"/>{{ t('每日更新', 'Updated daily') }} <b>09:00</b> <small>UTC+8</small></span>
        <span><Clock3 :size="14"/>{{ date(data?.updatedAt ?? null, true) }}<small v-if="data?.updatedAt">{{ t('北京时间', 'Beijing time') }}</small></span>
      </div>
    </section>

    <div class="research-layout">
      <section class="research-feed" :aria-label="t('论文与报道列表', 'Papers and news')" :aria-busy="loading">
        <div class="research-filter-bar">
          <nav class="research-tabs" :aria-label="t('内容分类', 'Content type')">
            <button v-for="tab in [{id: '', zh: '全部', en: 'All', count: data?.stats.all}, {id: 'paper', zh: '论文', en: 'Papers', count: data?.stats.papers}, {id: 'news', zh: '报道', en: 'News', count: data?.stats.news}]" :key="tab.id"
              type="button" :aria-current="kind === tab.id ? 'page' : undefined" @click="update({kind: tab.id})">{{ t(tab.zh, tab.en) }}<span v-if="tab.count !== undefined">{{ tab.count }}</span></button>
          </nav>
          <label class="research-sort"><span class="research-sr-only">{{ t('排序方式', 'Sort by') }}</span><select :value="sort" @change="update({sort: ($event.target as HTMLSelectElement).value})"><option value="published">{{ t('最新发表', 'Newest published') }}</option><option value="updated">{{ t('最近修订', 'Recently updated') }}</option></select><ChevronDown :size="14"/></label>
        </div>
        <form class="research-search" role="search" @submit.prevent="submit">
          <Search :size="19" aria-hidden="true"/><input v-model="search" type="search" maxlength="200" :aria-label="t('搜索论文与报道', 'Search papers and news')" :placeholder="t('搜索标题、作者、来源或关键词…', 'Search titles, authors, sources or keywords…')">
          <button type="submit">{{ t('搜索', 'Search') }}<ArrowRight :size="16"/></button>
        </form>
        <div v-if="q" class="research-query"><span>{{ t('搜索结果', 'Results for') }} <b>“{{ q }}”</b><template v-if="data"> · {{ data.total }} {{ t('条', 'results') }}</template></span><button type="button" @click="update({q: ''})">{{ t('清除搜索', 'Clear search') }}</button></div>

        <div v-if="loading" class="research-state" role="status"><RefreshCw class="research-loading" :size="24"/><h2>{{ t('正在整理研究与报道…', 'Loading research and news…') }}</h2><p>{{ t('新观点与新证据，即将呈现。', 'New ideas and evidence, in one place.') }}</p></div>
        <div v-else-if="error" class="research-state" role="alert"><BookOpen :size="26"/><h2>{{ error }}</h2><button type="button" class="orbit-nav-button" @click="load"><RefreshCw :size="16"/>{{ t('重新加载', 'Try again') }}</button></div>
        <div v-else-if="!data?.items.length" class="research-state" role="status"><Search :size="26"/><h2>{{ data?.stats.all ? t('暂时没有匹配的内容', 'No matching results') : t('研究频道正在积累第一批内容', 'The first collection is on its way') }}</h2><p>{{ data?.stats.all ? t('试试更短的关键词，或切换内容分类。', 'Try a shorter keyword or another content type.') : t('每日采集完成后，论文和报道会自动出现在这里。', 'Papers and news will appear here after the daily collection.') }}</p><button v-if="q || kind" type="button" class="orbit-nav-button" @click="reset">{{ t('查看全部内容', 'View all content') }}<ArrowRight :size="16"/></button><button v-else-if="page > 1" type="button" class="orbit-nav-button" @click="update({page: '1'})">{{ t('返回第一页', 'First page') }}</button></div>
        <template v-else>
          <article v-for="(item, index) in data.items" :key="item.id" class="research-article">
            <div class="research-item-meta"><span class="research-index">{{ String((page - 1) * pageSize + index + 1).padStart(2, '0') }}</span><span class="research-kind" :class="item.kind"><component :is="item.kind === 'paper' ? BookOpen : Newspaper" :size="13"/>{{ item.kind === 'paper' ? t('研究论文', 'Research paper') : t('行业报道', 'News & developments') }}</span><span>{{ item.source }}</span><time :datetime="item.published">{{ date(item.published) }}</time></div>
            <h2 dir="auto"><a :href="safeUrl(item.url)" target="_blank" rel="noopener noreferrer">{{ item.introduction?.title ?? item.title }}<ArrowUpRight :size="20" aria-hidden="true"/></a></h2>
            <p v-if="item.introduction && item.introduction.title !== item.title" class="research-original-title" lang="en">{{ item.title }}</p>
            <p v-if="item.authors?.length" class="research-authors">{{ item.authors.slice(0, 4).join(' · ') }}<span v-if="item.authors.length > 4"> {{ t('等', 'et al.') }}</span></p>
            <p class="research-excerpt" dir="auto">{{ summary(item) || t('来源未提供详细摘要，前往原文了解报道背景与细节。', 'No detailed summary was provided. Visit the original source for the full context.') }}</p>
            <p class="research-translation-note">{{ item.introduction ? t('机器翻译简介 · 请结合原文阅读', 'Machine-translated introduction · Check the original source') : t('简介翻译尚未完成 · 当前显示原文', 'Introduction translation pending · Showing original text') }}<span v-if="item.introduction?.basis === 'headline'"> · {{ t('基于来源标题', 'Based on the source title') }}</span></p>
            <div class="research-article-footer">
              <details v-if="summary(item)" class="research-abstract"><summary>{{ t('简介与原始摘要', 'Introduction & original abstract') }}<ChevronDown :size="14"/></summary><div><p>{{ summary(item) }}</p><template v-if="item.summary && item.introduction && item.kind === 'paper'"><h3>{{ t('原始摘要', 'Original abstract') }}</h3><p dir="auto">{{ item.summary }}</p></template><small>{{ t('简介根据来源摘要或标题翻译，未经人工学术审校。研究结论与适用条件以原文为准。', 'Introductions are translated from source abstracts or headlines, without academic review. Refer to the original for findings and conditions.') }}</small></div></details>
              <div class="research-links"><a v-if="safeUrl(item.pdfUrl)" :href="safeUrl(item.pdfUrl)" target="_blank" rel="noopener noreferrer"><FileDown :size="15"/> PDF <span>{{ t('原文', 'source') }}</span></a><a :href="safeUrl(item.url)" target="_blank" rel="noopener noreferrer">{{ t('阅读原文', 'Original source') }}<ArrowUpRight :size="15"/></a></div>
            </div>
            <small v-if="item.version" class="research-version">arXiv:{{ item.version }}<template v-if="item.updated !== item.published"> · {{ t('更新于', 'Updated') }} {{ date(item.updated) }}</template></small>
          </article>
          <nav v-if="pages > 1" class="research-pagination" :aria-label="t('分页', 'Pagination')"><button type="button" :disabled="page <= 1" @click="update({page: String(page - 1)})"><ArrowLeft :size="16"/>{{ t('上一页', 'Previous') }}</button><span>{{ page }} <i>/</i> {{ pages }}</span><button type="button" :disabled="page >= pages" @click="update({page: String(page + 1)})">{{ t('下一页', 'Next') }}<ArrowRight :size="16"/></button></nav>
        </template>
      </section>

      <aside class="research-sidebar" :aria-label="t('频道信息', 'About this channel')">
        <section class="research-observatory"><span class="research-side-label">{{ t('持续积累，持续看见', 'An evolving collection') }}</span><div class="research-totals"><div><b>{{ data?.stats.papers ?? '—' }}</b><span>{{ t('研究论文', 'Research papers') }}</span></div><div><b>{{ data?.stats.news ?? '—' }}</b><span>{{ t('行业报道', 'News articles') }}</span></div></div><p v-if="data">{{ data.stats.pdfs }} {{ t('份论文 PDF 已归档', 'paper PDFs archived') }}</p></section>
        <section class="research-topics"><h2>{{ t('正在关注', 'In focus') }}</h2><button v-for="topic in topics" :key="topic[1]" type="button" @click="update({q: topic[1]})">{{ t(topic[0], topic[1]) }}<ArrowUpRight :size="15"/></button></section>
        <section class="research-about"><h2>{{ t('让进展有据可循。', 'Follow the evidence.') }}</h2><p>{{ t('收录低轨机会导航、专用导航星座、定位增强、信号与接收机等方向的公开论文和报道，保留原始来源。', 'Public papers and news on signals of opportunity, dedicated navigation constellations, augmentation, signals and receivers, with original sources.') }}</p><p>{{ t('论文、实验与行业宣称各有边界。厘米级精度需要结合测量条件判断，收录不代表独立验证或推荐。', 'Papers, experiments and industry claims have different limits. Accuracy depends on test conditions. Inclusion is not independent validation or endorsement.') }}</p><p class="research-coverage">{{ t('基于公开来源持续补充，无法穷尽全球全部资料。', 'An expanding collection of public sources, not an exhaustive global archive.') }}</p></section>
        <div v-if="failedSources || stale" class="research-source-note" role="status"><Clock3 :size="16"/><p>{{ stale ? t('最近一次完成采集距今已超过48小时，当前展示已有归档。', 'The last completed collection is over 48 hours old. Existing records remain available.') : t(`有${failedSources}个来源暂时未更新，已有内容仍可阅读。`, `${failedSources} sources could not be updated. Existing content is available.`) }}</p></div>
      </aside>
    </div>
  </div>
</template>

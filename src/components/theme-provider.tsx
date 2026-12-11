import { computed, defineComponent, ref, watchEffect } from 'vue';
import { Palette, Check } from '@lucide/vue';
import presets from '../../public/brand/palette-tokens.json';
import { useLanguage } from '@/lib/i18n';
import { ToolbarMenu } from './toolbar-menu';

const labels = [['电光蓝','Electric Blue'],['极光薄荷','Aurora Mint'],['星云紫','Nebula Purple'],['太阳橙','Solar Orange'],['深空青','Deep Space Teal'],['未来青柠','Future Lime']] as const;
const index = ref(0);
const palette = computed(() => presets[index.value]);
export const themeStyle = computed(() => Object.fromEntries(
  Object.entries(palette.value.colors).map(([key, value]) => [
    '--' + key.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), value,
  ]),
));
export const themeAsset = (name: string, file: string) => `/brand/${name}/${file}.svg`;
export const isReadingPage = (path: string) => ['/', '/guide', '/technology', '/docs'].includes(path);

function validIndex(value: number) {
  return Number.isInteger(value) && value >= 0 && value < presets.length;
}

export function initializeTheme() {
  try {
    const saved = Number(localStorage.getItem('LEOPNT-palette'));
    if (validIndex(saved)) index.value = saved;
  } catch {}
  watchEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = themeAsset(palette.value.name, 'icon-on-dark');
  });
}

function setPalette(next: number) {
  if (!validIndex(next)) return;
  index.value = next;
  try { localStorage.setItem('LEOPNT-palette', String(next)); } catch {}
}
export const useTheme = () => ({get palette() { return palette.value; }, setPalette});

export const PalettePicker = defineComponent({
  setup() {
    const { t } = useLanguage();
    return () => <ToolbarMenu class="workspace-palette" label={t('选择网站配色','Choose a color palette')} closeOnMouseLeave
      trigger={<><Palette aria-hidden="true"/><span>{t('配色','Palette')}</span></>}>
      <div class="workspace-palette-options">{presets.map((item, i) =>
        <button key={item.name} type="button" class="orbit-nav-button"
          aria-label={t(`切换${labels[i][0]}配色`, `Use ${labels[i][1]} palette`)}
          aria-pressed={palette.value.name === item.name} onClick={() => setPalette(i)}>
          <i style={{background: `linear-gradient(135deg,${item.colors.primary} 50%,${item.colors.secondary} 50%)`}}/>
          {t(labels[i][0], labels[i][1])}{palette.value.name === item.name && <Check/>}
        </button>)}</div>
    </ToolbarMenu>;
  },
});

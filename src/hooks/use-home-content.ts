import {computed} from 'vue';
import {buildHomeContent} from '@/lib/home-content';
import {useLanguage} from '@/lib/i18n';
export function useHomeContent() {
  const {t} = useLanguage();
  return computed(() => buildHomeContent(t));
}

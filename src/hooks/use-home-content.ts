'use client';

import {useMemo} from 'react';
import {buildHomeContent} from '@/lib/home-content';
import {useLanguage} from '@/lib/i18n';

export function useHomeContent() {
  const {t} = useLanguage();
  return useMemo(() => buildHomeContent(t), [t]);
}

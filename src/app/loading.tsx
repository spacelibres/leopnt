'use client';

import { OrbitStatus } from '@/components/orbit-status';
import {useLanguage} from '@/lib/i18n';

export default function Loading() {
  const {t} = useLanguage();
  return <OrbitStatus state="loading" title={t('正在载入轨道工作空间…','Loading the orbit workspace…')} />;
}

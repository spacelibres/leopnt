'use client';

import { RotateCcw } from 'lucide-react';
import { OrbitStatus } from '@/components/orbit-status';
import {useLanguage} from '@/lib/i18n';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const {t} = useLanguage();
  return <OrbitStatus state="error" title={t('页面加载失败','Unable to load this page')} description={t('可以重新载入本地工作空间。','Try reloading the local workspace.')}>
    <button type="button" className="orbit-nav-button" onClick={reset}><RotateCcw size={15} />{t('重新尝试','Try again')}</button>
  </OrbitStatus>;
}

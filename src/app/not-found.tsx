'use client';

import Link from 'next/link';
import {useLanguage} from '@/lib/i18n';
import { ArrowLeft } from 'lucide-react';
import { OrbitStatus } from '@/components/orbit-status';

export default function NotFound() {
  const {t} = useLanguage();
  return <OrbitStatus state="missing" title={t('404 · 找不到这个页面','404 · Page not found')} description={t('请检查地址，或返回图谱继续查看星链轨道。','Check the address or return to the atlas to explore Starlink orbits.')}>
    <Link className="orbit-nav-button" href="/atlas"><ArrowLeft size={15} />{t('返回星链轨道图谱','Return to the orbit atlas')}</Link>
  </OrbitStatus>;
}

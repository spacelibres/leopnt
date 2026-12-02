import {OrbitExplorer} from '@/components/orbit-explorer';
import {pageMetadata} from '@/lib/site';

export const metadata = pageMetadata('/atlas', '星链轨道图谱');

export default function AtlasPage() {
  return <OrbitExplorer/>;
}

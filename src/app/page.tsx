import {Landing} from '@/components/landing';
import {pageMetadata} from '@/lib/site';
import '@/components/public-atlas.css';
import './landing-frame.css';
import './landing.css';
import './landing-content.css';

export const metadata = pageMetadata('/');
export default function Page() {
  return <Landing/>;
}

import {PitchDeck} from '@/components/pitch-deck';
import {pageMetadata} from '@/lib/site';

export const metadata = pageMetadata('/pitch', 'LEO-PNT 路演');

export default function PitchPage() {
  return <PitchDeck/>;
}

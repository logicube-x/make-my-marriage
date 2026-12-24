import type { Metadata } from 'next';
import { GuestWatchView } from '@/modules/site/components/guest-watch-view';

export const metadata: Metadata = {
  title: 'Watch Live — Make My Marriage',
  referrer: 'no-referrer',
};

export default function WatchPage() {
  return <GuestWatchView />;
}

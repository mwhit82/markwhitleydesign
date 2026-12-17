import type { Metadata, Viewport } from 'next';
import Game from '@/components/hallowseve26/client';
export const metadata: Metadata = {
  title: 'Santa’s Village | Mark Whitley',
  description: 'Build a Christmas market by day. Defend it with a toy army by night.',
  openGraph: { title: 'Santa’s Village', images: ['/hallowseve26/village-market.webp'] },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0c2039',
};
export default function HallowsEve26Page() {
  return <Game />;
}

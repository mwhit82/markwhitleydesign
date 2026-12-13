import type { Metadata, Viewport } from 'next';
import Mine from '@/components/mine/client';
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0e1116',
};
export const metadata: Metadata = {
  title: 'Untitled Mine Game | Mark Whitley',
  description: 'Explore five caves as a slime. Hide from walking Wardens, collect 15 minerals and sell your haul for XP, upgrades and new colours.',
  alternates: { canonical: '/playground/untitled-mine-game' },
};
export default function MinePage() {
  return <Mine />;
}

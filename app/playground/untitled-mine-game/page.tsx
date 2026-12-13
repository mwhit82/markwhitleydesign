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
  description: 'Explore three caves as a yellow slime, mine rare crystals and sell your haul to a soundtrack of swinging jazz.',
  alternates: { canonical: '/playground/untitled-mine-game' },
};
export default function MinePage() {
  return <Mine />;
}

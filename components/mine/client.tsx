'use client';
import dynamic from 'next/dynamic';
const Mine = dynamic(() => import('./game'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: '100dvh',
        background: '#101318',
        color: 'white',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      Starting the lift…
    </div>
  ),
});
export default Mine;

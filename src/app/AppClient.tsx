'use client';
import dynamic from 'next/dynamic';

const App = dynamic(() => import('../App'), { ssr: false });

export default function AppClient({ initialSettings }: { initialSettings?: any }) {
  return <App initialSettings={initialSettings} />;
}

import type { Metadata, Viewport } from 'next';
import { Caveat, Fraunces, Nunito } from 'next/font/google';
import Snowfall from '@/components/Snowfall';
import './globals.css';

const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', axes: ['SOFT', 'WONK', 'opsz'] });
const nunito = Nunito({ subsets: ['latin'], variable: '--font-nunito' });
const caveat = Caveat({ subsets: ['latin'], variable: '--font-caveat' });

export const metadata: Metadata = {
  title: 'pick! — live gift exchange draw',
  description:
    'A cozy, no-login Exchange Gift / Secret Santa bowl. Share one link, fold your slip, and draw names together in real time.',
};

export const viewport: Viewport = {
  themeColor: '#FDF8F2',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${nunito.variable} ${caveat.variable}`}>
      <body className="font-sans antialiased">
        <Snowfall />
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}

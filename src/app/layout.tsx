import type { Metadata } from 'next';
import { CafeBackground } from '@/components/CafeBackground';
import './globals.css';

export const metadata: Metadata = {
  title: 'SPICE KITCHEN — Tea Shop Website, Counter Tablet, Billing & Admin',
  description:
    'Complete tea shop & café platform for SPICE KITCHEN: live menu website, counter self-order tablet with voice alerts, kitchen & billing POS, and admin dashboard.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="relative min-h-full bg-[#FFF8F6] text-[#1B1112] font-sans selection:bg-[#FAC50F]/45 selection:text-[#1B1112]">
        <CafeBackground />
        <div className="relative z-10 min-h-full">{children}</div>
      </body>
    </html>
  );
}

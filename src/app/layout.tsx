import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SPICE KITCHEN — Tea Shop Website, Counter Tablet, Billing & Admin',
  description:
    'Complete tea shop & café platform for SPICE KITCHEN: live menu website, counter self-order tablet with voice alerts, kitchen & billing POS, and admin dashboard.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#FAF6F0] text-[#1C1613] font-sans selection:bg-amber-200 selection:text-amber-950">
        {children}
      </body>
    </html>
  );
}

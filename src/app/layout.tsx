import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'SPICE KITCHEN — Tea Shop Website, Counter Tablet, Billing & Admin',
  description:
    'Complete tea shop & café platform for SPICE KITCHEN in Pammal, Chennai: live menu website, counter self-order tablet with voice alerts, kitchen & billing POS, and admin dashboard.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="relative min-h-full overflow-x-hidden bg-[#FFF8F6] text-[#1B1112] font-sans selection:bg-[#FAC50F]/45 selection:text-[#1B1112]">
        <div className="relative z-10 min-h-full overflow-x-clip">{children}</div>
      </body>
    </html>
  );
}

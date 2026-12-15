'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Coffee, LayoutDashboard, ReceiptText, Store, Tablet } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Website', icon: Store },
  { href: '/kiosk', label: 'Counter Tablet', icon: Tablet },
  { href: '/pos', label: 'Billing & Kitchen', icon: ReceiptText },
  { href: '/admin', label: 'Admin Panel', icon: LayoutDashboard },
];

export function AppNav({ shopName = 'SPICE KITCHEN' }: { shopName?: string }) {
  const pathname = usePathname();

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#E7DDD0] bg-[#FAF6F0]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2A1B12] text-amber-300 shadow-sm transition-transform group-hover:scale-105">
            <Coffee className="h-5 w-5" />
          </span>
          <div>
            <div className="font-display text-lg font-bold tracking-tight text-[#1C1613]">
              {shopName}
            </div>
            <div className="text-[11px] font-medium uppercase tracking-widest text-[#7A6658]">
              Chai • Chaats • Counter POS
            </div>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#EFE6DA] p-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  active
                    ? 'bg-[#2A1B12] text-amber-200 shadow-sm'
                    : 'text-[#5C4B3F] hover:bg-white/70 hover:text-[#1C1613]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Coffee, Eye, LayoutDashboard, ReceiptText, Store, Tablet } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Website', icon: Store },
  { href: '/kiosk', label: 'Counter Tablet', icon: Tablet },
  { href: '/pos', label: 'Billing & Kitchen', icon: ReceiptText },
  { href: '/admin', label: 'Admin Panel', icon: LayoutDashboard },
  { href: '/preview', label: 'Preview', icon: Eye },
];

function subscribeNoop() {
  return () => {};
}

function getIsEmbedded(): boolean {
  if (typeof window === 'undefined') return false;
  return window.self !== window.top;
}

function getServerEmbedded(): boolean {
  return false;
}

export function AppNav({ shopName = 'SPICE KITCHEN' }: { shopName?: string }) {
  const pathname = usePathname();
  const isEmbedded = useSyncExternalStore(subscribeNoop, getIsEmbedded, getServerEmbedded);
  const visibleItems = isEmbedded
    ? NAV_ITEMS.filter((item) => item.href !== '/preview')
    : NAV_ITEMS;

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#F1D8D6] bg-white/95 backdrop-blur-md">
      {/* Subtle SpiceJet Red-Orange-Gold top accent line */}
      <div className="h-1 w-full bg-gradient-to-r from-[#C30B12] via-[#F7941D] to-[#FAC50F]" />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C30B12] text-[#FAC50F] shadow-sm transition-transform group-hover:scale-105">
            <Coffee className="h-5 w-5" />
          </span>
          <div>
            <div className="font-display text-lg font-bold tracking-tight text-[#C30B12]">
              {shopName}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#6B4C4E]">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#C30B12]" />
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#F7941D]" />
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#FAC50F]" />
              <span>Chai &bull; Chaats &bull; Counter POS</span>
            </div>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#FFF1EE] p-1 ring-1 ring-[#F5D6D3]">
          {visibleItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  active
                    ? 'bg-[#C30B12] text-white shadow-sm'
                    : 'text-[#5C3A3D] hover:bg-white hover:text-[#C30B12]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#FAC50F]' : ''}`} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

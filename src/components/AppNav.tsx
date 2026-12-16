'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Coffee, LayoutDashboard, ReceiptText, Store, Tablet } from 'lucide-react';
import { useAppLanguage } from '@/lib/i18n';
import { LanguageToggle } from './LanguageToggle';

const NAV_ITEMS = [
  { href: '/', label: 'Website', labelTa: 'முகப்பு', icon: Store },
  { href: '/kiosk', label: 'Counter Tablet', labelTa: 'கவுண்டர் ஆர்டர்', icon: Tablet },
  { href: '/pos', label: 'Billing & Kitchen', labelTa: 'பில்லிங் & சமையலறை', icon: ReceiptText },
  { href: '/admin', label: 'Admin Panel', labelTa: 'நிர்வாகம்', icon: LayoutDashboard },
];

export function AppNav({ shopName = 'SPICE KITCHEN' }: { shopName?: string }) {
  const pathname = usePathname();
  const [lang] = useAppLanguage();

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#F1D8D6] bg-white/95 backdrop-blur-md">
      {/* Subtle SpiceJet Red-Orange-Gold top accent line */}
      <div className="h-1 w-full bg-gradient-to-r from-[#C30B12] via-[#F7941D] to-[#FAC50F]" />
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-3 py-2.5 sm:px-6 md:flex-row md:items-center md:justify-between md:py-3">
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="group flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C30B12] text-[#FAC50F] shadow-sm transition-transform group-hover:scale-105 sm:h-10 sm:w-10">
              <Coffee className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="truncate font-display text-base font-bold tracking-tight text-[#C30B12] sm:text-lg">
                {shopName}
              </div>
              <div className="hidden items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#6B4C4E] sm:flex">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#C30B12]" />
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#F7941D]" />
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#FAC50F]" />
                <span>Chai &bull; Chaats &bull; Pammal POS</span>
              </div>
            </div>
          </Link>

          <div className="md:hidden">
            <LanguageToggle />
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 md:justify-end">
          <nav className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-[#FFF1EE] p-1 ring-1 ring-[#F5D6D3] sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            {NAV_ITEMS.map(({ href, label, labelTa, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all sm:justify-start lg:px-3.5 lg:py-2 lg:text-sm ${
                    active
                      ? 'bg-[#C30B12] text-white shadow-sm'
                      : 'text-[#5C3A3D] hover:bg-white hover:text-[#C30B12]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 shrink-0 lg:h-4 lg:w-4 ${active ? 'text-[#FAC50F]' : ''}`} />
                  <span className="truncate">{lang === 'ta' ? labelTa : label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="hidden shrink-0 md:block">
            <LanguageToggle />
          </div>
        </div>
      </div>
    </header>
  );
}

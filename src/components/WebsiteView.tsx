'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Clock,
  Coffee,
  Flame,
  MapPin,
  Phone,
  Search,
  Sparkles,
  Tablet,
  Volume2,
} from 'lucide-react';
import { AppNav } from './AppNav';
import { DietaryDot } from './DietaryDot';
import { formatINR, type PublicShopSettings } from '@/lib/client-api';
import { SECTION_ORDER } from '@/lib/menu-seed';
import type { DietaryType, MenuItem } from '@/lib/types';

export function WebsiteView({
  initialMenu,
  settings,
}: {
  initialMenu: MenuItem[];
  settings: PublicShopSettings;
}) {
  const [search, setSearch] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<'all' | DietaryType>('all');
  const [activeSection, setActiveSection] = useState<string>('All');

  const sections = useMemo(() => {
    const present = new Set(initialMenu.map((m) => m.section));
    const ordered = SECTION_ORDER.filter((s) => present.has(s));
    for (const s of present) {
      if (!ordered.includes(s)) ordered.push(s);
    }
    return ordered;
  }, [initialMenu]);

  const featuredItems = useMemo(
    () => initialMenu.filter((m) => m.featured && m.available).slice(0, 8),
    [initialMenu]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialMenu.filter((item) => {
      if (activeSection !== 'All' && item.section !== activeSection) return false;
      if (dietaryFilter !== 'all' && item.dietary !== dietaryFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.section.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [initialMenu, activeSection, dietaryFilter, search]);

  const groupedMenu = useMemo(() => {
    const groups = new Map<string, MenuItem[]>();
    for (const item of filteredItems) {
      const list = groups.get(item.section) ?? [];
      list.push(item);
      groups.set(item.section, list);
    }
    const orderedEntries: Array<[string, MenuItem[]]> = [];
    for (const sec of sections) {
      const list = groups.get(sec);
      if (list && list.length > 0) orderedEntries.push([sec, list]);
    }
    for (const [sec, list] of groups.entries()) {
      if (!sections.includes(sec)) orderedEntries.push([sec, list]);
    }
    return orderedEntries;
  }, [filteredItems, sections]);

  return (
    <div className="min-h-screen bg-[#FFF8F6]">
      {/* Announcement Ribbon */}
      {settings.heroBanner ? (
        <div className="bg-[#C30B12] px-4 py-2 text-center text-xs font-medium text-white sm:text-sm">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#FAC50F]" />
            {settings.heroBanner}
          </span>
        </div>
      ) : null}

      <AppNav shopName={settings.shopName} />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#F1D8D6] bg-gradient-to-br from-[#FFFFFF] via-[#FFF4F2] to-[#FFE6E2]">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F7941D]/55 bg-[#FFF3D6] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#8F2800]">
              <Coffee className="h-3.5 w-3.5" />
              Freshly Brewed & Made to Order
            </div>
            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-[#1B1112] sm:text-5xl lg:text-6xl">
              {settings.shopName}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5C3A3D] sm:text-lg">
              {settings.tagline}. Customize every cup—low sugar, no sugar, ginger punch, or extra
              ice—straight on our counter tablet and hear your order called live when it&apos;s piping
              hot.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#live-menu"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#C30B12] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-red-950/15 transition hover:bg-[#9B080E]"
              >
                <Flame className="h-4 w-4 text-[#FAC50F]" />
                Explore Live Menu ({initialMenu.length} Items)
              </a>
              <Link
                href="/kiosk"
                className="inline-flex items-center gap-2 rounded-2xl border border-[#E6C2BF] bg-white px-6 py-3.5 text-sm font-bold text-[#1B1112] shadow-xs transition hover:border-[#C30B12] hover:bg-[#FFF5F3]"
              >
                <Tablet className="h-4 w-4 text-[#C30B12]" />
                Open Counter Tablet
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-6 text-xs font-medium text-[#6B4C4E] sm:text-sm">
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#C30B12]" />
                {settings.openHours}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#C30B12]" />
                {settings.address}
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-[#C30B12]" />
                {settings.phone}
              </span>
            </div>
          </div>

          {/* Right Highlight Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6 shadow-xl shadow-red-950/5">
              <div className="flex items-center justify-between border-b border-[#FFF1EE] pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#C30B12]">
                    Counter Specials
                  </span>
                  <h2 className="font-display text-2xl font-bold text-[#1B1112]">
                    Quick Chai & Bites
                  </h2>
                </div>
                <span className="rounded-xl bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                  Live Prices
                </span>
              </div>

              <div className="mt-4 divide-y divide-[#F9E4E2]">
                {featuredItems.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-2.5">
                      <DietaryDot dietary={item.dietary} />
                      <div>
                        <div className="text-sm font-semibold text-[#1B1112]">{item.name}</div>
                        <div className="text-xs text-[#916E71]">{item.section}</div>
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#C30B12]">
                      {formatINR(item.price)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-2xl bg-[#FFF8F6] p-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-[#FFEBD2] p-2 text-[#C30B12]">
                    <Volume2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1B1112]">
                      Counter Tablet + Voice Pickup
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#6B4C4E]">
                      Add your items on the counter tablet with custom sugar &amp; ice notes. When
                      our team finishes preparing, the tablet announces your Order ID aloud!
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Favorites Strip */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#C30B12]">
              House Favorites
            </span>
            <h2 className="mt-1 font-display text-3xl font-bold text-[#1B1112]">
              Most Loved at {settings.shopName}
            </h2>
          </div>
          <Link
            href="/kiosk"
            className="text-sm font-bold text-[#C30B12] underline-offset-4 hover:underline"
          >
            Order on Counter Tablet &rarr;
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-[#F1D8D6] bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#FFF8F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#7D5B5E]">
                    {item.section}
                  </span>
                  <DietaryDot dietary={item.dietary} />
                </div>
                <h3 className="mt-3 text-base font-bold text-[#1B1112]">{item.name}</h3>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#F9E4E2] pt-3">
                <span className="font-mono text-base font-bold text-[#C30B12]">
                  {formatINR(item.price)}
                </span>
                <Link
                  href="/kiosk"
                  className="rounded-xl bg-[#FFEBD2] px-3 py-1.5 text-xs font-bold text-[#5C1A00] transition hover:bg-[#FCD800]"
                >
                  Order at Counter
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Full Interactive Menu */}
      <section id="live-menu" className="border-t border-[#F1D8D6] bg-white/70 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#C30B12]">
                Synced Live From Admin
              </span>
              <h2 className="mt-1 font-display text-3xl font-bold text-[#1B1112]">
                Complete Menu
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#916E71]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search chai, chaat, pizza..."
                  className="w-full rounded-xl border border-[#ECCACA] bg-white py-2.5 pr-4 pl-10 text-sm text-[#1B1112] outline-none focus:border-[#C30B12]"
                />
              </div>
              {(['all', 'veg', 'egg', 'non-veg'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setDietaryFilter(type)}
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-bold capitalize transition ${
                    dietaryFilter === type
                      ? 'bg-[#C30B12] text-white'
                      : 'border border-[#ECCACA] bg-white text-[#5C3A3D] hover:bg-[#FFF8F6]'
                  }`}
                >
                  {type === 'all' ? 'All Items' : type}
                </button>
              ))}
            </div>
          </div>

          {/* Section Filter Pills */}
          <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setActiveSection('All')}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                activeSection === 'All'
                  ? 'bg-[#C30B12] text-white'
                  : 'border border-[#F1D8D6] bg-white text-[#5C3A3D] hover:bg-[#FFF7E8]'
              }`}
            >
              All Sections ({initialMenu.length})
            </button>
            {sections.map((sec) => (
              <button
                key={sec}
                onClick={() => setActiveSection(sec)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                  activeSection === sec
                    ? 'bg-[#C30B12] text-white'
                    : 'border border-[#F1D8D6] bg-white text-[#5C3A3D] hover:bg-[#FFF7E8]'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>

          {/* Grouped Sections */}
          {groupedMenu.length === 0 ? (
            <div className="mt-8 rounded-3xl border border-dashed border-[#E6C2BF] bg-white p-12 text-center">
              <p className="text-sm font-semibold text-[#6B4C4E]">
                No menu items match your current filter.
              </p>
            </div>
          ) : (
            <div className="mt-8 space-y-10">
              {groupedMenu.map(([section, items]) => (
                <div key={section}>
                  <div className="mb-4 flex items-center justify-between border-b border-[#F1D8D6] pb-2">
                    <h3 className="font-display text-2xl font-bold text-[#1B1112]">{section}</h3>
                    <span className="text-xs font-semibold text-[#916E71]">
                      {items.length} items
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between rounded-2xl border p-4 transition ${
                          item.available
                            ? 'border-[#F1D8D6] bg-white hover:border-[#F7941D]'
                            : 'border-stone-200 bg-stone-100/70 opacity-65'
                        }`}
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-2">
                            <DietaryDot dietary={item.dietary} />
                            <span className="truncate text-sm font-bold text-[#1B1112]">
                              {item.name}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {item.isAddon ? (
                              <span className="rounded-md bg-[#FFEBD2] px-2 py-0.5 text-[10px] font-bold text-[#8F2800]">
                                Add-on
                              </span>
                            ) : null}
                            {!item.available ? (
                              <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                                Sold Out
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="shrink-0 font-mono text-base font-bold text-[#C30B12]">
                          {formatINR(item.price)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#F1D8D6] bg-[#C30B12] py-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <div className="font-display text-2xl font-bold text-white">
              {settings.shopName}
            </div>
            <p className="mt-1 text-xs text-white/80">
              {settings.address} &bull; {settings.openHours} &bull; {settings.phone}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <Link href="/kiosk" className="rounded-xl bg-white/10 px-3.5 py-2 hover:bg-white/20">
              Counter Tablet
            </Link>
            <Link href="/pos" className="rounded-xl bg-white/10 px-3.5 py-2 hover:bg-white/20">
              Billing &amp; Kitchen POS
            </Link>
            <Link href="/admin" className="rounded-xl bg-white/10 px-3.5 py-2 hover:bg-white/20">
              Admin Panel
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

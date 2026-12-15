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
    <div className="min-h-screen bg-[#FAF6F0]">
      {/* Announcement Ribbon */}
      {settings.heroBanner ? (
        <div className="bg-[#2A1B12] px-4 py-2 text-center text-xs font-medium text-amber-200 sm:text-sm">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            {settings.heroBanner}
          </span>
        </div>
      ) : null}

      <AppNav shopName={settings.shopName} />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E7DDD0] bg-gradient-to-br from-[#FFFDF9] via-[#FAF3E8] to-[#F3E6D4]">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/80 bg-amber-100/70 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-900">
              <Coffee className="h-3.5 w-3.5" />
              Freshly Brewed & Made to Order
            </div>
            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-[#1C1613] sm:text-5xl lg:text-6xl">
              {settings.shopName}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5C4B3F] sm:text-lg">
              {settings.tagline}. Customize every cup—low sugar, no sugar, ginger punch, or extra
              ice—straight on our counter tablet and hear your order called live when it&apos;s piping
              hot.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#live-menu"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#2A1B12] px-6 py-3.5 text-sm font-bold text-amber-200 shadow-lg shadow-amber-950/15 transition hover:bg-[#3B261A]"
              >
                <Flame className="h-4 w-4 text-amber-400" />
                Explore Live Menu ({initialMenu.length} Items)
              </a>
              <Link
                href="/kiosk"
                className="inline-flex items-center gap-2 rounded-2xl border border-[#D4C3AF] bg-white px-6 py-3.5 text-sm font-bold text-[#1C1613] shadow-xs transition hover:border-amber-600 hover:bg-amber-50/50"
              >
                <Tablet className="h-4 w-4 text-amber-700" />
                Open Counter Tablet
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-6 text-xs font-medium text-[#6E5C4E] sm:text-sm">
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-amber-700" />
                {settings.openHours}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-amber-700" />
                {settings.address}
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-amber-700" />
                {settings.phone}
              </span>
            </div>
          </div>

          {/* Right Highlight Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#E4D7C5] bg-white p-6 shadow-xl shadow-amber-950/5">
              <div className="flex items-center justify-between border-b border-[#EFE6DA] pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-amber-800">
                    Counter Specials
                  </span>
                  <h2 className="font-display text-2xl font-bold text-[#1C1613]">
                    Quick Chai & Bites
                  </h2>
                </div>
                <span className="rounded-xl bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                  Live Prices
                </span>
              </div>

              <div className="mt-4 divide-y divide-[#F3ECE2]">
                {featuredItems.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-2.5">
                      <DietaryDot dietary={item.dietary} />
                      <div>
                        <div className="text-sm font-semibold text-[#1C1613]">{item.name}</div>
                        <div className="text-xs text-[#8C7A6B]">{item.section}</div>
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#2A1B12]">
                      {formatINR(item.price)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-2xl bg-[#FAF6F0] p-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-amber-100 p-2 text-amber-800">
                    <Volume2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1C1613]">
                      Counter Tablet + Voice Pickup
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#6E5C4E]">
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
            <span className="text-xs font-bold uppercase tracking-widest text-amber-800">
              House Favorites
            </span>
            <h2 className="mt-1 font-display text-3xl font-bold text-[#1C1613]">
              Most Loved at {settings.shopName}
            </h2>
          </div>
          <Link
            href="/kiosk"
            className="text-sm font-bold text-amber-800 underline-offset-4 hover:underline"
          >
            Order on Counter Tablet &rarr;
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E7DDD0] bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#7A6658]">
                    {item.section}
                  </span>
                  <DietaryDot dietary={item.dietary} />
                </div>
                <h3 className="mt-3 text-base font-bold text-[#1C1613]">{item.name}</h3>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#F3ECE2] pt-3">
                <span className="font-mono text-base font-bold text-[#2A1B12]">
                  {formatINR(item.price)}
                </span>
                <Link
                  href="/kiosk"
                  className="rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-950 transition hover:bg-amber-200"
                >
                  Order at Counter
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Full Interactive Menu */}
      <section id="live-menu" className="border-t border-[#E7DDD0] bg-white/70 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-800">
                Synced Live From Admin
              </span>
              <h2 className="mt-1 font-display text-3xl font-bold text-[#1C1613]">
                Complete Menu
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8C7A6B]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search chai, chaat, pizza..."
                  className="w-full rounded-xl border border-[#DFD3C3] bg-white py-2.5 pr-4 pl-10 text-sm text-[#1C1613] outline-none focus:border-amber-600"
                />
              </div>
              {(['all', 'veg', 'egg', 'non-veg'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setDietaryFilter(type)}
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-bold capitalize transition ${
                    dietaryFilter === type
                      ? 'bg-[#2A1B12] text-amber-200'
                      : 'border border-[#DFD3C3] bg-white text-[#5C4B3F] hover:bg-[#FAF6F0]'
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
                  ? 'bg-amber-700 text-white'
                  : 'border border-[#E4D7C5] bg-white text-[#5C4B3F] hover:bg-amber-50'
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
                    ? 'bg-amber-700 text-white'
                    : 'border border-[#E4D7C5] bg-white text-[#5C4B3F] hover:bg-amber-50'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>

          {/* Grouped Sections */}
          {groupedMenu.length === 0 ? (
            <div className="mt-8 rounded-3xl border border-dashed border-[#D8CBB8] bg-white p-12 text-center">
              <p className="text-sm font-semibold text-[#6E5C4E]">
                No menu items match your current filter.
              </p>
            </div>
          ) : (
            <div className="mt-8 space-y-10">
              {groupedMenu.map(([section, items]) => (
                <div key={section}>
                  <div className="mb-4 flex items-center justify-between border-b border-[#E7DDD0] pb-2">
                    <h3 className="font-display text-2xl font-bold text-[#1C1613]">{section}</h3>
                    <span className="text-xs font-semibold text-[#8C7A6B]">
                      {items.length} items
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between rounded-2xl border p-4 transition ${
                          item.available
                            ? 'border-[#E7DDD0] bg-white hover:border-amber-400'
                            : 'border-stone-200 bg-stone-100/70 opacity-65'
                        }`}
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-2">
                            <DietaryDot dietary={item.dietary} />
                            <span className="truncate text-sm font-bold text-[#1C1613]">
                              {item.name}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {item.isAddon ? (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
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
                        <div className="shrink-0 font-mono text-base font-bold text-[#2A1B12]">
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
      <footer className="border-t border-[#E7DDD0] bg-[#2A1B12] py-10 text-amber-100">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <div className="font-display text-2xl font-bold text-amber-200">
              {settings.shopName}
            </div>
            <p className="mt-1 text-xs text-amber-200/70">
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

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Clock,
  Coffee,
  Flame,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Search,
  Sparkles,
  Tablet,
  Volume2,
} from 'lucide-react';
import { AppNav } from './AppNav';
import { CafeBackground } from './CafeBackground';
import { DietaryDot } from './DietaryDot';
import { formatINR, type PublicShopSettings } from '@/lib/client-api';
import {
  getDietaryLabel,
  getMenuName,
  getNoteLabel,
  getSectionName,
  normalizeWhatsappDigits,
  useAppLanguage,
} from '@/lib/i18n';
import { SECTION_ORDER } from '@/lib/menu-seed';
import type { ComboBundle, DietaryType, MenuItem } from '@/lib/types';

const MARQUEE_TAGS = [
  'SPL. CHAI ₹20',
  'MASALA TEA ₹25',
  'GINGER TEA ₹25',
  'PURE FILTER COFFEE ₹30',
  'MUMBAI PANI PURI ₹35',
  'HOT VADA PAV ₹60',
  'PERI PERI FRIES ₹80',
  'OREO THICK SHAKE ₹85',
  'CHICKEN MOMOS ₹90',
  'PANEER TIKKA PIZZA ₹140',
];

const MARQUEE_TAGS_TA = [
  'ஸ்பெஷல் டீ ₹20',
  'மசாலா டீ ₹25',
  'இஞ்சி டீ ₹25',
  'பில்டர் காபி ₹30',
  'மும்பை பானி பூரி ₹35',
  'சூடான வடா பாவ் ₹60',
  'பெரி பெரி பிரைஸ் ₹80',
  'ஓரியோ திக் ஷேக் ₹85',
  'சிக்கன் மோமோஸ் ₹90',
  'பன்னீர் டிக்கா பீட்சா ₹140',
];

function SteamingChaiScene() {
  return (
    <div className="relative flex items-center justify-center">
      <div className="relative flex h-44 w-44 items-center justify-center rounded-full border-2 border-[#F7941D]/40 bg-gradient-to-br from-[#FFF7E8] via-white to-[#FFE8E5] shadow-inner">
        {/* Live rising steam wisps */}
        <svg
          className="pointer-events-none absolute -top-6 h-24 w-28 text-[#C30B12]"
          viewBox="0 0 120 100"
          fill="none"
        >
          <path
            d="M36 82c-6-12 8-20 1-34-5-10 4-18 4-24"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            className="animate-cafe-steam"
          />
          <path
            d="M60 85c-6-13 9-22 2-36-5-10 5-19 5-26"
            stroke="#F7941D"
            strokeWidth="3.2"
            strokeLinecap="round"
            className="animate-cafe-steam-delay-1"
          />
          <path
            d="M84 82c-6-12 8-20 1-34-5-10 4-18 4-24"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            className="animate-cafe-steam-delay-2"
          />
        </svg>

        {/* Bobbing Cutting Chai Glass + Saucer */}
        <svg
          className="h-28 w-28 animate-cafe-bob drop-shadow-md"
          viewBox="0 0 120 120"
          fill="none"
        >
          {/* Saucer */}
          <ellipse cx="60" cy="96" rx="38" ry="8" fill="#C30B12" fillOpacity="0.16" />
          <path
            d="M26 92h68c-4 7-16 10-34 10s-30-3-34-10Z"
            fill="#FAC50F"
            stroke="#C30B12"
            strokeWidth="2.8"
          />
          {/* Chai Glass */}
          <path
            d="M35 36h50l-6.5 52a6 6 0 0 1-6 5.2H47.5a6 6 0 0 1-6-5.2L35 36Z"
            fill="#FFFFFF"
            stroke="#C30B12"
            strokeWidth="3"
          />
          {/* Hot Masala Chai liquid */}
          <path
            d="M38.5 50h43l-4.6 36a4 4 0 0 1-4 3.5H47.1a4 4 0 0 1-4-3.5l-4.6-36Z"
            fill="#F7941D"
            fillOpacity="0.88"
          />
          {/* Froth highlight */}
          <ellipse cx="60" cy="50" rx="21.5" ry="4" fill="#FAC50F" />
          {/* Rim */}
          <ellipse cx="60" cy="36" rx="25" ry="4.5" fill="#FFF8F6" stroke="#C30B12" strokeWidth="2.8" />
          {/* Spice specks */}
          <circle cx="53" cy="50" r="1.5" fill="#C30B12" />
          <circle cx="64" cy="51" r="1.4" fill="#C30B12" />
          <circle cx="58" cy="48.5" r="1.2" fill="#5C1A00" />
        </svg>
      </div>
    </div>
  );
}

export function WebsiteView({
  initialMenu,
  initialCombos = [],
  settings,
}: {
  initialMenu: MenuItem[];
  initialCombos?: ComboBundle[];
  settings: PublicShopSettings;
}) {
  const [lang] = useAppLanguage();
  const [search, setSearch] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<'all' | DietaryType>('all');
  const [activeSection, setActiveSection] = useState<string>('All');
  const [openSections, setOpenSections] = useState<Set<string>>(() => new Set());
  const [heroNotePreview, setHeroNotePreview] = useState<string>('Low Sugar');

  function toggleCategoryDropdown(section: string) {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  }
  const [flaskDrink, setFlaskDrink] = useState<'Masala Tea' | 'Filter Coffee' | 'Ginger Tea'>('Masala Tea');
  const [flaskCups, setFlaskCups] = useState<10 | 25 | 50>(25);
  const [snackBox, setSnackBox] = useState<'none' | 'samosa' | 'vadapav'>('samosa');

  const flaskUnitPrice = flaskDrink === 'Filter Coffee' ? 30 : 25;
  const snackUnitPrice = snackBox === 'samosa' ? 25 : snackBox === 'vadapav' ? 55 : 0;
  const cateringEstimate =
    flaskCups * flaskUnitPrice + (snackBox === 'none' ? 0 : flaskCups * snackUnitPrice);
  const shopWaDigits = normalizeWhatsappDigits(settings.whatsappNumber) || '919958824308';
  const cateringWaUrl = `https://wa.me/${shopWaDigits}?text=${encodeURIComponent(
    `Hello ${settings.shopName}! Office Tea Flask & Catering Inquiry:\n- ${flaskCups} Cups ${flaskDrink}\n${
      snackBox !== 'none'
        ? `- ${flaskCups} pcs ${snackBox === 'samosa' ? 'Punjabi Samosa' : 'Mumbai Vada Pav'}\n`
        : ''
    }Estimated Total: ₹${cateringEstimate}\nPlease confirm availability!`
  )}`;

  const activeCombos = useMemo(
    () => initialCombos.filter((c) => c.active),
    [initialCombos]
  );
  const activeMarquee = lang === 'ta' ? MARQUEE_TAGS_TA : MARQUEE_TAGS;
  const jsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'CafeOrCoffeeShop',
      name: settings.shopName,
      description: settings.tagline,
      telephone: settings.whatsappNumber || settings.phone,
      openingHours: settings.openHours,
      servesCuisine: ['Tea', 'Coffee', 'Chaat', 'Snacks'],
      priceRange: '₹',
      address: {
        '@type': 'PostalAddress',
        streetAddress: settings.address,
        addressLocality: 'Pammal, Tambaram, Chennai',
        addressRegion: 'Tamil Nadu',
        postalCode: '600075',
        addressCountry: 'IN',
      },
      hasMap: settings.googleMapsUrl || undefined,
    }),
    [settings]
  );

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
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !(item.nameTa ?? '').toLowerCase().includes(q) &&
        !item.section.toLowerCase().includes(q)
      ) {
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
    <div className="relative min-h-screen bg-transparent">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <CafeBackground />
      <div className="relative z-10">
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

      {/* Cinematic Hero Section over Live Tea-Pouring Video */}
      <section className="relative overflow-hidden border-b border-[#F1D8D6] bg-gradient-to-r from-[#1B1112]/82 via-[#33080B]/68 to-[#C30B12]/45 text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-16">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FAC50F]/50 bg-[#C30B12]/85 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FAC50F] shadow-sm sm:px-3.5 sm:text-xs">
              <Coffee className="h-3.5 w-3.5 shrink-0 text-[#FAC50F]" />
              {lang === 'ta'
                ? 'புதிய டீ & மும்பை சாட் — பம்மல், சென்னை'
                : 'Freshly Brewed & Made to Order • Pammal, Chennai'}
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:mt-5 sm:text-5xl lg:text-6xl">
              {settings.shopName}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/90 sm:mt-4 sm:text-lg">
              {lang === 'ta'
                ? 'சர்க்கரை குறைவு, இஞ்சி டீ, ஃபில்டர் காபி மற்றும் சூடான ஸ்நாக்ஸ் — கவுண்டர் டேப்லெட்டில் ஆர்டர் செய்து உடனே குரல் அறிவிப்பு மூலம் பெற்றுக்கொள்ளுங்கள்.'
                : `${settings.tagline}. Customize every cup—low sugar, no sugar, ginger punch, or extra ice—straight on our counter tablet and hear your token called live when it's piping hot.`}
            </p>

            {/* Quick Interactive Chai Mood Preview */}
            <div className="mt-6 rounded-2xl border border-white/20 bg-black/35 p-3.5 shadow-sm backdrop-blur-md sm:inline-flex sm:items-center sm:gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FAC50F]">
                {lang === 'ta' ? 'உங்கள் விருப்பம்:' : 'Your Chai Style:'}
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5 sm:mt-0">
                {['No Sugar', 'Low Sugar', 'Ginger Extra', 'Low Ice', 'Strong'].map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => setHeroNotePreview(mood)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      heroNotePreview === mood
                        ? 'bg-[#C30B12] text-white ring-1 ring-[#FAC50F]'
                        : 'bg-white/15 text-white/90 hover:bg-white/25'
                    }`}
                  >
                    {getNoteLabel(mood, lang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <a
                href="#live-menu"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C30B12] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-black/25 ring-1 ring-[#FAC50F]/40 transition hover:bg-[#9B080E] sm:w-auto"
              >
                <Flame className="h-4 w-4 text-[#FAC50F]" />
                {lang === 'ta'
                  ? `மெனு பார்க்க (${initialMenu.length} வகைகள்)`
                  : `Explore Live Menu (${initialMenu.length} Items)`}
              </a>
              <Link
                href="/kiosk"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/30 bg-white/95 px-6 py-3.5 text-sm font-bold text-[#1B1112] shadow-lg transition hover:bg-[#FAC50F] sm:w-auto"
              >
                <Tablet className="h-4 w-4 text-[#C30B12]" />
                {lang === 'ta'
                  ? `இப்போது ஆர்டர் செய்க (${getNoteLabel(heroNotePreview, lang)})`
                  : `Order Now (${heroNotePreview})`}
              </Link>
            </div>

            <div className="mt-7 flex flex-wrap gap-5 text-xs font-medium text-white/85 sm:text-sm">
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#FAC50F]" />
                {settings.openHours}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#FAC50F]" />
                {settings.address}
                {settings.googleMapsUrl ? (
                  <a
                    href={settings.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1 font-bold text-[#FAC50F] underline"
                  >
                    {lang === 'ta' ? 'வழி பார்க்க' : 'Directions'}
                  </a>
                ) : null}
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-[#FAC50F]" />
                {settings.whatsappNumber || settings.phone}
              </span>
            </div>
          </div>

          {/* Right Café Scene + Specials Board */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-white/30 bg-white/92 p-6 text-[#1B1112] shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between gap-4 border-b border-[#FFF1EE] pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#C30B12]">
                    {lang === 'ta' ? 'நேரடி சிறப்பு வகைகள்' : 'Brewing Live Now'}
                  </span>
                  <h2 className="font-display text-2xl font-bold text-[#1B1112]">
                    {lang === 'ta' ? 'சாய் & கவுண்டர் மெனு' : 'Chai & Counter Board'}
                  </h2>
                </div>
                <SteamingChaiScene />
              </div>

              <div className="mt-3 divide-y divide-[#F9E4E2]">
                {featuredItems.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center gap-2.5">
                      <DietaryDot dietary={item.dietary} />
                      <div>
                        <div className="text-sm font-semibold text-[#1B1112]">
                          {getMenuName(item, lang)}
                        </div>
                        <div className="text-xs text-[#916E71]">
                          {getSectionName(item.section, lang, item.sectionTa)}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-[#C30B12]">
                      {formatINR(item.price)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl bg-[#FFF8F6] p-3.5">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-[#FFEBD2] p-2 text-[#C30B12]">
                    <Volume2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1B1112]">
                      {lang === 'ta'
                        ? 'கவுண்டர் டேப்லெட் + நேரடி குரல் அழைப்பு'
                        : 'Counter Tablet + Live Voice Pickup'}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#6B4C4E]">
                      {lang === 'ta'
                        ? 'சர்க்கரை & ஐஸ் விருப்பங்களுடன் டேப்லெட்டில் ஆர்டர் செய்யுங்கள். ஆர்டர் ரெடியானதும் உங்கள் டோக்கன் எண் குரலில் அறிவிக்கப்படும்!'
                        : "Add items on the counter tablet with sugar & ice notes. When ready, the counter screen pops up and announces your token aloud!"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Continuous Moving Café Marquee Strip */}
        <div className="overflow-hidden border-t border-[#F1D8D6] bg-[#C30B12] py-2.5 text-white">
          <div className="flex w-max animate-cafe-marquee items-center gap-8 whitespace-nowrap text-xs font-bold tracking-widest uppercase">
            {[...activeMarquee, ...activeMarquee].map((tag, idx) => (
              <span key={idx} className="inline-flex items-center gap-3">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FAC50F]" />
                <span>{tag}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Popular Favorites Strip */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#C30B12]">
              {lang === 'ta' ? 'வாடிக்கையாளர் விருப்பங்கள்' : 'House Favorites'}
            </span>
            <h2 className="mt-1 font-display text-3xl font-bold text-[#1B1112]">
              {lang === 'ta'
                ? `${settings.shopName} சிறப்பு வகைகள்`
                : `Most Loved at ${settings.shopName}`}
            </h2>
          </div>
          <Link
            href="/kiosk"
            className="text-sm font-bold text-[#C30B12] underline-offset-4 hover:underline"
          >
            {lang === 'ta' ? 'கவுண்டர் டேப்லெட்டில் ஆர்டர் செய்ய →' : 'Order on Counter Tablet →'}
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-[#F1D8D6] bg-white/90 p-4 shadow-xs backdrop-blur-xs transition hover:-translate-y-0.5 hover:border-[#F7941D] hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#FFF8F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#7D5B5E]">
                    {getSectionName(item.section, lang, item.sectionTa)}
                  </span>
                  <DietaryDot dietary={item.dietary} />
                </div>
                <h3 className="mt-3 text-base font-bold text-[#1B1112]">
                  {getMenuName(item, lang)}
                </h3>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#F9E4E2] pt-3">
                <span className="font-mono text-base font-bold text-[#C30B12]">
                  {formatINR(item.price)}
                </span>
                <Link
                  href="/kiosk"
                  className="rounded-xl bg-[#FFEBD2] px-3 py-1.5 text-xs font-bold text-[#5C1A00] transition hover:bg-[#FCD800]"
                >
                  {lang === 'ta' ? 'ஆர்டர் செய்க' : 'Order at Counter'}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pammal Combos & Office Tea Flask Catering */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-12">
          {activeCombos.length > 0 ? (
            <div className="rounded-3xl border border-[#F1D8D6] bg-white/95 p-5 shadow-xs lg:col-span-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#C30B12]">
                    {lang === 'ta' ? 'சிறப்பு காம்போ தொகுப்புகள்' : 'Value Combo Deals'}
                  </span>
                  <h2 className="mt-0.5 font-display text-2xl font-bold text-[#1B1112]">
                    {lang === 'ta' ? 'பம்மல் காம்போ சலுகைகள்' : 'Counter Combo Bundles'}
                  </h2>
                </div>
                <Link
                  href="/kiosk"
                  className="rounded-xl bg-[#C30B12] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                >
                  {lang === 'ta' ? 'டேப்லெட்டில் ஆர்டர்' : 'Order on Kiosk'}
                </Link>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {activeCombos.map((combo) => (
                  <div
                    key={combo.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#F7941D]/45 bg-[#FFF8F6] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FAC50F]/35 px-2 py-0.5 text-[10px] font-extrabold text-[#5C1A00]">
                          <PackageCheck className="h-3 w-3" />
                          {lang === 'ta' ? 'காம்போ' : 'COMBO'}
                        </span>
                        <span className="font-mono text-base font-extrabold text-[#C30B12]">
                          {formatINR(combo.price)}
                        </span>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-[#1B1112]">
                        {lang === 'ta' && combo.nameTa ? combo.nameTa : combo.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#6B4C4E]">{combo.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div
            className={`rounded-3xl border border-[#F1D8D6] bg-gradient-to-br from-[#FFF7E8] via-white to-[#FFF8F6] p-5 shadow-xs ${
              activeCombos.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#C30B12]">
                  {lang === 'ta' ? 'அலுவலக & நிகழ்வு பிளாஸ்க்' : 'Tea Flask & Office Pre-Order'}
                </span>
                <h2 className="mt-0.5 font-display text-2xl font-bold text-[#1B1112]">
                  {lang === 'ta' ? 'டீ பிளாஸ்க் & ஸ்நாக்ஸ் மதிப்பீடு' : 'Bulk Tea Flask Calculator'}
                </h2>
              </div>
              <span className="rounded-full bg-[#C30B12] px-3 py-1 font-mono text-sm font-bold text-[#FAC50F]">
                Est. {formatINR(cateringEstimate)}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#6B4C4E]">
                  {lang === 'ta' ? 'பானம்' : 'Hot Flask'}
                </label>
                <select
                  value={flaskDrink}
                  onChange={(e) =>
                    setFlaskDrink(e.target.value as 'Masala Tea' | 'Filter Coffee' | 'Ginger Tea')
                  }
                  className="w-full rounded-xl border border-[#EED2D0] bg-white px-3 py-2 text-xs font-semibold text-[#1B1112]"
                >
                  <option value="Masala Tea">Masala Tea (₹25/cup)</option>
                  <option value="Ginger Tea">Ginger Tea (₹25/cup)</option>
                  <option value="Filter Coffee">Filter Coffee (₹30/cup)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#6B4C4E]">
                  {lang === 'ta' ? 'கப் எண்ணிக்கை' : 'Cup Count'}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([10, 25, 50] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setFlaskCups(n)}
                      className={`rounded-xl py-2 text-xs font-bold transition ${
                        flaskCups === n
                          ? 'bg-[#C30B12] text-white'
                          : 'border border-[#EED2D0] bg-white text-[#5C1A00]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#6B4C4E]">
                  {lang === 'ta' ? 'கூடுதல் ஸ்நாக்ஸ்' : 'Snack Box'}
                </label>
                <select
                  value={snackBox}
                  onChange={(e) => setSnackBox(e.target.value as 'none' | 'samosa' | 'vadapav')}
                  className="w-full rounded-xl border border-[#EED2D0] bg-white px-3 py-2 text-xs font-semibold text-[#1B1112]"
                >
                  <option value="samosa">Punjabi Samosa (+₹25/pc)</option>
                  <option value="vadapav">Mumbai Vada Pav (+₹55/pc)</option>
                  <option value="none">Flask Only</option>
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1D8D6] pt-3">
              <span className="text-xs text-[#6B4C4E]">
                {lang === 'ta'
                  ? `பம்மல் சுற்றுவட்டார அலுவலகங்களுக்கு சூடான பிளாஸ்க் (${settings.whatsappNumber})`
                  : `Delivered hot in thermal flasks around Pammal (${settings.whatsappNumber})`}
              </span>
              <a
                href={cateringWaUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                {lang === 'ta' ? 'வாட்ஸ்அப்பில் முன்பதிவு செய்க' : 'Send Flask Inquiry on WhatsApp'}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Full Interactive Menu */}
      <section
        id="live-menu"
        className="border-t border-[#F1D8D6] bg-white/75 py-14 backdrop-blur-[2px]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#C30B12]">
                {lang === 'ta' ? 'நேரடி மெனு பட்டியல்' : 'Synced Live From Admin'}
              </span>
              <h2 className="mt-1 font-display text-3xl font-bold text-[#1B1112]">
                {lang === 'ta' ? 'முழு மெனு' : 'Complete Menu'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-64 sm:flex-none">
                <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#916E71]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lang === 'ta' ? 'டீ, சாட், பீட்சா தேடுக...' : 'Search chai, chaat, pizza...'}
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
                  {getDietaryLabel(type, lang)}
                </button>
              ))}
            </div>
          </div>

          {/* Category Selector + Expand/Collapse Controls */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeSection}
                onChange={(e) => {
                  const val = e.target.value;
                  setActiveSection(val);
                  if (val !== 'All') {
                    setOpenSections(new Set([val]));
                  }
                }}
                aria-label={lang === 'ta' ? 'வகை தேர்வு' : 'Filter by category'}
                className="rounded-xl border border-[#ECCACA] bg-white px-3.5 py-2 text-xs font-bold text-[#1B1112] outline-none focus:border-[#C30B12]"
              >
                <option value="All">
                  {lang === 'ta'
                    ? `அனைத்து வகைகளும் (${sections.length})`
                    : `All Categories (${sections.length})`}
                </option>
                {sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {getSectionName(sec, lang)}
                  </option>
                ))}
              </select>
              <span className="text-xs font-medium text-[#6B4C4E]">
                {lang === 'ta'
                  ? 'உணவுகளைப் பார்க்க கீழே உள்ள வகையைத் தட்டவும்'
                  : 'Tap any category below to open its menu items'}
              </span>
            </div>

            {groupedMenu.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  if (openSections.size >= groupedMenu.length) {
                    setOpenSections(new Set());
                  } else {
                    setOpenSections(new Set(groupedMenu.map(([s]) => s)));
                  }
                }}
                className="rounded-xl border border-[#ECCACA] bg-white px-3.5 py-2 text-xs font-bold text-[#C30B12] transition hover:bg-[#FFF1EE]"
              >
                {openSections.size >= groupedMenu.length
                  ? lang === 'ta'
                    ? 'அனைத்தையும் மூடு'
                    : 'Collapse All'
                  : lang === 'ta'
                  ? 'அனைத்தையும் திற'
                  : 'Expand All'}
              </button>
            ) : null}
          </div>

          {groupedMenu.length === 0 ? (
            <div className="mt-8 rounded-3xl border border-dashed border-[#E6C2BF] bg-white p-12 text-center">
              <p className="text-sm font-semibold text-[#6B4C4E]">
                {lang === 'ta'
                  ? 'தேடிய உணவு வகைகள் கிடைக்கவில்லை.'
                  : 'No menu items match your current filter.'}
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              {groupedMenu.map(([section, items]) => {
                const isOpen =
                  search.trim().length > 0 ||
                  activeSection !== 'All' ||
                  openSections.has(section);
                const minPrice = Math.min(...items.map((i) => i.price));
                const maxPrice = Math.max(...items.map((i) => i.price));
                return (
                  <div
                    key={section}
                    className="overflow-hidden rounded-2xl border border-[#F1D8D6] bg-white/95 shadow-2xs transition hover:border-[#F7941D]"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCategoryDropdown(section)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-[#FFF8F6] sm:px-5"
                    >
                      <div className="min-w-0">
                        <h3 className="font-display text-lg font-bold text-[#1B1112] sm:text-xl">
                          {getSectionName(section, lang, items[0]?.sectionTa)}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#6B4C4E]">
                          {items.length} {lang === 'ta' ? 'வகைகள்' : 'items'} &bull;{' '}
                          <span className="font-mono font-semibold text-[#C30B12]">
                            {minPrice === maxPrice
                              ? formatINR(minPrice)
                              : `${formatINR(minPrice)} – ${formatINR(maxPrice)}`}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform ${
                          isOpen
                            ? 'rotate-180 bg-[#C30B12] text-white'
                            : 'bg-[#FFF1EE] text-[#C30B12]'
                        }`}
                      >
                        <ChevronDown className="h-4 w-4" />
                      </span>
                    </button>

                    {isOpen ? (
                      <div className="grid gap-3 border-t border-[#F9E4E2] bg-[#FFF8F6]/45 p-4 sm:grid-cols-2 lg:grid-cols-3">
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
                                  {getMenuName(item, lang)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {item.isAddon ? (
                                  <span className="rounded-md bg-[#FFEBD2] px-2 py-0.5 text-[10px] font-bold text-[#8F2800]">
                                    {lang === 'ta' ? 'கூடுதல்' : 'Add-on'}
                                  </span>
                                ) : null}
                                {!item.available ? (
                                  <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                                    {lang === 'ta' ? 'விற்றுத் தீர்ந்தது' : 'Sold Out'}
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
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#F1D8D6] bg-[#C30B12] py-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <div className="font-display text-2xl font-bold text-white">{settings.shopName}</div>
            <p className="mt-1 text-xs text-white/85">
              {settings.address} &bull; {settings.openHours} &bull; WhatsApp:{' '}
              {settings.whatsappNumber || settings.phone}
            </p>
            {settings.fssaiNumber ? (
              <p className="mt-1 text-[11px] text-white/75">FSSAI Lic: {settings.fssaiNumber}</p>
            ) : null}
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
    </div>
  );
}

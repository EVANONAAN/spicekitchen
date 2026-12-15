'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Monitor,
  RotateCw,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { CafeBackground } from '@/components/CafeBackground';

type ViewMode = 'desktop' | 'tablet' | 'mobile';
type ScreenPath = '/' | '/kiosk' | '/pos' | '/admin';

const VIEW_MODES: Array<{
  id: ViewMode;
  label: string;
  subtitle: string;
  icon: typeof Monitor;
}> = [
  { id: 'desktop', label: '1. Desktop', subtitle: 'Full Width', icon: Monitor },
  { id: 'tablet', label: '2. Tablet', subtitle: '820 × 1080', icon: Tablet },
  { id: 'mobile', label: '3. Mobile', subtitle: '390 × 844', icon: Smartphone },
];

const SCREENS: Array<{ path: ScreenPath; label: string }> = [
  { path: '/', label: 'Website (/)' },
  { path: '/kiosk', label: 'Counter Tablet (/kiosk)' },
  { path: '/pos', label: 'Billing & Kitchen (/pos)' },
  { path: '/admin', label: 'Admin Panel (/admin)' },
];

export default function PreviewPage() {
  const [viewMode, setViewMode] = useState<ViewMode>('desktop');
  const [tabletLandscape, setTabletLandscape] = useState(false);
  const [screenPath, setScreenPath] = useState<ScreenPath>('/');

  const frameSize =
    viewMode === 'desktop'
      ? { width: '100%', height: 'calc(100vh - 175px)', label: 'Desktop (Full Responsive)' }
      : viewMode === 'tablet'
      ? tabletLandscape
        ? { width: '1080px', height: '760px', label: 'Tablet Landscape (1080 × 760)' }
        : { width: '820px', height: '1080px', label: 'Tablet Portrait (820 × 1080)' }
      : { width: '390px', height: '844px', label: 'Mobile (390 × 844)' };

  return (
    <div className="relative min-h-screen bg-transparent">
      <CafeBackground />
      <div className="relative z-10">
      <AppNav />

      <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
        {/* Device & Screen Control Bar */}
        <div className="flex flex-col gap-3 rounded-3xl border border-[#F1D8D6] bg-white/95 p-3 shadow-sm backdrop-blur-md lg:flex-row lg:items-center lg:justify-between lg:p-3.5">
          {/* Three View Options: 1. Desktop, 2. Tablet, 3. Mobile */}
          <div className="no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto rounded-2xl bg-[#FFF1EE] p-1 ring-1 ring-[#F5D6D3] lg:w-auto">
            {VIEW_MODES.map(({ id, label, subtitle, icon: Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#C30B12] text-white shadow-sm'
                      : 'text-[#5C3A3D] hover:bg-white hover:text-[#C30B12]'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-[#FAC50F]' : ''}`} />
                  <span>{label}</span>
                  <span
                    className={`hidden text-[10px] font-semibold sm:inline ${
                      active ? 'text-white/80' : 'text-[#916E71]'
                    }`}
                  >
                    ({subtitle})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Screen Switcher + Tablet Rotate + Open Fullscreen */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={screenPath}
              onChange={(e) => setScreenPath(e.target.value as ScreenPath)}
              className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-bold text-[#1B1112] outline-none focus:border-[#C30B12]"
              aria-label="Select screen to preview"
            >
              {SCREENS.map((s) => (
                <option key={s.path} value={s.path}>
                  {s.label}
                </option>
              ))}
            </select>

            {viewMode === 'tablet' ? (
              <button
                type="button"
                onClick={() => setTabletLandscape((v) => !v)}
                className="flex items-center gap-1.5 rounded-xl border border-[#F7941D]/55 bg-[#FFF7E8] px-3 py-2 text-xs font-bold text-[#8F2800] hover:bg-[#FFEBD2]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                {tabletLandscape ? 'Portrait' : 'Landscape'}
              </button>
            ) : null}

            <Link
              href={screenPath}
              target="_blank"
              className="flex items-center gap-1 rounded-xl bg-[#C30B12] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
            >
              <span>Open Tab</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#FAC50F]" />
            </Link>
          </div>
        </div>

        {/* Viewport Stage */}
        <div className="mt-4 flex flex-col items-center overflow-x-auto pb-6">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-[#6B4C4E]">
            Live Preview &bull; {frameSize.label} &bull; {screenPath}
          </div>

          <div
            style={{
              width: frameSize.width,
              maxWidth: '100%',
              height: frameSize.height,
            }}
            className={`overflow-hidden bg-white shadow-2xl transition-all duration-300 ${
              viewMode === 'desktop'
                ? 'rounded-2xl border border-[#F1D8D6]'
                : viewMode === 'tablet'
                ? 'rounded-[32px] border-[10px] border-[#1B1112] ring-2 ring-[#C30B12]/40'
                : 'rounded-[40px] border-[10px] border-[#1B1112] ring-2 ring-[#C30B12]/40'
            }`}
          >
            <iframe
              key={`${screenPath}-${viewMode}-${tabletLandscape}`}
              src={screenPath}
              title={`SPICE KITCHEN ${viewMode} preview`}
              className="h-full w-full border-0"
            />
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

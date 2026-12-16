'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BellRing, ChefHat, Coffee, Volume2, VolumeX } from 'lucide-react';
import { LanguageToggle } from '@/components/LanguageToggle';
import { SyncStatusPill } from '@/components/SyncStatusPill';
import {
  formatDateTime,
  formatINR,
  subscribeOrdersStream,
  subscribeSync,
  type PublicShopSettings,
} from '@/lib/client-api';
import { useAppLanguage } from '@/lib/i18n';
import { DEFAULT_SETTINGS } from '@/lib/menu-seed';
import { loadOrdersOfflineSafe, loadSettingsOfflineSafe } from '@/lib/offline-store';
import type { Order } from '@/lib/types';
import { announceOrderReady, unlockAudio } from '@/lib/voice';

export default function TokenDisplayPage() {
  const [lang] = useAppLanguage();
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [recentVoiceOrder, setRecentVoiceOrder] = useState<{
    order: Order;
    spokenText: string;
  } | null>(null);

  const announcedMapRef = useRef<Map<string, number> | null>(null);
  const popupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const speakOrder = useCallback(
    (order: Order) => {
      if (!settings.voiceEnabled) return;
      const spokenText = announceOrderReady(
        order,
        settings.voiceTemplate,
        settings.voiceRate,
        settings.voiceLocale
      );
      setRecentVoiceOrder({ order, spokenText });
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      popupTimerRef.current = setTimeout(() => setRecentVoiceOrder(null), 15000);
    },
    [settings.voiceEnabled, settings.voiceLocale, settings.voiceRate, settings.voiceTemplate]
  );

  const applyLatestOrders = useCallback(
    (latest: Order[]) => {
      setOrders(latest);
      if (announcedMapRef.current === null) {
        const map = new Map<string, number>();
        for (const o of latest) {
          if (o.status === 'ready') map.set(o.id, o.voiceAnnouncedCount);
        }
        announcedMapRef.current = map;
        return;
      }

      for (const o of latest) {
        if (o.status === 'ready') {
          const prev = announcedMapRef.current.get(o.id) ?? 0;
          const current = Math.max(1, o.voiceAnnouncedCount);
          if (current > prev) {
            announcedMapRef.current.set(o.id, current);
            speakOrder(o);
          }
        }
      }
    },
    [speakOrder]
  );

  const loadAll = useCallback(async () => {
    try {
      const [latestOrders, latestSettings] = await Promise.all([
        loadOrdersOfflineSafe(120, 'active'),
        loadSettingsOfflineSafe(),
      ]);
      applyLatestOrders(latestOrders);
      setSettings(latestSettings);
    } catch {
      // Ignore transient errors
    }
  }, [applyLatestOrders]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAll();
    }, 0);
    const unsubStream = subscribeOrdersStream((streamed) => {
      applyLatestOrders(streamed);
    });
    const unsubSync = subscribeSync((reason) => {
      if (reason === 'orders' || reason === 'settings') {
        void loadAll();
      }
    });
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadAll();
      }
    }, 6000);
    return () => {
      clearTimeout(t);
      clearInterval(timer);
      unsubStream();
      unsubSync();
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
    };
  }, [applyLatestOrders, loadAll]);

  const preparingOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'pending' || o.status === 'preparing')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [orders]
  );

  const readyOrders = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'ready')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [orders]
  );

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-[#160A0B] text-white">
      {/* Display Header */}
      <header className="border-b border-white/10 bg-[#C30B12] px-3 py-3 sm:px-8 sm:py-4">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FAC50F] text-[#C30B12] sm:h-11 sm:w-11">
              <Coffee className="h-5 w-5 sm:h-6 sm:w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-bold tracking-wide text-white sm:text-2xl">
                {settings.shopName} &bull;{' '}
                {lang === 'ta' ? 'டோக்கன் காட்சி திரை' : 'LIVE TOKEN DISPLAY'}
              </h1>
              <p className="truncate text-xs text-white/80">
                {lang === 'ta'
                  ? 'தயாரானதும் உங்கள் டோக்கன் எண் இங்கே தோன்றும்'
                  : 'Watch your token move from Preparing to Now Serving'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SyncStatusPill compact />
            <LanguageToggle dark />
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setAudioUnlocked(true);
                speakOrder({ id: 'SK-101', tokenNumber: 1, customerName: 'Guest' } as Order);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                audioUnlocked
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'animate-pulse bg-[#FAC50F] text-[#1B1112] hover:bg-[#F7941D]'
              }`}
            >
              {audioUnlocked ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {audioUnlocked
                ? lang === 'ta'
                  ? 'குரல் தயார்'
                  : 'Voice Active'
                : lang === 'ta'
                ? 'குரல் இயக்கு'
                : 'Enable Voice'}
            </button>
            <Link
              href="/pos"
              className="rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
            >
              {lang === 'ta' ? 'பில்லிங்' : 'POS'}
            </Link>
          </div>
        </div>
      </header>

      {/* Voice Highlight Banner */}
      {recentVoiceOrder ? (
        <div className="border-b border-emerald-400/40 bg-emerald-900/80 px-6 py-4 text-center">
          <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">
            {lang === 'ta' ? 'இப்போது தயாரான டோக்கன்' : 'NOW CALLING FOR PICKUP'}
          </div>
          <div className="mt-1 font-display text-4xl font-extrabold text-white sm:text-5xl">
            #{recentVoiceOrder.order.tokenNumber} &mdash; {recentVoiceOrder.order.customerName}
          </div>
        </div>
      ) : null}

      {/* Split Board */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 sm:p-8 lg:grid-cols-2">
        {/* Preparing Column */}
        <section className="flex flex-col rounded-3xl border border-amber-500/25 bg-[#241113] p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <ChefHat className="h-7 w-7 text-[#FAC50F]" />
              <div>
                <h2 className="font-display text-2xl font-bold text-[#FAC50F] sm:text-3xl">
                  {lang === 'ta' ? 'தயாராகிறது' : 'PREPARING'}
                </h2>
                <p className="text-xs text-white/65">
                  {lang === 'ta' ? 'சமையலறையில் தயாராகிறது' : 'Being freshly brewed & cooked'}
                </p>
              </div>
            </div>
            <span className="rounded-2xl bg-[#FAC50F]/20 px-4 py-1.5 font-mono text-xl font-black text-[#FAC50F]">
              {preparingOrders.length}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {preparingOrders.length === 0 ? (
              <div className="col-span-full py-12 text-center text-sm text-white/50">
                {lang === 'ta' ? 'வரிசை காலியாக உள்ளது' : 'No pending orders right now'}
              </div>
            ) : (
              preparingOrders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-amber-400/25 bg-[#2E1618] p-4 text-center"
                >
                  <div className="font-mono text-4xl font-black text-white sm:text-5xl">
                    #{order.tokenNumber}
                  </div>
                  <div className="mt-2 truncate text-sm font-bold text-[#FAC50F]">
                    {order.customerName}
                  </div>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wider text-white/60">
                    {order.tableLabel || (order.orderType === 'takeaway' ? 'Parcel' : 'Counter')}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Now Serving Column */}
        <section className="flex flex-col rounded-3xl border-2 border-emerald-400/40 bg-[#0E2419] p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-emerald-400/20 pb-4">
            <div className="flex items-center gap-3">
              <BellRing className="h-7 w-7 animate-bounce text-emerald-400" />
              <div>
                <h2 className="font-display text-2xl font-bold text-emerald-300 sm:text-3xl">
                  {lang === 'ta' ? 'ரெடி • வாங்கவும்' : 'NOW SERVING'}
                </h2>
                <p className="text-xs text-emerald-100/75">
                  {lang === 'ta'
                    ? 'கவுண்டரில் உங்கள் ஆர்டரைப் பெற்றுக்கொள்ளவும்'
                    : 'Please collect your order at the counter'}
                </p>
              </div>
            </div>
            <span className="rounded-2xl bg-emerald-400/20 px-4 py-1.5 font-mono text-xl font-black text-emerald-300">
              {readyOrders.length}
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {readyOrders.length === 0 ? (
              <div className="col-span-full py-12 text-center text-sm text-emerald-100/50">
                {lang === 'ta' ? 'ரெடியான ஆர்டர்கள் இல்லை' : 'Waiting for ready tokens…'}
              </div>
            ) : (
              readyOrders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border-2 border-emerald-400/50 bg-emerald-950/80 p-5 shadow-lg shadow-emerald-950/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-5xl font-black text-white">
                      #{order.tokenNumber}
                    </span>
                    <span className="rounded-xl bg-emerald-400 px-2.5 py-1 text-xs font-black uppercase text-[#0B2015]">
                      {lang === 'ta' ? 'ரெடி!' : 'READY'}
                    </span>
                  </div>
                  <div className="mt-2 truncate text-lg font-bold text-emerald-200">
                    {order.customerName}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-emerald-100/70">
                    <span>{formatDateTime(order.updatedAt)}</span>
                    <span className="font-mono font-bold">{formatINR(order.total)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

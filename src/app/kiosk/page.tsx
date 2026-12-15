'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Coffee,
  Lock,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { DietaryDot } from '@/components/DietaryDot';
import {
  broadcastSync,
  fetchMenu,
  fetchOrders,
  fetchSettings,
  formatDateTime,
  formatINR,
  subscribeSync,
  type PublicShopSettings,
} from '@/lib/client-api';
import { DEFAULT_SETTINGS, getQuickNoteChips, SECTION_ORDER } from '@/lib/menu-seed';
import type { DietaryType, MenuItem, Order, OrderItem, OrderType } from '@/lib/types';
import { announceOrderReady, unlockAudio } from '@/lib/voice';

interface CartLine extends OrderItem {
  lineKey: string;
}

export default function KioskPage() {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const [kioskLocked, setKioskLocked] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [search, setSearch] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<'all' | DietaryType>('all');
  const [activeSection, setActiveSection] = useState<string>('All');

  // Customization modal state
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [modalNotes, setModalNotes] = useState<string[]>([]);
  const [modalCustomNote, setModalCustomNote] = useState('');
  const [includeAddonIds, setIncludeAddonIds] = useState<string[]>([]);

  // Cart & checkout state
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('dine-in');
  const [orderNote, setOrderNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Voice Ready Popup state
  const [readyPopupOrder, setReadyPopupOrder] = useState<{
    order: Order;
    spokenText: string;
  } | null>(null);
  const announcedMapRef = useRef<Map<string, number> | null>(null);
  const popupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollSeqRef = useRef(0);
  const inFlightPollRef = useRef(false);

  const triggerReadyAlert = useCallback(
    (order: Order, forceSpeak = false) => {
      if (!settings.voiceEnabled && !forceSpeak) return;
      const spokenText = announceOrderReady(
        order,
        settings.voiceTemplate,
        settings.voiceRate
      );
      setReadyPopupOrder({ order, spokenText });
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      popupTimerRef.current = setTimeout(() => {
        setReadyPopupOrder(null);
      }, 18000);
    },
    [settings.voiceEnabled, settings.voiceRate, settings.voiceTemplate]
  );

  const loadOrders = useCallback(async () => {
    if (inFlightPollRef.current) return;
    inFlightPollRef.current = true;
    const mySeq = ++pollSeqRef.current;
    try {
      const latest = await fetchOrders(100);
      if (mySeq !== pollSeqRef.current) return;
      setOrders(latest);

      if (announcedMapRef.current === null) {
        // Initialize baseline on first load so historical ready orders don't blast immediately
        const map = new Map<string, number>();
        for (const o of latest) {
          if (o.status === 'ready') {
            map.set(o.id, o.voiceAnnouncedCount);
          }
        }
        announcedMapRef.current = map;
        return;
      }

      for (const o of latest) {
        if (o.status === 'ready') {
          const prevCount = announcedMapRef.current.get(o.id) ?? 0;
          const currentCount = Math.max(1, o.voiceAnnouncedCount);
          if (currentCount > prevCount) {
            announcedMapRef.current.set(o.id, currentCount);
            triggerReadyAlert(o);
          }
        }
      }
    } catch {
      // Silent retry on next poll
    } finally {
      inFlightPollRef.current = false;
    }
  }, [triggerReadyAlert]);

  const loadStaticData = useCallback(async () => {
    try {
      const [menuRes, settingsRes] = await Promise.all([fetchMenu(), fetchSettings()]);
      setMenu(menuRes);
      setSettings(settingsRes);
    } catch {
      // Keep existing state if transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void loadStaticData();
      void loadOrders();
    }, 0);

    const interval = setInterval(() => {
      void loadOrders();
    }, 2000);

    const unsubscribe = subscribeSync((reason) => {
      if (reason === 'orders') void loadOrders();
      if (reason === 'menu' || reason === 'settings') void loadStaticData();
    });

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      unsubscribe();
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
    };
  }, [loadOrders, loadStaticData]);

  const sections = useMemo(() => {
    const present = new Set(menu.filter((m) => !m.isAddon).map((m) => m.section));
    const ordered = SECTION_ORDER.filter((s) => present.has(s));
    for (const s of present) {
      if (!ordered.includes(s)) ordered.push(s);
    }
    return ordered;
  }, [menu]);

  const addons = useMemo(() => menu.filter((m) => m.isAddon && m.available), [menu]);

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.filter((item) => {
      if (item.isAddon && activeSection === 'All' && !q) return true;
      if (activeSection !== 'All' && item.section !== activeSection) return false;
      if (dietaryFilter !== 'all' && item.dietary !== dietaryFilter) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.section.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menu, activeSection, dietaryFilter, search]);

  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === 'ready').slice(0, 6),
    [orders]
  );

  const activeKitchenCount = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'preparing').length,
    [orders]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.price * line.qty, 0),
    [cart]
  );
  const cartTax = useMemo(
    () => Math.round(((cartSubtotal * settings.gstRate) / 100) * 100) / 100,
    [cartSubtotal, settings.gstRate]
  );
  const cartTotal = useMemo(() => Math.round((cartSubtotal + cartTax) * 100) / 100, [cartSubtotal, cartTax]);

  function openCustomizeModal(item: MenuItem) {
    if (!item.available) return;
    unlockAudio();
    setAudioUnlocked(true);
    setCustomizingItem(item);
    setModalQty(1);
    setModalNotes([]);
    setModalCustomNote('');
    setIncludeAddonIds([]);
  }

  function toggleModalNote(note: string) {
    setModalNotes((prev) =>
      prev.includes(note) ? prev.filter((n) => n !== note) : [...prev, note]
    );
  }

  function relevantAddonsForItem(item: MenuItem): MenuItem[] {
    if (item.section.toLowerCase().includes('sandwich') || item.section === 'Pizza' || item.section.includes('Burger')) {
      return addons.filter((a) => a.name.toLowerCase().includes('cheese'));
    }
    if (item.section === 'Momos & Wraps') {
      return addons.filter((a) => a.name.toLowerCase().includes('momo'));
    }
    return [];
  }

  function confirmAddToCart() {
    if (!customizingItem) return;
    const sortedNotes = [...modalNotes].sort();
    const cleanCustom = modalCustomNote.trim();
    const lineKey = `${customizingItem.id}__${sortedNotes.join('|')}__${cleanCustom}`;

    setCart((prev) => {
      const next = [...prev];
      const existingIdx = next.findIndex((l) => l.lineKey === lineKey);
      if (existingIdx >= 0) {
        next[existingIdx] = {
          ...next[existingIdx],
          qty: next[existingIdx].qty + modalQty,
        };
      } else {
        next.push({
          lineKey,
          menuItemId: customizingItem.id,
          name: customizingItem.name,
          section: customizingItem.section,
          price: customizingItem.price,
          qty: modalQty,
          notes: sortedNotes,
          customNote: cleanCustom || undefined,
        });
      }

      for (const addonId of includeAddonIds) {
        const addon = addons.find((a) => a.id === addonId);
        if (addon) {
          const addonKey = `${addon.id}__for_${customizingItem.id}`;
          const aIdx = next.findIndex((l) => l.lineKey === addonKey);
          if (aIdx >= 0) {
            next[aIdx] = { ...next[aIdx], qty: next[aIdx].qty + modalQty };
          } else {
            next.push({
              lineKey: addonKey,
              menuItemId: addon.id,
              name: `${addon.name} (for ${customizingItem.name})`,
              section: addon.section,
              price: addon.price,
              qty: modalQty,
              notes: [],
            });
          }
        }
      }

      return next;
    });

    setCustomizingItem(null);
  }

  function quickAdd(item: MenuItem) {
    if (!item.available) return;
    unlockAudio();
    setAudioUnlocked(true);
    const lineKey = `${item.id}____`;
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.lineKey === lineKey);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          lineKey,
          menuItemId: item.id,
          name: item.name,
          section: item.section,
          price: item.price,
          qty: 1,
          notes: [],
        },
      ];
    });
  }

  function updateCartQty(lineKey: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) => (line.lineKey === lineKey ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0)
    );
  }

  async function submitOrder() {
    if (cart.length === 0) return;
    unlockAudio();
    setAudioUnlocked(true);
    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim() || 'Counter Guest',
          orderType,
          source: 'kiosk',
          orderNote: orderNote.trim(),
          items: cart.map((item) => ({
            menuItemId: item.menuItemId,
            name: item.name,
            section: item.section,
            price: item.price,
            qty: item.qty,
            notes: item.notes,
            customNote: item.customNote,
          })),
        }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || 'Could not place order');
      }
      const data = (await res.json()) as { order: Order };
      pollSeqRef.current += 1;
      setOrders((prev) => [data.order, ...prev.filter((o) => o.id !== data.order.id)]);
      setPlacedOrder(data.order);
      setCart([]);
      setCustomerName('');
      setOrderNote('');
      broadcastSync('orders');
      void loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit order');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0]">
      {!kioskLocked ? <AppNav shopName={settings.shopName} /> : null}

      {/* Kiosk Top Bar */}
      <div className="border-b border-[#E7DDD0] bg-[#2A1B12] text-amber-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-[#2A1B12]">
              <Coffee className="h-5 w-5" />
            </span>
            <div>
              <div className="font-display text-lg font-bold tracking-wide text-amber-200">
                {settings.shopName} &bull; COUNTER TABLET
              </div>
              <div className="text-xs text-amber-200/75">
                Tap items to add sugar, ice &amp; spice notes &bull; {activeKitchenCount} orders in
                kitchen
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                unlockAudio();
                setAudioUnlocked(true);
                triggerReadyAlert(
                  { id: 'SK-101', tokenNumber: 101, customerName: 'Guest' } as Order,
                  true
                );
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                audioUnlocked
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'animate-pulse bg-amber-400 text-[#2A1B12] hover:bg-amber-300'
              }`}
            >
              {audioUnlocked ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>{audioUnlocked ? 'Voice Alerts Active (Test)' : 'Tap to Enable Voice Alerts'}</span>
            </button>

            <button
              onClick={() => setKioskLocked((prev) => !prev)}
              className="flex items-center gap-1.5 rounded-xl border border-amber-200/30 bg-white/10 px-3.5 py-2 text-xs font-bold text-amber-100 hover:bg-white/20"
              title="Hide top website/admin navigation on counter tablet"
            >
              {kioskLocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              <span>{kioskLocked ? 'Exit Tablet Lock' : 'Lock Tablet Mode'}</span>
            </button>
          </div>
        </div>

        {/* Live Ready Orders Ticker */}
        {readyOrders.length > 0 ? (
          <div className="border-t border-white/10 bg-emerald-900/60 px-4 py-2 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-emerald-200">
                <BellRing className="h-3.5 w-3.5 animate-bounce" />
                Ready for Pickup:
              </span>
              {readyOrders.map((o) => (
                <span
                  key={o.id}
                  className="rounded-lg bg-emerald-400/20 px-2.5 py-1 font-mono font-bold text-emerald-100 ring-1 ring-emerald-400/40"
                >
                  {o.id} ({o.customerName})
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Main Split Layout: Menu Left + Cart Right */}
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Menu Area */}
        <div className="lg:col-span-8">
          {/* Search + Dietary */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#8C7A6B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Tea, Coffee, Chaat, Maggi, Juice..."
                className="w-full rounded-2xl border border-[#DFD3C3] bg-white py-3.5 pr-4 pl-11 text-sm font-medium text-[#1C1613] shadow-xs outline-none focus:border-amber-600"
              />
            </div>
            <div className="flex gap-1.5">
              {(['all', 'veg', 'egg', 'non-veg'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setDietaryFilter(type)}
                  className={`rounded-2xl px-3.5 py-3 text-xs font-bold capitalize transition ${
                    dietaryFilter === type
                      ? 'bg-[#2A1B12] text-amber-200'
                      : 'border border-[#DFD3C3] bg-white text-[#5C4B3F] hover:bg-amber-50'
                  }`}
                >
                  {type === 'all' ? 'All' : type}
                </button>
              ))}
            </div>
          </div>

          {/* Section Tabs */}
          <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setActiveSection('All')}
              className={`shrink-0 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                activeSection === 'All'
                  ? 'bg-amber-700 text-white shadow-sm'
                  : 'border border-[#E4D7C5] bg-white text-[#5C4B3F] hover:bg-amber-50'
              }`}
            >
              All Menu
            </button>
            {sections.map((sec) => (
              <button
                key={sec}
                onClick={() => setActiveSection(sec)}
                className={`shrink-0 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                  activeSection === sec
                    ? 'bg-amber-700 text-white shadow-sm'
                    : 'border border-[#E4D7C5] bg-white text-[#5C4B3F] hover:bg-amber-50'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>

          {/* Menu Grid */}
          {loading ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl border border-[#E7DDD0] bg-white/70"
                />
              ))}
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {filteredMenu.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    item.available
                      ? 'border-[#E7DDD0] bg-white shadow-xs hover:border-amber-500'
                      : 'border-stone-200 bg-stone-100/80 opacity-60'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <DietaryDot dietary={item.dietary} />
                        <span className="text-[11px] font-semibold text-[#8C7A6B]">
                          {item.section}
                        </span>
                      </div>
                      <span className="font-mono text-base font-bold text-[#2A1B12]">
                        {formatINR(item.price)}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-[#1C1613]">{item.name}</h3>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    {item.available ? (
                      <>
                        <button
                          onClick={() => openCustomizeModal(item)}
                          className="flex-1 rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3 py-2.5 text-xs font-bold text-[#2A1B12] transition hover:border-amber-600 hover:bg-amber-50"
                        >
                          + Customize (Sugar/Ice/Note)
                        </button>
                        <button
                          onClick={() => quickAdd(item)}
                          className="rounded-xl bg-[#2A1B12] px-3.5 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-[#3B261A]"
                        >
                          +1 Quick
                        </button>
                      </>
                    ) : (
                      <span className="w-full rounded-xl bg-rose-100 py-2 text-center text-xs font-bold text-rose-700">
                        Currently Unavailable
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cart & Checkout Panel */}
        <div className="lg:col-span-4">
          <div className="sticky top-20 rounded-3xl border border-[#E4D7C5] bg-white p-5 shadow-xl shadow-amber-950/5">
            <div className="flex items-center justify-between border-b border-[#EFE6DA] pb-3.5">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-amber-700" />
                <h2 className="font-display text-xl font-bold text-[#1C1613]">Your Order</h2>
              </div>
              <span className="rounded-full bg-amber-100 px-3 py-0.5 font-mono text-xs font-bold text-amber-900">
                {cart.reduce((s, c) => s + c.qty, 0)} items
              </span>
            </div>

            {/* Dine-in / Takeaway Toggle */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#FAF6F0] p-1">
              {(['dine-in', 'takeaway'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setOrderType(type)}
                  className={`rounded-xl py-2 text-xs font-bold capitalize transition ${
                    orderType === type
                      ? 'bg-[#2A1B12] text-amber-200 shadow-xs'
                      : 'text-[#6E5C4E] hover:text-[#1C1613]'
                  }`}
                >
                  {type === 'dine-in' ? 'Drink Here (Dine-In)' : 'Parcel (Takeaway)'}
                </button>
              ))}
            </div>

            <div className="mt-3">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your Name (for Voice Call Pickup)"
                className="w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-medium text-[#1C1613] outline-none focus:border-amber-600 focus:bg-white"
              />
            </div>

            {/* Cart Lines */}
            <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DFD3C3] bg-[#FAF6F0]/60 p-6 text-center text-xs text-[#7A6658]">
                  Tap any Tea, Chaat, or Snack to add it to your counter order.
                </div>
              ) : (
                cart.map((line) => (
                  <div
                    key={line.lineKey}
                    className="rounded-2xl border border-[#EFE6DA] bg-[#FAF6F0]/70 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#1C1613]">{line.name}</div>
                        <div className="font-mono text-xs text-[#6E5C4E]">
                          {formatINR(line.price)} each
                        </div>
                      </div>
                      <button
                        onClick={() => updateCartQty(line.lineKey, -line.qty)}
                        className="text-stone-400 hover:text-rose-600"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {line.notes.length > 0 || line.customNote ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {line.notes.map((n) => (
                          <span
                            key={n}
                            className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950"
                          >
                            {n}
                          </span>
                        ))}
                        {line.customNote ? (
                          <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-stone-700 ring-1 ring-stone-200">
                            {line.customNote}
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2 rounded-xl border border-[#DFD3C3] bg-white px-1.5 py-1">
                        <button
                          onClick={() => updateCartQty(line.lineKey, -1)}
                          className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-bold">
                          {line.qty}
                        </span>
                        <button
                          onClick={() => updateCartQty(line.lineKey, 1)}
                          className="rounded-lg p-1 text-stone-600 hover:bg-stone-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#2A1B12]">
                        {formatINR(line.price * line.qty)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 ? (
              <div className="mt-3">
                <input
                  type="text"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Overall order note (optional)"
                  className="w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2 text-xs text-[#1C1613] outline-none focus:border-amber-600 focus:bg-white"
                />
              </div>
            ) : null}

            {/* Totals */}
            <div className="mt-4 space-y-1.5 border-t border-[#EFE6DA] pt-3 text-sm">
              <div className="flex justify-between text-[#6E5C4E]">
                <span>Subtotal</span>
                <span className="font-mono font-semibold">{formatINR(cartSubtotal)}</span>
              </div>
              {settings.gstRate > 0 ? (
                <div className="flex justify-between text-[#6E5C4E]">
                  <span>GST ({settings.gstRate}%)</span>
                  <span className="font-mono font-semibold">{formatINR(cartTax)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-bold text-[#1C1613]">
                <span>Total Payable</span>
                <span className="font-mono text-lg text-[#2A1B12]">{formatINR(cartTotal)}</span>
              </div>
            </div>

            {errorMsg ? (
              <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {errorMsg}
              </div>
            ) : null}

            <button
              onClick={() => void submitOrder()}
              disabled={cart.length === 0 || submitting}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2A1B12] py-3.5 text-sm font-bold text-amber-200 shadow-lg shadow-amber-950/15 transition hover:bg-[#3B261A] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              {submitting ? 'Sending Order to Kitchen...' : 'Place Order Now'}
            </button>
          </div>
        </div>
      </div>

      {/* Item Customization Modal */}
      {customizingItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-stone-200 bg-[#FAF6F0] px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <DietaryDot dietary={customizingItem.dietary} />
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    {customizingItem.section}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-[#1C1613]">
                  {customizingItem.name}
                </h3>
                <p className="font-mono text-sm font-bold text-[#2A1B12]">
                  {formatINR(customizingItem.price)}
                </p>
              </div>
              <button
                onClick={() => setCustomizingItem(null)}
                className="rounded-xl p-2 text-stone-500 hover:bg-stone-200/70"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
              {/* Quantity */}
              <div className="flex items-center justify-between rounded-2xl border border-[#EFE6DA] bg-[#FAF6F0] px-4 py-3">
                <span className="text-sm font-bold text-[#1C1613]">Quantity</span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFD3C3] bg-white text-[#1C1613]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-6 text-center font-mono text-base font-bold">{modalQty}</span>
                  <button
                    onClick={() => setModalQty((q) => q + 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFD3C3] bg-white text-[#1C1613]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Quick Sugar / Ice / Spice Note Chips */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#6E5C4E]">
                  Customize Preferences (Tap to Select)
                </label>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {getQuickNoteChips(customizingItem.section).map((chip) => {
                    const selected = modalNotes.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleModalNote(chip)}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                          selected
                            ? 'bg-[#2A1B12] text-amber-200 shadow-xs'
                            : 'border border-[#DFD3C3] bg-white text-[#5C4B3F] hover:border-amber-500'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Relevant Add-ons */}
              {relevantAddonsForItem(customizingItem).length > 0 ? (
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#6E5C4E]">
                    Optional Add-ons
                  </label>
                  <div className="mt-2 space-y-2">
                    {relevantAddonsForItem(customizingItem).map((addon) => {
                      const checked = includeAddonIds.includes(addon.id);
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          onClick={() =>
                            setIncludeAddonIds((prev) =>
                              checked ? prev.filter((i) => i !== addon.id) : [...prev, addon.id]
                            )
                          }
                          className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
                            checked
                              ? 'border-amber-600 bg-amber-50 text-amber-950'
                              : 'border-[#E7DDD0] bg-white text-[#1C1613]'
                          }`}
                        >
                          <span>{addon.name}</span>
                          <span className="font-mono font-bold">+{formatINR(addon.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Custom Note */}
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#6E5C4E]">
                  Special Note for Team
                </label>
                <input
                  type="text"
                  value={modalCustomNote}
                  onChange={(e) => setModalCustomNote(e.target.value)}
                  placeholder="e.g. extra hot, less oil, serve together..."
                  className="mt-2 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-4 py-2.5 text-sm text-[#1C1613] outline-none focus:border-amber-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-stone-200 bg-stone-50 px-6 py-4">
              <div>
                <div className="text-xs text-[#6E5C4E]">Item Total</div>
                <div className="font-mono text-lg font-bold text-[#2A1B12]">
                  {formatINR(
                    (customizingItem.price +
                      includeAddonIds.reduce(
                        (s, id) => s + (addons.find((a) => a.id === id)?.price ?? 0),
                        0
                      )) *
                      modalQty
                  )}
                </div>
              </div>
              <button
                onClick={confirmAddToCart}
                className="rounded-2xl bg-[#2A1B12] px-6 py-3 text-sm font-bold text-amber-200 hover:bg-[#3B261A]"
              >
                Add to Order
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Order Placed Confirmation Modal */}
      {placedOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div className="mt-3 text-xs font-bold uppercase tracking-widest text-emerald-700">
              Sent to Kitchen Team
            </div>
            <h3 className="mt-1 font-display text-3xl font-bold text-[#1C1613]">
              Order {placedOrder.id}
            </h3>
            <p className="mt-1 text-xs text-[#6E5C4E]">{formatDateTime(placedOrder.createdAt)}</p>

            <div className="mt-4 rounded-2xl bg-[#FAF6F0] p-4 text-left text-xs">
              <div className="mb-2 flex justify-between font-bold text-[#1C1613]">
                <span>Guest: {placedOrder.customerName}</span>
                <span className="font-mono">{formatINR(placedOrder.total)}</span>
              </div>
              <ul className="space-y-1 text-[#5C4B3F]">
                {placedOrder.items.map((item, idx) => (
                  <li key={idx}>
                    {item.qty} &times; {item.name}
                    {item.notes.length > 0 || item.customNote
                      ? ` (${[...item.notes, item.customNote].filter(Boolean).join(', ')})`
                      : ''}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              <Volume2 className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                Please wait near the counter. This tablet will call out{' '}
                <strong>{placedOrder.id}</strong> when your order is ready!
              </span>
            </div>

            <button
              onClick={() => setPlacedOrder(null)}
              className="mt-5 w-full rounded-2xl bg-[#2A1B12] py-3.5 text-sm font-bold text-amber-200 hover:bg-[#3B261A]"
            >
              Done &bull; Start Next Order
            </button>
          </div>
        </div>
      ) : null}

      {/* VOICE READY NOTIFICATION POPUP */}
      {readyPopupOrder ? (
        <div className="fixed inset-x-4 top-6 z-50 mx-auto max-w-xl animate-bounce">
          <div className="rounded-3xl border-4 border-emerald-400 bg-[#112A1D] p-6 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-400 text-[#0B2015]">
                  <Volume2 className="h-8 w-8" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                    Order Ready for Pickup
                  </div>
                  <div className="font-display text-3xl font-bold text-white">
                    {readyPopupOrder.order.id} &bull; {readyPopupOrder.order.customerName}
                  </div>
                  <p className="mt-1 text-xs text-emerald-100/85">
                    {readyPopupOrder.spokenText}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReadyPopupOrder(null)}
                className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
                aria-label="Dismiss notification"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  ChefHat,
  CreditCard,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { DietaryDot } from '@/components/DietaryDot';
import { PinGate } from '@/components/PinGate';
import { ThermalReceiptModal } from '@/components/ThermalReceipt';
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
import type {
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
} from '@/lib/types';
import { playAttentionChime, unlockAudio } from '@/lib/voice';

export default function PosPage() {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'queue' | 'billing'>('queue');
  const [queueFilter, setQueueFilter] = useState<'active' | 'ready' | 'completed' | 'all'>('active');
  const [kitchenDingEnabled, setKitchenDingEnabled] = useState(true);
  const knownPendingIdsRef = useRef<Set<string> | null>(null);
  const pollSeqRef = useRef(0);
  const inFlightOrdersRef = useRef(false);

  // Billing settlement modal for an existing order
  const [settlingOrder, setSettlingOrder] = useState<Order | null>(null);
  const [settleDiscount, setSettleDiscount] = useState('0');
  const [settleMethod, setSettleMethod] = useState<Exclude<PaymentMethod, null>>('upi');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  // Quick Walk-in Billing state
  const [posSearch, setPosSearch] = useState('');
  const [posSection, setPosSection] = useState('All');
  const [posCart, setPosCart] = useState<OrderItem[]>([]);
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posOrderType, setPosOrderType] = useState<OrderType>('dine-in');
  const [posDiscount, setPosDiscount] = useState('0');
  const [posPayMethod, setPosPayMethod] = useState<'unpaid' | 'cash' | 'upi' | 'card'>('cash');
  const [posNote, setPosNote] = useState('');
  const [creatingBill, setCreatingBill] = useState(false);

  const loadOrdersOnly = useCallback(async () => {
    if (inFlightOrdersRef.current) return;
    inFlightOrdersRef.current = true;
    const mySeq = ++pollSeqRef.current;
    try {
      const ordersRes = await fetchOrders(250);
      if (mySeq !== pollSeqRef.current) return;
      setOrders(ordersRes);

      if (knownPendingIdsRef.current === null) {
        knownPendingIdsRef.current = new Set(ordersRes.map((o) => o.id));
      } else {
        let hasNewIncoming = false;
        for (const o of ordersRes) {
          if (!knownPendingIdsRef.current.has(o.id)) {
            knownPendingIdsRef.current.add(o.id);
            if (o.source === 'kiosk' && o.status === 'pending') {
              hasNewIncoming = true;
            }
          }
        }
        if (hasNewIncoming && kitchenDingEnabled) {
          playAttentionChime();
        }
      }
    } catch {
      // Retry on next cycle
    } finally {
      inFlightOrdersRef.current = false;
      setLoading(false);
    }
  }, [kitchenDingEnabled]);

  const loadAll = useCallback(async () => {
    try {
      const [menuRes, settingsRes] = await Promise.all([fetchMenu(), fetchSettings()]);
      setMenu(menuRes);
      setSettings(settingsRes);
    } catch {
      // Keep existing state
    }
    await loadOrdersOnly();
  }, [loadOrdersOnly]);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void loadAll();
    }, 0);
    const timer = setInterval(() => {
      void loadOrdersOnly();
    }, 2000);
    const unsub = subscribeSync((reason) => {
      if (reason === 'orders') void loadOrdersOnly();
      else void loadAll();
    });
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
      unsub();
    };
  }, [loadAll, loadOrdersOnly]);

  async function patchOrder(
    id: string,
    payload: {
      status?: OrderStatus;
      paymentStatus?: 'paid' | 'unpaid';
      paymentMethod?: PaymentMethod;
      discount?: number;
      reannounce?: boolean;
    }
  ): Promise<Order | null> {
    pollSeqRef.current += 1;
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { order: Order };
    pollSeqRef.current += 1;
    setOrders((prev) => prev.map((o) => (o.id === id ? data.order : o)));
    broadcastSync('orders');
    return data.order;
  }

  const counts = useMemo(() => {
    return {
      active: orders.filter((o) => o.status === 'pending' || o.status === 'preparing').length,
      ready: orders.filter((o) => o.status === 'ready').length,
      completed: orders.filter((o) => o.status === 'completed').length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (queueFilter === 'active') return o.status === 'pending' || o.status === 'preparing';
      if (queueFilter === 'ready') return o.status === 'ready';
      if (queueFilter === 'completed') return o.status === 'completed';
      return true;
    });
  }, [orders, queueFilter]);

  const sections = useMemo(() => {
    const present = new Set(menu.map((m) => m.section));
    const ordered = SECTION_ORDER.filter((s) => present.has(s));
    for (const s of present) {
      if (!ordered.includes(s)) ordered.push(s);
    }
    return ordered;
  }, [menu]);

  const filteredPosMenu = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    return menu.filter((item) => {
      if (!item.available) return false;
      if (posSection !== 'All' && item.section !== posSection) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.section.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menu, posSection, posSearch]);

  const posSubtotal = useMemo(
    () => posCart.reduce((s, item) => s + item.price * item.qty, 0),
    [posCart]
  );
  const posDiscNum = Math.max(0, Math.min(posSubtotal, Number(posDiscount) || 0));
  const posTax = Math.round((((posSubtotal - posDiscNum) * settings.gstRate) / 100) * 100) / 100;
  const posTotal = Math.round((posSubtotal - posDiscNum + posTax) * 100) / 100;

  function addPosItem(item: MenuItem) {
    setPosCart((prev) => {
      const idx = prev.findIndex((i) => i.menuItemId === item.id && i.notes.length === 0 && !i.customNote);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [
        ...prev,
        {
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

  function togglePosLineNote(idx: number, note: string) {
    setPosCart((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const exists = line.notes.includes(note);
        return {
          ...line,
          notes: exists ? line.notes.filter((n) => n !== note) : [...line.notes, note],
        };
      })
    );
  }

  async function submitPosBill(markReadyImmediately: boolean) {
    if (posCart.length === 0) return;
    setCreatingBill(true);
    try {
      const isPaid = posPayMethod !== 'unpaid';
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: posCustomerName.trim() || 'Walk-in Guest',
          orderType: posOrderType,
          source: 'pos',
          items: posCart,
          orderNote: posNote.trim(),
          discount: posDiscNum,
          paymentStatus: isPaid ? 'paid' : 'unpaid',
          paymentMethod: isPaid ? posPayMethod : null,
          status: markReadyImmediately ? 'completed' : 'pending',
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { order: Order };
      setPosCart([]);
      setPosCustomerName('');
      setPosDiscount('0');
      setPosNote('');
      setReceiptOrder(data.order);
      broadcastSync('orders');
      void loadAll();
    } finally {
      setCreatingBill(false);
    }
  }

  async function confirmSettlement(completeOrder: boolean) {
    if (!settlingOrder) return;
    const updated = await patchOrder(settlingOrder.id, {
      paymentStatus: 'paid',
      paymentMethod: settleMethod,
      discount: Number(settleDiscount) || 0,
      status: completeOrder ? 'completed' : settlingOrder.status,
    });
    setSettlingOrder(null);
    if (updated) {
      setReceiptOrder(updated);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0]">
      <AppNav shopName={settings.shopName} />

      <PinGate title="Billing & Kitchen POS" requirePin={settings.requirePin}>
        <div className="no-print mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {/* POS Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E7DDD0] bg-white p-5 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <ChefHat className="h-5 w-5 text-amber-700" />
                <h1 className="font-display text-2xl font-bold text-[#1C1613]">
                  Team Kitchen &amp; Billing POS
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-[#6E5C4E]">
                Live orders from Counter Tablet appear automatically &bull; Click{' '}
                <strong>Notify Ready</strong> to trigger voice call on counter tablet.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  unlockAudio();
                  setKitchenDingEnabled((v) => !v);
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  kitchenDingEnabled
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-stone-100 text-stone-600'
                }`}
              >
                {kitchenDingEnabled ? 'New Order Ding: ON' : 'New Order Ding: OFF'}
              </button>

              <button
                onClick={() => void loadAll()}
                className="flex items-center gap-1.5 rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2 text-xs font-bold text-[#1C1613] hover:bg-amber-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync
              </button>

              <div className="flex rounded-2xl bg-[#EFE6DA] p-1">
                <button
                  onClick={() => setActiveTab('queue')}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    activeTab === 'queue'
                      ? 'bg-[#2A1B12] text-amber-200'
                      : 'text-[#5C4B3F] hover:text-[#1C1613]'
                  }`}
                >
                  <BellRing className="h-4 w-4" />
                  Order Queue ({counts.active + counts.ready})
                </button>
                <button
                  onClick={() => setActiveTab('billing')}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    activeTab === 'billing'
                      ? 'bg-[#2A1B12] text-amber-200'
                      : 'text-[#5C4B3F] hover:text-[#1C1613]'
                  }`}
                >
                  <ReceiptText className="h-4 w-4" />
                  Quick Walk-In Bill
                </button>
              </div>
            </div>
          </div>

          {activeTab === 'queue' ? (
            <div className="mt-6">
              {/* Queue Filter Pills */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['active', `Kitchen Active (${counts.active})`],
                    ['ready', `Ready / Voice Called (${counts.ready})`],
                    ['completed', `Completed (${counts.completed})`],
                    ['all', `All Orders (${orders.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setQueueFilter(key)}
                    className={`rounded-2xl px-4 py-2 text-xs font-bold transition ${
                      queueFilter === key
                        ? 'bg-amber-700 text-white shadow-xs'
                        : 'border border-[#DFD3C3] bg-white text-[#5C4B3F] hover:bg-amber-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-64 animate-pulse rounded-3xl border border-[#E7DDD0] bg-white"
                    />
                  ))}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="mt-6 rounded-3xl border border-dashed border-[#D8CBB8] bg-white p-12 text-center">
                  <p className="text-sm font-semibold text-[#6E5C4E]">
                    No orders in this queue right now. Orders placed on the Counter Tablet will pop
                    in here automatically.
                  </p>
                </div>
              ) : (
                <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className={`flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-xs transition ${
                        order.status === 'ready'
                          ? 'border-emerald-400 ring-2 ring-emerald-200/70'
                          : order.status === 'pending'
                          ? 'border-amber-400 ring-2 ring-amber-200/60'
                          : 'border-[#E7DDD0]'
                      }`}
                    >
                      <div>
                        {/* Ticket Top */}
                        <div className="flex items-start justify-between gap-2 border-b border-[#F3ECE2] pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-lg font-bold text-[#1C1613]">
                                {order.id}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                  order.status === 'pending'
                                    ? 'bg-amber-100 text-amber-900'
                                    : order.status === 'preparing'
                                    ? 'bg-sky-100 text-sky-900'
                                    : order.status === 'ready'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : order.status === 'completed'
                                    ? 'bg-stone-200 text-stone-700'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {order.status}
                              </span>
                            </div>
                            <div className="mt-1 text-xs font-semibold text-[#5C4B3F]">
                              {order.customerName} &bull;{' '}
                              {order.orderType === 'takeaway' ? 'Parcel' : 'Dine-In'} &bull;{' '}
                              <span className="uppercase text-amber-800">{order.source}</span>
                            </div>
                            <div className="text-[11px] text-[#8C7A6B]">
                              {formatDateTime(order.createdAt)}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-mono text-base font-bold text-[#2A1B12]">
                              {formatINR(order.total)}
                            </div>
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                order.paymentStatus === 'paid'
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {order.paymentStatus === 'paid'
                                ? `Paid (${order.paymentMethod || 'cash'})`
                                : 'Unpaid'}
                            </span>
                          </div>
                        </div>

                        {/* Items & Notes */}
                        <div className="mt-3 space-y-2.5">
                          {order.items.map((item, idx) => (
                            <div
                              key={`${item.menuItemId}-${idx}`}
                              className="rounded-2xl bg-[#FAF6F0] px-3 py-2.5"
                            >
                              <div className="flex items-center justify-between text-sm font-bold text-[#1C1613]">
                                <span>
                                  {item.qty} &times; {item.name}
                                </span>
                                <span className="font-mono text-xs text-[#6E5C4E]">
                                  {formatINR(item.price * item.qty)}
                                </span>
                              </div>
                              {item.notes.length > 0 || item.customNote ? (
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {item.notes.map((n) => (
                                    <span
                                      key={n}
                                      className="rounded-md bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-950"
                                    >
                                      {n}
                                    </span>
                                  ))}
                                  {item.customNote ? (
                                    <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-800 ring-1 ring-amber-300">
                                      Note: {item.customNote}
                                    </span>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          ))}

                          {order.orderNote ? (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
                              Order Note: {order.orderNote}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="mt-4 space-y-2 border-t border-[#F3ECE2] pt-3.5">
                        <div className="flex flex-wrap gap-2">
                          {order.status === 'pending' ? (
                            <button
                              onClick={() => void patchOrder(order.id, { status: 'preparing' })}
                              className="flex-1 rounded-xl bg-sky-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-sky-600"
                            >
                              Start Preparing
                            </button>
                          ) : null}

                          {order.status === 'pending' || order.status === 'preparing' ? (
                            <button
                              onClick={() => void patchOrder(order.id, { status: 'ready' })}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-600"
                            >
                              <Volume2 className="h-4 w-4" />
                              Notify Ready (Voice)
                            </button>
                          ) : null}

                          {order.status === 'ready' ? (
                            <button
                              onClick={() =>
                                void patchOrder(order.id, { status: 'ready', reannounce: true })
                              }
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-600"
                            >
                              <Volume2 className="h-4 w-4" />
                              Re-announce Voice
                            </button>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {order.paymentStatus !== 'paid' ? (
                            <button
                              onClick={() => {
                                setSettlingOrder(order);
                                setSettleDiscount(String(order.discount || 0));
                                setSettleMethod('upi');
                              }}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2A1B12] px-3 py-2 text-xs font-bold text-amber-200 hover:bg-[#3B261A]"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Bill &amp; Collect
                            </button>
                          ) : (
                            <button
                              onClick={() => setReceiptOrder(order)}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DFD3C3] bg-white px-3 py-2 text-xs font-bold text-[#1C1613] hover:bg-[#FAF6F0]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print Bill
                            </button>
                          )}

                          {order.status === 'ready' ? (
                            <button
                              onClick={() => void patchOrder(order.id, { status: 'completed' })}
                              className="flex items-center justify-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Picked Up
                            </button>
                          ) : null}

                          {order.status === 'pending' ? (
                            <button
                              onClick={() => void patchOrder(order.id, { status: 'cancelled' })}
                              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Cancel
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* QUICK WALK-IN BILLING TAB */
            <div className="mt-6 grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8C7A6B]" />
                    <input
                      type="text"
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      placeholder="Quick search menu item..."
                      className="w-full rounded-2xl border border-[#DFD3C3] bg-white py-3 pr-4 pl-10 text-sm outline-none focus:border-amber-600"
                    />
                  </div>
                  <select
                    value={posSection}
                    onChange={(e) => setPosSection(e.target.value)}
                    className="rounded-2xl border border-[#DFD3C3] bg-white px-4 py-3 text-sm font-semibold text-[#1C1613] outline-none focus:border-amber-600"
                  >
                    <option value="All">All Sections</option>
                    {sections.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-4 grid max-h-[65vh] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredPosMenu.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => addPosItem(item)}
                      className="flex items-center justify-between rounded-2xl border border-[#E7DDD0] bg-white p-3.5 text-left shadow-xs transition hover:border-amber-600 hover:bg-amber-50/40"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <DietaryDot dietary={item.dietary} />
                          <span className="truncate text-sm font-bold text-[#1C1613]">
                            {item.name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#8C7A6B]">{item.section}</div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-bold text-[#2A1B12]">
                        {formatINR(item.price)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right Counter Bill Builder */}
              <div className="lg:col-span-5">
                <div className="rounded-3xl border border-[#E4D7C5] bg-white p-5 shadow-lg">
                  <h2 className="font-display text-xl font-bold text-[#1C1613]">
                    Walk-In Counter Bill
                  </h2>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={posCustomerName}
                      onChange={(e) => setPosCustomerName(e.target.value)}
                      placeholder="Guest Name (optional)"
                      className="rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3 py-2 text-xs font-medium outline-none focus:border-amber-600"
                    />
                    <select
                      value={posOrderType}
                      onChange={(e) => setPosOrderType(e.target.value as OrderType)}
                      className="rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold outline-none"
                    >
                      <option value="dine-in">Dine-In</option>
                      <option value="takeaway">Parcel / Takeaway</option>
                    </select>
                  </div>

                  <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                    {posCart.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#DFD3C3] p-6 text-center text-xs text-[#7A6658]">
                        Tap items on the left to add them to this counter bill.
                      </div>
                    ) : (
                      posCart.map((line, idx) => (
                        <div
                          key={`${line.menuItemId}-${idx}`}
                          className="rounded-2xl border border-[#EFE6DA] bg-[#FAF6F0] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1C1613]">{line.name}</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() =>
                                  setPosCart((prev) =>
                                    prev
                                      .map((l, i) => (i === idx ? { ...l, qty: l.qty - 1 } : l))
                                      .filter((l) => l.qty > 0)
                                  )
                                }
                                className="rounded-lg border border-[#DFD3C3] bg-white p-1"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center font-mono text-xs font-bold">
                                {line.qty}
                              </span>
                              <button
                                onClick={() =>
                                  setPosCart((prev) =>
                                    prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l))
                                  )
                                }
                                className="rounded-lg border border-[#DFD3C3] bg-white p-1"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <button
                                onClick={() =>
                                  setPosCart((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="ml-1 text-stone-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Quick Note Chips */}
                          <div className="mt-2 flex flex-wrap gap-1">
                            {getQuickNoteChips(line.section)
                              .slice(0, 4)
                              .map((chip) => {
                                const on = line.notes.includes(chip);
                                return (
                                  <button
                                    key={chip}
                                    type="button"
                                    onClick={() => togglePosLineNote(idx, chip)}
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                      on
                                        ? 'bg-[#2A1B12] text-amber-200'
                                        : 'bg-white text-stone-600 ring-1 ring-stone-200'
                                    }`}
                                  >
                                    {chip}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-[#6E5C4E]">
                        Discount (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={posDiscount}
                        onChange={(e) => setPosDiscount(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3 py-2 font-mono text-xs font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-[#6E5C4E]">
                        Payment
                      </label>
                      <select
                        value={posPayMethod}
                        onChange={(e) =>
                          setPosPayMethod(e.target.value as 'unpaid' | 'cash' | 'upi' | 'card')
                        }
                        className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3 py-2 text-xs font-bold outline-none"
                      >
                        <option value="cash">Paid • Cash</option>
                        <option value="upi">Paid • UPI</option>
                        <option value="card">Paid • Card</option>
                        <option value="unpaid">Unpaid (Pay Later)</option>
                      </select>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={posNote}
                    onChange={(e) => setPosNote(e.target.value)}
                    placeholder="Order note (optional)"
                    className="mt-2.5 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3 py-2 text-xs outline-none"
                  />

                  <div className="mt-4 space-y-1 border-t border-[#EFE6DA] pt-3 text-xs">
                    <div className="flex justify-between text-[#6E5C4E]">
                      <span>Subtotal</span>
                      <span className="font-mono font-semibold">{formatINR(posSubtotal)}</span>
                    </div>
                    {posDiscNum > 0 ? (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span className="font-mono font-semibold">-{formatINR(posDiscNum)}</span>
                      </div>
                    ) : null}
                    {settings.gstRate > 0 ? (
                      <div className="flex justify-between text-[#6E5C4E]">
                        <span>GST ({settings.gstRate}%)</span>
                        <span className="font-mono font-semibold">{formatINR(posTax)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-base font-bold text-[#1C1613]">
                      <span>Grand Total</span>
                      <span className="font-mono">{formatINR(posTotal)}</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => void submitPosBill(false)}
                      disabled={posCart.length === 0 || creatingBill}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#2A1B12] bg-white py-3 text-xs font-bold text-[#2A1B12] hover:bg-amber-50 disabled:opacity-40"
                    >
                      <Sparkles className="h-4 w-4" />
                      Send to Kitchen
                    </button>
                    <button
                      onClick={() => void submitPosBill(true)}
                      disabled={posCart.length === 0 || creatingBill}
                      className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#2A1B12] py-3 text-xs font-bold text-amber-200 hover:bg-[#3B261A] disabled:opacity-40"
                    >
                      <Printer className="h-4 w-4" />
                      Bill &amp; Print
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </PinGate>

      {/* Settlement Modal */}
      {settlingOrder ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#1C1613]">
                  Collect Payment &bull; {settlingOrder.id}
                </h3>
                <p className="text-xs text-[#6E5C4E]">{settlingOrder.customerName}</p>
              </div>
              <button
                onClick={() => setSettlingOrder(null)}
                className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase text-[#6E5C4E]">Payment Mode</label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['upi', 'cash', 'card'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setSettleMethod(m)}
                      className={`rounded-xl py-2.5 text-xs font-bold uppercase transition ${
                        settleMethod === m
                          ? 'bg-[#2A1B12] text-amber-200'
                          : 'border border-[#DFD3C3] bg-[#FAF6F0] text-[#5C4B3F]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-[#6E5C4E]">
                  Discount Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={settlingOrder.subtotal}
                  value={settleDiscount}
                  onChange={(e) => setSettleDiscount(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 font-mono text-sm font-bold outline-none focus:border-amber-600"
                />
              </div>

              <div className="rounded-2xl bg-[#FAF6F0] p-4 text-sm">
                <div className="flex justify-between text-[#6E5C4E]">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatINR(settlingOrder.subtotal)}</span>
                </div>
                <div className="mt-1 flex justify-between font-bold text-[#1C1613]">
                  <span>Final Payable</span>
                  <span className="font-mono text-lg">
                    {formatINR(
                      Math.max(0, settlingOrder.subtotal - (Number(settleDiscount) || 0)) *
                        (1 + settings.gstRate / 100)
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => void confirmSettlement(false)}
                  className="rounded-2xl border border-[#2A1B12] bg-white py-3 text-xs font-bold text-[#2A1B12] hover:bg-amber-50"
                >
                  Mark Paid Only
                </button>
                <button
                  onClick={() => void confirmSettlement(true)}
                  className="rounded-2xl bg-[#2A1B12] py-3 text-xs font-bold text-amber-200 hover:bg-[#3B261A]"
                >
                  Pay, Complete &amp; Print
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {receiptOrder ? (
        <ThermalReceiptModal
          order={receiptOrder}
          settings={settings}
          onClose={() => setReceiptOrder(null)}
        />
      ) : null}
    </div>
  );
}

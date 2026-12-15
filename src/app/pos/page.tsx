'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  ChefHat,
  CreditCard,
  Edit3,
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
import { buildUpiUri, QrCodeBox } from '@/components/QrCodeBox';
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
import {
  DEFAULT_SETTINGS,
  getQuickNoteChips,
  isBeverageSection,
  SECTION_ORDER,
} from '@/lib/menu-seed';
import type {
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentSplit,
} from '@/lib/types';
import { playAttentionChime, unlockAudio } from '@/lib/voice';

export default function PosPage() {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'queue' | 'billing'>('queue');
  const [queueFilter, setQueueFilter] = useState<'active' | 'ready' | 'completed' | 'all'>('active');
  const [stationFilter, setStationFilter] = useState<'all' | 'beverages' | 'kitchen'>('all');
  const [kitchenDingEnabled, setKitchenDingEnabled] = useState(true);
  const knownPendingIdsRef = useRef<Set<string> | null>(null);
  const pollSeqRef = useRef(0);
  const inFlightOrdersRef = useRef(false);

  // Settlement modal
  const [settlingOrder, setSettlingOrder] = useState<Order | null>(null);
  const [settleDiscount, setSettleDiscount] = useState('0');
  const [settleMethod, setSettleMethod] = useState<Exclude<PaymentMethod, null>>('upi');
  const [splitCash, setSplitCash] = useState('0');
  const [splitUpi, setSplitUpi] = useState('0');
  const [splitCard, setSplitCard] = useState('0');
  const [settleError, setSettleError] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  // Edit Order Items modal
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editItems, setEditItems] = useState<OrderItem[]>([]);
  const [editItemSearch, setEditItemSearch] = useState('');

  // Cancel Order modal
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('Guest cancelled');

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
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (inFlightOrdersRef.current) return;
    inFlightOrdersRef.current = true;
    const mySeq = ++pollSeqRef.current;
    try {
      const ordersRes = await fetchOrders(150, 'active');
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
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadOrdersOnly();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const unsub = subscribeSync((reason) => {
      if (reason === 'orders') void loadOrdersOnly();
      else void loadAll();
    });
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      unsub();
    };
  }, [loadAll, loadOrdersOnly]);

  async function patchOrder(
    id: string,
    payload: {
      status?: OrderStatus;
      paymentStatus?: 'paid' | 'unpaid';
      paymentMethod?: PaymentMethod;
      paymentSplit?: PaymentSplit;
      discount?: number;
      cancelReason?: string;
      reannounce?: boolean;
      items?: OrderItem[];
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
      if (queueFilter === 'active' && o.status !== 'pending' && o.status !== 'preparing') {
        return false;
      }
      if (queueFilter === 'ready' && o.status !== 'ready') return false;
      if (queueFilter === 'completed' && o.status !== 'completed') return false;

      if (stationFilter === 'beverages') {
        return o.items.some((i) => isBeverageSection(i.section));
      }
      if (stationFilter === 'kitchen') {
        return o.items.some((i) => !isBeverageSection(i.section));
      }
      return true;
    });
  }, [orders, queueFilter, stationFilter]);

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
      const idx = prev.findIndex(
        (i) => i.menuItemId === item.id && i.notes.length === 0 && !i.customNote
      );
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

  const settlePayable = useMemo(() => {
    if (!settlingOrder) return 0;
    const disc = Math.max(0, Math.min(settlingOrder.subtotal, Number(settleDiscount) || 0));
    const taxable = Math.max(0, settlingOrder.subtotal - disc);
    const tax = Math.round(((taxable * settings.gstRate) / 100) * 100) / 100;
    return Math.round((taxable + tax) * 100) / 100;
  }, [settlingOrder, settleDiscount, settings.gstRate]);

  async function confirmSettlement(completeOrder: boolean) {
    if (!settlingOrder) return;
    setSettleError('');

    let paymentSplit: PaymentSplit | undefined;
    if (settleMethod === 'split') {
      const cash = Math.max(0, Number(splitCash) || 0);
      const upi = Math.max(0, Number(splitUpi) || 0);
      const card = Math.max(0, Number(splitCard) || 0);
      const sum = Math.round((cash + upi + card) * 100) / 100;
      if (Math.abs(sum - settlePayable) > 0.5) {
        setSettleError(
          `Split amounts (${formatINR(sum)}) must equal final total (${formatINR(settlePayable)}).`
        );
        return;
      }
      paymentSplit = { cash, upi, card };
    }

    const updated = await patchOrder(settlingOrder.id, {
      paymentStatus: 'paid',
      paymentMethod: settleMethod,
      paymentSplit,
      discount: Number(settleDiscount) || 0,
      status: completeOrder ? 'completed' : settlingOrder.status,
    });
    setSettlingOrder(null);
    if (updated) {
      setReceiptOrder(updated);
    }
  }

  async function saveEditedOrder() {
    if (!editingOrder || editItems.length === 0) return;
    await patchOrder(editingOrder.id, { items: editItems });
    setEditingOrder(null);
  }

  async function confirmCancelOrder() {
    if (!cancellingOrder || !cancelReason.trim()) return;
    await patchOrder(cancellingOrder.id, {
      status: 'cancelled',
      cancelReason: cancelReason.trim(),
    });
    setCancellingOrder(null);
  }

  const settleUpiAmount =
    settleMethod === 'upi'
      ? settlePayable
      : settleMethod === 'split'
      ? Math.max(0, Number(splitUpi) || 0)
      : 0;

  const settleUpiUri =
    settlingOrder && settings.upiId && settleUpiAmount > 0
      ? buildUpiUri({
          upiId: settings.upiId,
          shopName: settings.shopName,
          amount: settleUpiAmount,
          orderId: settlingOrder.id,
        })
      : '';

  return (
    <div className="min-h-screen bg-transparent">
      <AppNav shopName={settings.shopName} />

      <PinGate title="Billing & Kitchen POS" requirePin={settings.requirePin}>
        <div className="no-print mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {/* POS Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#F1D8D6] bg-white p-5 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <ChefHat className="h-5 w-5 text-[#C30B12]" />
                <h1 className="font-display text-2xl font-bold text-[#1B1112]">
                  Team Kitchen &amp; Billing POS
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-[#6B4C4E]">
                Live active orders sync automatically &bull; Click <strong>Notify Ready</strong> to
                trigger voice call on counter tablet.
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
                className="flex items-center gap-1.5 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF1EE]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync
              </button>

              <div className="flex rounded-2xl bg-[#FFF1EE] p-1">
                <button
                  onClick={() => setActiveTab('queue')}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    activeTab === 'queue'
                      ? 'bg-[#C30B12] text-white'
                      : 'text-[#5C3A3D] hover:text-[#1B1112]'
                  }`}
                >
                  <BellRing className="h-4 w-4" />
                  Order Queue ({counts.active + counts.ready})
                </button>
                <button
                  onClick={() => setActiveTab('billing')}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    activeTab === 'billing'
                      ? 'bg-[#C30B12] text-white'
                      : 'text-[#5C3A3D] hover:text-[#1B1112]'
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
              {/* Queue + Station Filters */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['active', `Kitchen Active (${counts.active})`],
                      ['ready', `Ready / Voice Called (${counts.ready})`],
                      ['completed', `Completed (${counts.completed})`],
                      ['all', `All Active View (${orders.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setQueueFilter(key)}
                      className={`rounded-2xl px-4 py-2 text-xs font-bold transition ${
                        queueFilter === key
                          ? 'bg-[#C30B12] text-white shadow-xs'
                          : 'border border-[#ECCACA] bg-white text-[#5C3A3D] hover:bg-[#FFF1EE]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Station Split */}
                <div className="flex items-center gap-1 rounded-2xl border border-[#F1D8D6] bg-white p-1">
                  {(
                    [
                      ['all', 'All Stations'],
                      ['beverages', 'Beverage Counter'],
                      ['kitchen', 'Kitchen & Chaat'],
                    ] as const
                  ).map(([st, label]) => (
                    <button
                      key={st}
                      onClick={() => setStationFilter(st)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        stationFilter === st
                          ? 'bg-[#F7941D] text-white'
                          : 'text-[#5C3A3D] hover:bg-[#FFF8F6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-64 animate-pulse rounded-3xl border border-[#F1D8D6] bg-white"
                    />
                  ))}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="mt-6 rounded-3xl border border-dashed border-[#E6C2BF] bg-white p-12 text-center">
                  <p className="text-sm font-semibold text-[#6B4C4E]">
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
                          ? 'border-[#F7941D] ring-2 ring-[#F7941D]/45'
                          : 'border-[#F1D8D6]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 border-b border-[#F9E4E2] pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-[#C30B12] px-2.5 py-0.5 font-mono text-sm font-bold text-[#FAC50F]">
                                #{order.tokenNumber}
                              </span>
                              <span className="font-mono text-xs font-bold text-[#6B4C4E]">
                                {order.id}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  order.status === 'pending'
                                    ? 'bg-[#FFEBD2] text-[#8F2800]'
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
                            <div className="mt-1.5 text-xs font-semibold text-[#5C3A3D]">
                              {order.customerName}
                              {order.tableLabel ? ` • ${order.tableLabel}` : ''} &bull;{' '}
                              {order.orderType === 'takeaway' ? 'Parcel' : 'Dine-In'} &bull;{' '}
                              <span className="uppercase text-[#C30B12]">{order.source}</span>
                            </div>
                            <div className="text-[11px] text-[#916E71]">
                              {formatDateTime(order.createdAt)}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-mono text-base font-bold text-[#C30B12]">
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

                        <div className="mt-3 space-y-2.5">
                          {order.items
                            .filter((item) => {
                              if (stationFilter === 'beverages') {
                                return isBeverageSection(item.section);
                              }
                              if (stationFilter === 'kitchen') {
                                return !isBeverageSection(item.section);
                              }
                              return true;
                            })
                            .map((item, idx) => (
                              <div
                                key={`${item.menuItemId}-${idx}`}
                                className="rounded-2xl bg-[#FFF8F6] px-3 py-2.5"
                              >
                                <div className="flex items-center justify-between text-sm font-bold text-[#1B1112]">
                                  <span>
                                    {item.qty} &times; {item.name}
                                  </span>
                                  <span className="font-mono text-xs text-[#6B4C4E]">
                                    {formatINR(item.price * item.qty)}
                                  </span>
                                </div>
                                {item.notes.length > 0 || item.customNote ? (
                                  <div className="mt-1.5 flex flex-wrap gap-1">
                                    {item.notes.map((n) => (
                                      <span
                                        key={n}
                                        className="rounded-md bg-[#FFE5B4] px-2 py-0.5 text-[11px] font-bold text-[#5C1A00]"
                                      >
                                        {n}
                                      </span>
                                    ))}
                                    {item.customNote ? (
                                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-800 ring-1 ring-[#F7941D]/60">
                                        Note: {item.customNote}
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            ))}

                          {order.orderNote ? (
                            <div className="rounded-xl border border-[#F7941D]/45 bg-[#FFF7E8] px-3 py-2 text-xs font-semibold text-[#5C1A00]">
                              Order Note: {order.orderNote}
                            </div>
                          ) : null}

                          {order.status === 'cancelled' && order.cancelReason ? (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                              Cancelled: {order.cancelReason}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-4 space-y-2 border-t border-[#F9E4E2] pt-3.5">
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
                          {order.paymentStatus !== 'paid' && order.status !== 'cancelled' ? (
                            <button
                              onClick={() => {
                                setSettlingOrder(order);
                                setSettleDiscount(String(order.discount || 0));
                                setSettleMethod('upi');
                                setSplitCash('0');
                                setSplitUpi(String(order.total));
                                setSplitCard('0');
                                setSettleError('');
                              }}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C30B12] px-3 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
                            >
                              <CreditCard className="h-3.5 w-3.5 text-[#FAC50F]" />
                              Bill &amp; Collect
                            </button>
                          ) : (
                            <button
                              onClick={() => setReceiptOrder(order)}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#ECCACA] bg-white px-3 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF8F6]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print Bill
                            </button>
                          )}

                          {(order.status === 'pending' || order.status === 'preparing') &&
                          order.paymentStatus !== 'paid' ? (
                            <button
                              onClick={() => {
                                setEditingOrder(order);
                                setEditItems(order.items.map((i) => ({ ...i })));
                                setEditItemSearch('');
                              }}
                              className="flex items-center justify-center gap-1 rounded-xl border border-[#ECCACA] bg-white px-2.5 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF8F6]"
                              title="Edit Items / Qty"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}

                          {order.status === 'ready' ? (
                            <button
                              onClick={() => void patchOrder(order.id, { status: 'completed' })}
                              className="flex items-center justify-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Picked Up
                            </button>
                          ) : null}

                          {order.status === 'pending' || order.status === 'preparing' ? (
                            <button
                              onClick={() => {
                                setCancellingOrder(order);
                                setCancelReason('Guest cancelled');
                              }}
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
                    <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#916E71]" />
                    <input
                      type="text"
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      placeholder="Quick search menu item..."
                      className="w-full rounded-2xl border border-[#ECCACA] bg-white py-3 pr-4 pl-10 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <select
                    value={posSection}
                    onChange={(e) => setPosSection(e.target.value)}
                    className="rounded-2xl border border-[#ECCACA] bg-white px-4 py-3 text-sm font-semibold text-[#1B1112] outline-none focus:border-[#C30B12]"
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
                      className="flex items-center justify-between rounded-2xl border border-[#F1D8D6] bg-white p-3.5 text-left shadow-xs transition hover:border-[#C30B12] hover:bg-[#FFF5F3]"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <DietaryDot dietary={item.dietary} />
                          <span className="truncate text-sm font-bold text-[#1B1112]">
                            {item.name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#916E71]">{item.section}</div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-bold text-[#C30B12]">
                        {formatINR(item.price)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-5 shadow-lg">
                  <h2 className="font-display text-xl font-bold text-[#1B1112]">
                    Walk-In Counter Bill
                  </h2>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={posCustomerName}
                      onChange={(e) => setPosCustomerName(e.target.value)}
                      placeholder="Guest Name (optional)"
                      className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-medium outline-none focus:border-[#C30B12]"
                    />
                    <select
                      value={posOrderType}
                      onChange={(e) => setPosOrderType(e.target.value as OrderType)}
                      className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-semibold outline-none"
                    >
                      <option value="dine-in">Dine-In</option>
                      <option value="takeaway">Parcel / Takeaway</option>
                    </select>
                  </div>

                  <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                    {posCart.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#ECCACA] p-6 text-center text-xs text-[#7D5B5E]">
                        Tap items on the left to add them to this counter bill.
                      </div>
                    ) : (
                      posCart.map((line, idx) => (
                        <div
                          key={`${line.menuItemId}-${idx}`}
                          className="rounded-2xl border border-[#FFF1EE] bg-[#FFF8F6] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1B1112]">{line.name}</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() =>
                                  setPosCart((prev) =>
                                    prev
                                      .map((l, i) => (i === idx ? { ...l, qty: l.qty - 1 } : l))
                                      .filter((l) => l.qty > 0)
                                  )
                                }
                                className="rounded-lg border border-[#ECCACA] bg-white p-1"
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
                                className="rounded-lg border border-[#ECCACA] bg-white p-1"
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
                                        ? 'bg-[#C30B12] text-white'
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
                      <label className="text-[10px] font-bold uppercase text-[#6B4C4E]">
                        Discount (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={posDiscount}
                        onChange={(e) => setPosDiscount(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-xs font-bold outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-[#6B4C4E]">
                        Payment
                      </label>
                      <select
                        value={posPayMethod}
                        onChange={(e) =>
                          setPosPayMethod(e.target.value as 'unpaid' | 'cash' | 'upi' | 'card')
                        }
                        className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-bold outline-none"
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
                    className="mt-2.5 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs outline-none"
                  />

                  <div className="mt-4 space-y-1 border-t border-[#FFF1EE] pt-3 text-xs">
                    <div className="flex justify-between text-[#6B4C4E]">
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
                      <div className="flex justify-between text-[#6B4C4E]">
                        <span>GST ({settings.gstRate}%)</span>
                        <span className="font-mono font-semibold">{formatINR(posTax)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-base font-bold text-[#1B1112]">
                      <span>Grand Total</span>
                      <span className="font-mono">{formatINR(posTotal)}</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => void submitPosBill(false)}
                      disabled={posCart.length === 0 || creatingBill}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#C30B12] bg-white py-3 text-xs font-bold text-[#C30B12] hover:bg-[#FFF1EE] disabled:opacity-40"
                    >
                      <Sparkles className="h-4 w-4" />
                      Send to Kitchen
                    </button>
                    <button
                      onClick={() => void submitPosBill(true)}
                      disabled={posCart.length === 0 || creatingBill}
                      className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#C30B12] py-3 text-xs font-bold text-white hover:bg-[#9B080E] disabled:opacity-40"
                    >
                      <Printer className="h-4 w-4 text-[#FAC50F]" />
                      Bill &amp; Print
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </PinGate>

      {/* Settlement Modal with Split Payment & Dynamic UPI QR */}
      {settlingOrder ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#1B1112]">
                  Collect Payment &bull; #{settlingOrder.tokenNumber}
                </h3>
                <p className="text-xs text-[#6B4C4E]">
                  {settlingOrder.id} &bull; {settlingOrder.customerName}
                </p>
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
                <label className="text-xs font-bold uppercase text-[#6B4C4E]">Payment Mode</label>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {(['upi', 'cash', 'card', 'split'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setSettleMethod(m)}
                      className={`rounded-xl py-2.5 text-xs font-bold uppercase transition ${
                        settleMethod === m
                          ? 'bg-[#C30B12] text-white'
                          : 'border border-[#ECCACA] bg-[#FFF8F6] text-[#5C3A3D]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {settleMethod === 'split' ? (
                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#F1D8D6] bg-[#FFF8F6] p-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#6B4C4E]">Cash ₹</label>
                    <input
                      type="number"
                      min={0}
                      value={splitCash}
                      onChange={(e) => setSplitCash(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#ECCACA] bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#6B4C4E]">UPI ₹</label>
                    <input
                      type="number"
                      min={0}
                      value={splitUpi}
                      onChange={(e) => setSplitUpi(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#ECCACA] bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#6B4C4E]">Card ₹</label>
                    <input
                      type="number"
                      min={0}
                      value={splitCard}
                      onChange={(e) => setSplitCard(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#ECCACA] bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                </div>
              ) : null}

              <div>
                <label className="text-xs font-bold uppercase text-[#6B4C4E]">
                  Discount Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={settlingOrder.subtotal}
                  value={settleDiscount}
                  onChange={(e) => setSettleDiscount(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 font-mono text-sm font-bold outline-none focus:border-[#C30B12]"
                />
              </div>

              <div className="rounded-2xl bg-[#FFF8F6] p-4 text-sm">
                <div className="flex justify-between text-[#6B4C4E]">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatINR(settlingOrder.subtotal)}</span>
                </div>
                <div className="mt-1 flex justify-between font-bold text-[#1B1112]">
                  <span>Final Payable</span>
                  <span className="font-mono text-lg text-[#C30B12]">
                    {formatINR(settlePayable)}
                  </span>
                </div>
              </div>

              {settleUpiUri ? (
                <div className="flex flex-col items-center rounded-2xl border border-[#F1D8D6] bg-white p-3">
                  <div className="mb-1 text-[11px] font-bold uppercase text-[#C30B12]">
                    UPI QR ({formatINR(settleUpiAmount)})
                  </div>
                  <QrCodeBox value={settleUpiUri} size={120} alt="UPI QR" />
                </div>
              ) : null}

              {settleError ? (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {settleError}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => void confirmSettlement(false)}
                  className="rounded-2xl border border-[#C30B12] bg-white py-3 text-xs font-bold text-[#C30B12] hover:bg-[#FFF1EE]"
                >
                  Mark Paid Only
                </button>
                <button
                  onClick={() => void confirmSettlement(true)}
                  className="rounded-2xl bg-[#C30B12] py-3 text-xs font-bold text-white hover:bg-[#9B080E]"
                >
                  Pay, Complete &amp; Print
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Edit Order Items Modal */}
      {editingOrder ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#1B1112]">
                  Edit Order #{editingOrder.tokenNumber}
                </h3>
                <p className="text-xs text-[#6B4C4E]">{editingOrder.customerName}</p>
              </div>
              <button
                onClick={() => setEditingOrder(null)}
                className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="space-y-2">
                {editItems.map((line, idx) => (
                  <div
                    key={`${line.menuItemId}-${idx}`}
                    className="flex items-center justify-between rounded-2xl border border-[#F1D8D6] bg-[#FFF8F6] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#1B1112]">{line.name}</div>
                      <div className="font-mono text-[#6B4C4E]">{formatINR(line.price)} each</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setEditItems((prev) =>
                            prev
                              .map((l, i) => (i === idx ? { ...l, qty: l.qty - 1 } : l))
                              .filter((l) => l.qty > 0)
                          )
                        }
                        className="rounded-lg border border-[#ECCACA] bg-white p-1"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center font-mono font-bold">{line.qty}</span>
                      <button
                        onClick={() =>
                          setEditItems((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l))
                          )
                        }
                        className="rounded-lg border border-[#ECCACA] bg-white p-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-stone-200 pt-3">
                <label className="text-xs font-bold uppercase text-[#6B4C4E]">
                  Add Item to Order
                </label>
                <input
                  type="text"
                  value={editItemSearch}
                  onChange={(e) => setEditItemSearch(e.target.value)}
                  placeholder="Search item to add..."
                  className="mt-1.5 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs outline-none focus:border-[#C30B12]"
                />
                <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                  {menu
                    .filter(
                      (m) =>
                        m.available &&
                        (!editItemSearch.trim() ||
                          m.name.toLowerCase().includes(editItemSearch.toLowerCase()))
                    )
                    .slice(0, 12)
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setEditItems((prev) => {
                            const idx = prev.findIndex((p) => p.menuItemId === item.id);
                            if (idx >= 0) {
                              return prev.map((p, i) =>
                                i === idx ? { ...p, qty: p.qty + 1 } : p
                              );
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
                          })
                        }
                        className="flex w-full items-center justify-between rounded-xl border border-[#F1D8D6] bg-white px-3 py-2 text-left text-xs hover:bg-[#FFF5F3]"
                      >
                        <span className="font-semibold text-[#1B1112]">{item.name}</span>
                        <span className="font-mono font-bold text-[#C30B12]">
                          +{formatINR(item.price)}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3.5">
              <button
                onClick={() => setEditingOrder(null)}
                className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-700"
              >
                Cancel
              </button>
              <button
                onClick={() => void saveEditedOrder()}
                disabled={editItems.length === 0}
                className="rounded-xl bg-[#C30B12] px-5 py-2 text-xs font-bold text-white hover:bg-[#9B080E] disabled:opacity-40"
              >
                Save Order Changes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Cancel Order Reason Modal */}
      {cancellingOrder ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#1B1112]">
              Cancel Order #{cancellingOrder.tokenNumber}?
            </h3>
            <p className="mt-1 text-xs text-[#6B4C4E]">
              Please enter a reason for cancelling this order (recorded in Z-Report).
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {['Guest cancelled', 'Item out of stock', 'Duplicate order'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setCancelReason(r)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    cancelReason === r
                      ? 'bg-[#C30B12] text-white'
                      : 'border border-[#ECCACA] bg-[#FFF8F6] text-[#5C3A3D]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="mt-3 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs outline-none focus:border-[#C30B12]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setCancellingOrder(null)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-700"
              >
                Keep Order
              </button>
              <button
                onClick={() => void confirmCancelOrder()}
                disabled={!cancelReason.trim()}
                className="rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-40"
              >
                Confirm Cancel
              </button>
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

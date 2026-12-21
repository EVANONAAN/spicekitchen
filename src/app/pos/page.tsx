'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BellRing,
  Check,
  ChefHat,
  Clock,
  CreditCard,
  Edit3,
  Gift,
  MessageCircle,
  Minus,
  Monitor,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { DietaryDot } from '@/components/DietaryDot';
import { PinGate } from '@/components/PinGate';
import { buildUpiUri, QrCodeBox } from '@/components/QrCodeBox';
import { SyncStatusPill } from '@/components/SyncStatusPill';
import { ThermalReceiptModal } from '@/components/ThermalReceipt';
import {
  broadcastSync,
  formatDateTime,
  formatINR,
  subscribeOrdersStream,
  subscribeSync,
  type PublicShopSettings,
} from '@/lib/client-api';
import {
  DEFAULT_SETTINGS,
  getQuickNoteChips,
  isBeverageSection,
  SECTION_ORDER,
} from '@/lib/menu-seed';
import { getMenuName, getSectionName, useAppLanguage } from '@/lib/i18n';
import {
  checkLoyaltyOfflineSafe,
  createOrderOfflineAware,
  loadMenuOfflineSafe,
  loadOrdersOfflineSafe,
  loadSettingsOfflineSafe,
  patchOrderOfflineAware,
  verifyPromoOfflineSafe,
} from '@/lib/offline-store';
import { buildWhatsappBillUrl } from '@/lib/translations';
import type {
  MenuItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentSplit,
  PosPreset,
} from '@/lib/types';
import { playAttentionChime, unlockAudio } from '@/lib/voice';

export default function PosPage() {
  const [lang] = useAppLanguage();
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
  const [settlePhone, setSettlePhone] = useState('');
  const [splitCash, setSplitCash] = useState('0');
  const [splitUpi, setSplitUpi] = useState('0');
  const [splitCard, setSplitCard] = useState('0');
  const [settleError, setSettleError] = useState('');
  const [receiptState, setReceiptState] = useState<{
    order: Order;
    mode: 'bill' | 'kot';
  } | null>(null);

  // Unpaid Picked-Up guard, Inline WhatsApp mobile prompt & SLA clock
  const [unpaidPickupOrder, setUnpaidPickupOrder] = useState<Order | null>(null);
  const [waPromptOrder, setWaPromptOrder] = useState<Order | null>(null);
  const [waPromptPhone, setWaPromptPhone] = useState('');
  const [nowMs, setNowMs] = useState(0);

  // Edit Order Items modal
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editItems, setEditItems] = useState<OrderItem[]>([]);
  const [editItemSearch, setEditItemSearch] = useState('');

  // Cancel Order modal
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('Guest cancelled');

  // Quick Walk-in Billing state (full parity with settlement)
  const [posSearch, setPosSearch] = useState('');
  const [posSection, setPosSection] = useState('All');
  const [posCart, setPosCart] = useState<OrderItem[]>([]);
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posLoyalty, setPosLoyalty] = useState<{
    found: boolean;
    visits: number;
    freeChaiAvailable: boolean;
    stamps: number;
  } | null>(null);
  const [posApplyLoyalty, setPosApplyLoyalty] = useState(false);
  const [posPromoInput, setPosPromoInput] = useState('');
  const [posPromo, setPosPromo] = useState<{ code: string; discount: number } | null>(null);
  const [posPromoMsg, setPosPromoMsg] = useState('');
  const [posOrderType, setPosOrderType] = useState<OrderType>('dine-in');
  const [posOrderSource, setPosOrderSource] = useState<OrderSource>('pos');
  const [posCashierName, setPosCashierName] = useState('');
  const [posDiscount, setPosDiscount] = useState('0');
  const [posPayMethod, setPosPayMethod] = useState<
    'unpaid' | 'cash' | 'upi' | 'card' | 'split' | 'khata'
  >('cash');
  const [posSplitCash, setPosSplitCash] = useState('0');
  const [posSplitUpi, setPosSplitUpi] = useState('0');
  const [posSplitCard, setPosSplitCard] = useState('0');
  const [posNote, setPosNote] = useState('');
  const [posError, setPosError] = useState('');
  const [creatingBill, setCreatingBill] = useState(false);

  const desiredScope =
    queueFilter === 'completed' || queueFilter === 'all' ? 'all' : 'active';

  const applyIncomingOrders = useCallback(
    (ordersRes: Order[]) => {
      setOrders(ordersRes);
      if (knownPendingIdsRef.current === null) {
        knownPendingIdsRef.current = new Set(ordersRes.map((o) => o.id));
      } else {
        let firstNewKiosk: Order | null = null;
        for (const o of ordersRes) {
          if (!knownPendingIdsRef.current.has(o.id)) {
            knownPendingIdsRef.current.add(o.id);
            if (o.source === 'kiosk' && o.status === 'pending' && !firstNewKiosk) {
              firstNewKiosk = o;
            }
          }
        }
        if (firstNewKiosk) {
          if (kitchenDingEnabled) playAttentionChime();
          if (settings.autoPrintKotOnKioskOrder) {
            setReceiptState({ order: firstNewKiosk, mode: 'kot' });
          }
        }
      }
    },
    [kitchenDingEnabled, settings.autoPrintKotOnKioskOrder]
  );

  const loadOrdersOnly = useCallback(
    async (scopeOverride?: 'all' | 'active') => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (inFlightOrdersRef.current) return;
      inFlightOrdersRef.current = true;
      const mySeq = ++pollSeqRef.current;
      try {
        const useScope = scopeOverride ?? desiredScope;
        const ordersRes = await loadOrdersOfflineSafe(250, useScope);
        if (mySeq !== pollSeqRef.current) return;
        applyIncomingOrders(ordersRes);
      } catch {
        // Retry on next cycle
      } finally {
        inFlightOrdersRef.current = false;
        setLoading(false);
      }
    },
    [applyIncomingOrders, desiredScope]
  );

  const loadAll = useCallback(async () => {
    try {
      const [menuRes, settingsRes] = await Promise.all([
        loadMenuOfflineSafe(),
        loadSettingsOfflineSafe(),
      ]);
      setMenu(menuRes);
      setSettings(settingsRes);
    } catch {
      // Keep existing state
    }
    await loadOrdersOnly();
  }, [loadOrdersOnly]);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      setNowMs(Date.now());
      void loadAll();
    }, 0);
    const slaTimer = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    const unsubStream = subscribeOrdersStream((streamed) => {
      if (desiredScope === 'active') {
        pollSeqRef.current += 1;
        applyIncomingOrders(streamed);
      } else {
        void loadOrdersOnly('all');
      }
    });

    const timer = setInterval(() => {
      void loadOrdersOnly();
    }, 8000);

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
      clearInterval(slaTimer);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubStream();
      unsub();
    };
  }, [applyIncomingOrders, desiredScope, loadAll, loadOrdersOnly]);

  // Refetch full today/history when switching to Completed or All tabs
  useEffect(() => {
    if (queueFilter === 'completed' || queueFilter === 'all') {
      const t = setTimeout(() => {
        void loadOrdersOnly('all');
      }, 0);
      return () => clearTimeout(t);
    }
  }, [queueFilter, loadOrdersOnly]);

  // Check loyalty when 10 digits entered in Walk-In Bill
  useEffect(() => {
    const digits = posCustomerPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      const t = setTimeout(() => {
        setPosLoyalty(null);
        setPosApplyLoyalty(false);
      }, 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    const t = setTimeout(() => {
      void checkLoyaltyOfflineSafe(digits).then((res) => {
        if (!cancelled) {
          setPosLoyalty(res);
          if (!res.freeChaiAvailable) setPosApplyLoyalty(false);
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [posCustomerPhone]);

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
      customerPhone?: string;
      items?: OrderItem[];
    }
  ): Promise<Order | null> {
    pollSeqRef.current += 1;
    const { order } = await patchOrderOfflineAware(id, payload);
    if (!order) return null;
    pollSeqRef.current += 1;
    setOrders((prev) => prev.map((o) => (o.id === id ? order : o)));
    broadcastSync('orders');
    return order;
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
  const posLoyaltyDisc = useMemo(() => {
    if (!posApplyLoyalty || !posLoyalty?.freeChaiAvailable || posCart.length === 0) return 0;
    const teas = posCart.filter((c) => c.section === 'Tea');
    if (teas.length > 0) return Math.min(...teas.map((t) => t.price));
    return Math.min(25, posSubtotal);
  }, [posApplyLoyalty, posLoyalty, posCart, posSubtotal]);

  const posManualDisc = Math.max(0, Math.min(posSubtotal, Number(posDiscount) || 0));
  const posPromoDisc = posPromo ? Math.min(posSubtotal, posPromo.discount) : 0;
  const posDiscNum = Math.min(posSubtotal, posManualDisc + posLoyaltyDisc + posPromoDisc);
  const posParcelCharge =
    settings.parcelChargeEnabled && posOrderType === 'takeaway'
      ? Math.max(0, Number(settings.parcelChargePerOrder ?? 0))
      : 0;
  const posTotal = Math.max(0, Math.round((posSubtotal - posDiscNum + posParcelCharge) * 100) / 100);

  function getPosStockCap(item: MenuItem): number | null {
    if (item.dailyStock && item.dailyStock > 0) {
      return Math.max(0, item.remainingStock ?? item.dailyStock);
    }
    return null;
  }

  function addPosItem(item: MenuItem) {
    const cap = getPosStockCap(item);
    setPosCart((prev) => {
      const currentTotal = prev
        .filter((l) => l.menuItemId === item.id)
        .reduce((s, l) => s + l.qty, 0);
      if (cap !== null && currentTotal >= cap) {
        setPosError(`Only ${cap} left in today's batch for ${item.name}.`);
        return prev;
      }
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

  function applyPosPreset(preset: PosPreset) {
    setPosCart((prev) => {
      const next = [...prev];
      for (const pItem of preset.items) {
        const matched = menu.find(
          (m) => m.available && m.name.toLowerCase() === pItem.name.toLowerCase()
        );
        if (!matched) continue;
        const idx = next.findIndex(
          (i) =>
            i.menuItemId === matched.id &&
            i.notes.join('|') === pItem.notes.join('|')
        );
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: next[idx].qty + pItem.qty };
        } else {
          next.push({
            menuItemId: matched.id,
            name: matched.name,
            section: matched.section,
            price: matched.price,
            qty: pItem.qty,
            notes: [...pItem.notes],
          });
        }
      }
      return next;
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

  // Dynamic Promo Min-Order Re-Validation on Walk-In Cart
  useEffect(() => {
    if (!posPromo) return;
    if (posSubtotal <= 0) {
      const t = setTimeout(() => {
        setPosPromo(null);
        setPosPromoMsg('');
      }, 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    const t = setTimeout(() => {
      void verifyPromoOfflineSafe(posPromo.code, posSubtotal).then((res) => {
        if (cancelled) return;
        if (!res.valid) {
          setPosPromo(null);
          setPosPromoMsg(res.reason || 'Promo removed: minimum order not met');
        } else if (res.discount !== posPromo.discount) {
          setPosPromo({ code: posPromo.code, discount: res.discount });
        }
      });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [posSubtotal, posPromo]);

  async function applyPosPromoCode() {
    setPosPromoMsg('');
    if (!posPromoInput.trim()) {
      setPosPromo(null);
      return;
    }
    const res = await verifyPromoOfflineSafe(posPromoInput, posSubtotal);
    if (res.valid) {
      setPosPromo({ code: posPromoInput.trim().toUpperCase(), discount: res.discount });
      setPosPromoMsg(`Applied! -${formatINR(res.discount)}`);
    } else {
      setPosPromo(null);
      setPosPromoMsg(res.reason || 'Invalid code');
    }
  }

  async function submitPosBill(markReadyImmediately: boolean) {
    if (posCart.length === 0) return;
    setPosError('');

    const phoneDigits = posCustomerPhone.replace(/\D/g, '');
    if (posPayMethod === 'khata' && phoneDigits.length < 10) {
      setPosError('10-digit customer mobile number is required for Monthly Khata Tab.');
      return;
    }

    let paymentSplit: PaymentSplit | undefined;
    if (posPayMethod === 'split') {
      const cash = Math.max(0, Number(posSplitCash) || 0);
      const upi = Math.max(0, Number(posSplitUpi) || 0);
      const card = Math.max(0, Number(posSplitCard) || 0);
      if (Math.abs(cash + upi + card - posTotal) > 0.5) {
        setPosError(`Split total must equal ${formatINR(posTotal)}`);
        return;
      }
      paymentSplit = { cash, upi, card };
    }

    setCreatingBill(true);
    try {
      const isPaid = posPayMethod !== 'unpaid' && posPayMethod !== 'khata';
      const data = await createOrderOfflineAware({
        customerName: posCustomerName.trim() || 'Walk-in Guest',
        customerPhone: phoneDigits.length >= 10 ? phoneDigits : undefined,
        orderType: posOrderType,
        source: posOrderSource,
        cashierName: posCashierName.trim() || undefined,
        items: posCart,
        orderNote: posNote.trim(),
        discount: posManualDisc,
        promoCode: posPromo?.code,
        applyLoyaltyReward: posApplyLoyalty,
        paymentStatus: isPaid ? 'paid' : 'unpaid',
        paymentMethod: posPayMethod === 'unpaid' ? null : posPayMethod,
        paymentSplit,
        status: markReadyImmediately ? 'completed' : 'pending',
      });
      setPosCart([]);
      setPosCustomerName('');
      setPosCustomerPhone('');
      setPosLoyalty(null);
      setPosApplyLoyalty(false);
      setPosPromoInput('');
      setPosPromo(null);
      setPosPromoMsg('');
      setPosDiscount('0');
      setPosNote('');
      setReceiptState({
        order: data.order,
        mode: markReadyImmediately ? 'bill' : 'kot',
      });
      broadcastSync('orders');
      if (!data.offline) void loadAll();
    } catch (err) {
      setPosError(err instanceof Error ? err.message : 'Could not create bill');
    } finally {
      setCreatingBill(false);
    }
  }

  const settlePayable = useMemo(() => {
    if (!settlingOrder) return 0;
    const disc = Math.max(0, Math.min(settlingOrder.subtotal, Number(settleDiscount) || 0));
    const net = Math.max(0, settlingOrder.subtotal - disc) + (settlingOrder.parcelCharge ?? 0);
    return Math.round(net * 100) / 100;
  }, [settlingOrder, settleDiscount]);

  async function confirmSettlement(completeOrder: boolean) {
    if (!settlingOrder) return;
    setSettleError('');

    const cleanPhone = settlePhone.replace(/\D/g, '');
    if (settleMethod === 'khata' && cleanPhone.length < 10) {
      setSettleError('10-digit customer mobile number is required for Monthly Khata Tab.');
      return;
    }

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
      paymentStatus: settleMethod === 'khata' ? 'unpaid' : 'paid',
      paymentMethod: settleMethod,
      paymentSplit,
      discount: Number(settleDiscount) || 0,
      customerPhone: cleanPhone.length >= 10 ? cleanPhone : undefined,
      status: completeOrder ? 'completed' : settlingOrder.status,
    });
    setSettlingOrder(null);
    if (updated) {
      setReceiptState({ order: updated, mode: 'bill' });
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

  const posUpiAmount =
    posPayMethod === 'upi'
      ? posTotal
      : posPayMethod === 'split'
      ? Math.max(0, Number(posSplitUpi) || 0)
      : 0;

  const posUpiUri =
    settings.upiId && posUpiAmount > 0
      ? buildUpiUri({
          upiId: settings.upiId,
          shopName: settings.shopName,
          amount: posUpiAmount,
          orderId: 'WALK-IN',
        })
      : '';

  return (
    <div
      className={`min-h-screen w-full overflow-x-hidden bg-[#FFF8F6] ${
        activeTab === 'billing' && posCart.length > 0 ? 'pb-24 lg:pb-6' : 'pb-6'
      }`}
    >
      <AppNav shopName={settings.shopName} />

      <PinGate title="Billing & Kitchen POS" requirePin={settings.requirePin}>
        <div className="no-print mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
          {/* POS Header Bar */}
          <div className="flex flex-col gap-3 rounded-3xl border border-[#F1D8D6] bg-white p-4 shadow-xs sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ChefHat className="h-5 w-5 shrink-0 text-[#C30B12]" />
                <h1 className="font-display text-lg font-bold text-[#1B1112] sm:text-2xl">
                  {lang === 'ta' ? 'சமையலறை & பில்லிங் POS' : 'Team Kitchen & Billing POS'}
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-[#6B4C4E]">
                {lang === 'ta'
                  ? 'நேரடி ஒத்திசைவு • ஆர்டர் ரெடியானதும் குரல் அழைப்பைத் தட்டவும் அல்லது KOT அச்சிடவும்.'
                  : 'Real-time SSE + sync • Click Notify Ready to trigger counter voice call or print KOT slips.'}
              </p>
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SyncStatusPill compact />
              <Link
                href="/display"
                target="_blank"
                className="inline-flex items-center gap-1 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-bold text-[#9B080E] hover:bg-[#FFF1EE]"
              >
                <Monitor className="h-3.5 w-3.5" />
                {lang === 'ta' ? 'டோக்கன் திரை' : 'Token TV'}
              </Link>
              <button
                onClick={() => {
                  unlockAudio();
                  setKitchenDingEnabled((v) => !v);
                }}
                className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                  kitchenDingEnabled
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-stone-100 text-stone-600'
                }`}
              >
                {kitchenDingEnabled
                  ? lang === 'ta'
                    ? 'மணி: ஆன்'
                    : 'Ding: ON'
                  : lang === 'ta'
                  ? 'மணி: ஆஃப்'
                  : 'Ding: OFF'}
              </button>

              <button
                onClick={() => void loadAll()}
                className="flex items-center gap-1.5 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF1EE]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {lang === 'ta' ? 'ஒத்திசை' : 'Sync'}
              </button>

              <div className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-[#FFF1EE] p-1 sm:flex sm:w-auto">
                <button
                  onClick={() => setActiveTab('queue')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition sm:px-4 ${
                    activeTab === 'queue'
                      ? 'bg-[#C30B12] text-white'
                      : 'text-[#5C3A3D] hover:text-[#1B1112]'
                  }`}
                >
                  <BellRing className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {lang === 'ta'
                      ? `வரிசை (${counts.active + counts.ready})`
                      : `Order Queue (${counts.active + counts.ready})`}
                  </span>
                </button>
                <button
                  onClick={() => setActiveTab('billing')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition sm:px-4 ${
                    activeTab === 'billing'
                      ? 'bg-[#C30B12] text-white'
                      : 'text-[#5C3A3D] hover:text-[#1B1112]'
                  }`}
                >
                  <ReceiptText className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {lang === 'ta' ? 'விரைவு பில்' : 'Quick Walk-In Bill'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {activeTab === 'queue' ? (
            <div className="mt-5 min-w-0">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['active', lang === 'ta' ? `செயலில் (${counts.active})` : `Kitchen Active (${counts.active})`],
                      ['ready', lang === 'ta' ? `ரெடி (${counts.ready})` : `Ready / Called (${counts.ready})`],
                      ['completed', lang === 'ta' ? `முடிந்தது (${counts.completed})` : `Completed (${counts.completed})`],
                      ['all', lang === 'ta' ? `அனைத்தும் (${orders.length})` : `All (${orders.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setQueueFilter(key)}
                      className={`rounded-2xl px-3 py-1.5 text-xs font-bold transition sm:px-4 sm:py-2 ${
                        queueFilter === key
                          ? 'bg-[#C30B12] text-white shadow-xs'
                          : 'border border-[#ECCACA] bg-white text-[#5C3A3D] hover:bg-[#FFF1EE]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#F1D8D6] bg-white p-1">
                  {(
                    [
                      ['all', lang === 'ta' ? 'அனைத்து பிரிவு' : 'All Stations'],
                      ['beverages', lang === 'ta' ? 'பானங்கள் கவுண்டர்' : 'Beverage Counter'],
                      ['kitchen', lang === 'ta' ? 'சமையலறை & சாட்' : 'Kitchen & Chaat'],
                    ] as const
                  ).map(([st, label]) => (
                    <button
                      key={st}
                      onClick={() => setStationFilter(st)}
                      className={`flex-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition sm:flex-initial sm:px-3 ${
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
                <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-64 animate-pulse rounded-3xl border border-[#F1D8D6] bg-white"
                    />
                  ))}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="mt-6 rounded-3xl border border-dashed border-[#E6C2BF] bg-white p-10 text-center">
                  <p className="text-sm font-semibold text-[#6B4C4E]">
                    No orders in this queue right now. Orders placed on the Counter Tablet will pop
                    in here automatically.
                  </p>
                </div>
              ) : (
                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredOrders.map((order) => {
                    const elapsedMins =
                      nowMs > 0
                        ? Math.max(0, Math.floor((nowMs - new Date(order.createdAt).getTime()) / 60000))
                        : 0;
                    const isOverdue =
                      (order.status === 'pending' || order.status === 'preparing') && elapsedMins > 7;
                    return (
                    <div
                      key={order.id}
                      className={`flex flex-col justify-between rounded-3xl border bg-white p-5 shadow-xs transition ${
                        isOverdue
                          ? 'border-rose-500 ring-2 ring-rose-300/75'
                          : order.status === 'ready'
                          ? 'border-emerald-400 ring-2 ring-emerald-200/70'
                          : order.status === 'pending'
                          ? 'border-[#F7941D] ring-2 ring-[#F7941D]/45'
                          : 'border-[#F1D8D6]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 border-b border-[#F9E4E2] pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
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
                              {isOverdue ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                  <Clock className="h-2.5 w-2.5" />
                                  {elapsedMins}m SLA
                                </span>
                              ) : null}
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
                            {order.paymentStatus === 'paid' ? (
                              <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                                Paid ({order.paymentMethod || 'cash'})
                              </span>
                            ) : order.upiClaimed ? (
                              <span className="inline-block rounded-md bg-[#FFEBD2] px-2 py-0.5 text-[10px] font-bold uppercase text-[#8F2800]">
                                UPI Claimed — Verify
                              </span>
                            ) : (
                              <span className="inline-block rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                                Unpaid
                              </span>
                            )}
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

                        <div className="flex flex-wrap gap-1.5">
                          {order.paymentStatus !== 'paid' && order.status !== 'cancelled' ? (
                            <button
                              onClick={() => {
                                setSettlingOrder(order);
                                setSettleDiscount(String(order.discount || 0));
                                setSettleMethod('upi');
                                setSettlePhone(order.customerPhone ?? '');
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
                              onClick={() => setReceiptState({ order, mode: 'bill' })}
                              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#ECCACA] bg-white px-3 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF8F6]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Bill
                            </button>
                          )}

                          <button
                            onClick={() => setReceiptState({ order, mode: 'kot' })}
                            className="flex items-center justify-center gap-1 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF1EE]"
                            title="Print Kitchen KOT Slip"
                          >
                            KOT
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (order.customerPhone) {
                                window.open(
                                  buildWhatsappBillUrl(
                                    order,
                                    settings,
                                    typeof window !== 'undefined' ? window.location.origin : ''
                                  ),
                                  '_blank',
                                  'noopener,noreferrer'
                                );
                              } else {
                                setWaPromptOrder(order);
                                setWaPromptPhone('');
                              }
                            }}
                            className="flex items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                            title="Send Bill & Live Tracker on WhatsApp"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>

                          {(order.status === 'pending' || order.status === 'preparing') &&
                          order.paymentStatus !== 'paid' ? (
                            <button
                              onClick={() => {
                                setEditingOrder(order);
                                setEditItems(order.items.map((i) => ({ ...i })));
                                setEditItemSearch('');
                              }}
                              className="flex items-center justify-center rounded-xl border border-[#ECCACA] bg-white px-2.5 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF8F6]"
                              title="Edit Items / Qty"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}

                          {order.status === 'ready' ? (
                            <button
                              onClick={() => {
                                if (order.paymentStatus !== 'paid' && order.paymentMethod !== 'khata') {
                                  setUnpaidPickupOrder(order);
                                } else {
                                  void patchOrder(order.id, { status: 'completed' });
                                }
                              }}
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
                              className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Cancel
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* QUICK WALK-IN BILLING TAB (Full Parity with Settlement + Presets) */
            <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-7">
                {/* 1-Tap Regular Combo Presets */}
                {settings.posPresets && settings.posPresets.length > 0 ? (
                  <div className="mb-3 rounded-2xl border border-[#F7941D]/45 bg-[#FFF7E8] p-3">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8F2800]">
                      {lang === 'ta' ? '1-தட்டு வழக்கமான காம்போ' : '1-Tap Regulars & Combos'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {settings.posPresets.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyPosPreset(p)}
                          className="rounded-xl border border-[#F7941D]/50 bg-white px-3 py-1.5 text-xs font-bold text-[#1B1112] hover:bg-[#FFEBD2]"
                        >
                          + {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
                  <div className="relative min-w-0 flex-1">
                    <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#916E71]" />
                    <input
                      type="text"
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      placeholder={lang === 'ta' ? 'உணவு தேடுக...' : 'Quick search menu item...'}
                      className="w-full rounded-2xl border border-[#ECCACA] bg-white py-3 pr-4 pl-10 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <select
                    value={posSection}
                    onChange={(e) => setPosSection(e.target.value)}
                    className="w-full rounded-2xl border border-[#ECCACA] bg-white px-4 py-3 text-sm font-semibold text-[#1B1112] outline-none focus:border-[#C30B12] sm:w-56"
                  >
                    <option value="All">{lang === 'ta' ? 'அனைத்து பிரிவுகள்' : 'All Sections'}</option>
                    {sections.map((s) => (
                      <option key={s} value={s}>
                        {getSectionName(s, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-4 grid max-h-[60vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredPosMenu.map((item) => {
                    const cap = getPosStockCap(item);
                    const soldOut = cap !== null && cap <= 0;
                    return (
                    <button
                      key={item.id}
                      onClick={() => addPosItem(item)}
                      disabled={soldOut}
                      className="flex min-w-0 items-center justify-between rounded-2xl border border-[#F1D8D6] bg-white p-3.5 text-left shadow-xs transition hover:border-[#C30B12] hover:bg-[#FFF5F3] disabled:opacity-45"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <DietaryDot dietary={item.dietary} />
                          <span className="truncate text-sm font-bold text-[#1B1112]">
                            {getMenuName(item, lang)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#916E71]">
                          <span className="truncate">{getSectionName(item.section, lang, item.sectionTa)}</span>
                          {cap !== null ? (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                cap <= 5
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {cap} left
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-bold text-[#C30B12]">
                        {formatINR(item.price)}
                      </span>
                    </button>
                    );
                  })}
                </div>
              </div>

              <div id="pos-walkin-panel" className="min-w-0 lg:col-span-5">
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-4 shadow-lg sm:p-5">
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
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={posCustomerPhone}
                      onChange={(e) => setPosCustomerPhone(e.target.value)}
                      placeholder="Mobile (Loyalty)"
                      className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-medium outline-none focus:border-[#C30B12]"
                    />
                  </div>

                  {posLoyalty?.found ? (
                    <div className="mt-2 rounded-xl border border-[#F7941D]/50 bg-[#FFF7E8] px-3 py-1.5 text-[11px]">
                      {posLoyalty.freeChaiAvailable ? (
                        <label className="flex cursor-pointer items-center justify-between font-bold text-[#8F2800]">
                          <span className="flex items-center gap-1">
                            <Gift className="h-3.5 w-3.5 text-[#C30B12]" />
                            Free Chai Reward Available!
                          </span>
                          <input
                            type="checkbox"
                            checked={posApplyLoyalty}
                            onChange={(e) => setPosApplyLoyalty(e.target.checked)}
                            className="h-4 w-4 accent-[#C30B12]"
                          />
                        </label>
                      ) : (
                        <span className="font-semibold text-[#6B2D00]">
                          Loyalty: {posLoyalty.stamps}/10 stamps
                        </span>
                      )}
                    </div>
                  ) : null}

                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={posOrderType}
                      onChange={(e) => setPosOrderType(e.target.value as OrderType)}
                      className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-semibold outline-none"
                    >
                      <option value="dine-in">Dine-In</option>
                      <option value="takeaway">Parcel</option>
                    </select>
                    <select
                      value={posOrderSource}
                      onChange={(e) => setPosOrderSource(e.target.value as OrderSource)}
                      className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-semibold outline-none"
                    >
                      <option value="pos">Counter POS</option>
                      <option value="swiggy">Swiggy</option>
                      <option value="zomato">Zomato</option>
                    </select>
                    <input
                      type="text"
                      value={posCashierName}
                      onChange={(e) => setPosCashierName(e.target.value)}
                      placeholder="Cashier"
                      className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-medium outline-none"
                    />
                  </div>

                  <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
                    {posCart.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#ECCACA] p-5 text-center text-xs text-[#7D5B5E]">
                        Tap items or a 1-tap combo to start this walk-in bill.
                      </div>
                    ) : (
                      posCart.map((line, idx) => (
                        <div
                          key={`${line.menuItemId}-${idx}`}
                          className="rounded-2xl border border-[#FFF1EE] bg-[#FFF8F6] p-2.5"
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
                                aria-label="Decrease quantity"
                                className="rounded-lg border border-[#ECCACA] bg-white p-1"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={line.qty}
                                aria-label={`Quantity for ${line.name}`}
                                onFocus={(e) => e.currentTarget.select()}
                                onChange={(e) => {
                                  const next = Math.min(
                                    100,
                                    Math.max(1, Math.round(Number(e.target.value) || 1))
                                  );
                                  setPosCart((prev) =>
                                    prev.map((l, i) => (i === idx ? { ...l, qty: next } : l))
                                  );
                                }}
                                className="w-12 rounded-lg border border-[#ECCACA] bg-white py-0.5 text-center font-mono text-xs font-bold text-[#1B1112] outline-none focus:border-[#C30B12]"
                              />
                              <button
                                onClick={() =>
                                  setPosCart((prev) =>
                                    prev.map((l, i) =>
                                      i === idx ? { ...l, qty: Math.min(100, l.qty + 1) } : l
                                    )
                                  )
                                }
                                aria-label="Increase quantity"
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

                          <div className="mt-1.5 flex flex-wrap gap-1">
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

                  {/* Promo + Discount + Payment */}
                  <div className="mt-3 flex gap-1.5">
                    <div className="relative flex-1">
                      <Tag className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#916E71]" />
                      <input
                        type="text"
                        value={posPromoInput}
                        onChange={(e) => setPosPromoInput(e.target.value)}
                        placeholder="Promo code"
                        className="w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] py-1.5 pr-2 pl-8 text-xs font-semibold uppercase outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void applyPosPromoCode()}
                      className="rounded-xl border border-[#C30B12] px-3 py-1.5 text-xs font-bold text-[#C30B12]"
                    >
                      Apply
                    </button>
                  </div>
                  {posPromoMsg ? (
                    <div className="mt-1 text-[11px] font-semibold text-[#8F2800]">
                      {posPromoMsg}
                    </div>
                  ) : null}

                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-[#6B4C4E]">
                        Manual Discount (₹)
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
                        onChange={(e) => {
                          const next = e.target.value as
                            | 'unpaid'
                            | 'cash'
                            | 'upi'
                            | 'card'
                            | 'split'
                            | 'khata';
                          setPosPayMethod(next);
                          if (next === 'split') {
                            setPosSplitCash(String(posTotal));
                            setPosSplitUpi('0');
                            setPosSplitCard('0');
                          }
                        }}
                        className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-bold outline-none"
                      >
                        <option value="cash">Paid • Cash</option>
                        <option value="upi">Paid • UPI</option>
                        <option value="card">Paid • Card</option>
                        <option value="split">Paid • Split</option>
                        <option value="khata">Monthly Khata Tab</option>
                        <option value="unpaid">Unpaid (Pay Later)</option>
                      </select>
                    </div>
                  </div>

                  {posPayMethod === 'split' ? (
                    <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl border border-[#F1D8D6] bg-[#FFF8F6] p-2">
                      <input
                        type="number"
                        min={0}
                        value={posSplitCash}
                        onChange={(e) => setPosSplitCash(e.target.value)}
                        placeholder="Cash"
                        className="rounded-lg border border-[#ECCACA] bg-white px-2 py-1 font-mono text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={posSplitUpi}
                        onChange={(e) => setPosSplitUpi(e.target.value)}
                        placeholder="UPI"
                        className="rounded-lg border border-[#ECCACA] bg-white px-2 py-1 font-mono text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={posSplitCard}
                        onChange={(e) => setPosSplitCard(e.target.value)}
                        placeholder="Card"
                        className="rounded-lg border border-[#ECCACA] bg-white px-2 py-1 font-mono text-xs"
                      />
                    </div>
                  ) : null}

                  <input
                    type="text"
                    value={posNote}
                    onChange={(e) => setPosNote(e.target.value)}
                    placeholder="Order note (optional)"
                    className="mt-2.5 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs outline-none"
                  />

                  <div className="mt-3 space-y-1 border-t border-[#FFF1EE] pt-3 text-xs">
                    <div className="flex justify-between text-[#6B4C4E]">
                      <span>Subtotal</span>
                      <span className="font-mono font-semibold">{formatINR(posSubtotal)}</span>
                    </div>
                    {posParcelCharge > 0 ? (
                      <div className="flex justify-between text-[#6B4C4E]">
                        <span>Parcel Packing</span>
                        <span className="font-mono font-semibold">{formatINR(posParcelCharge)}</span>
                      </div>
                    ) : null}
                    {posDiscNum > 0 ? (
                      <div className="flex justify-between text-emerald-700">
                        <span>Total Discount</span>
                        <span className="font-mono font-semibold">-{formatINR(posDiscNum)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-base font-bold text-[#1B1112]">
                      <span>Grand Total</span>
                      <span className="font-mono text-[#C30B12]">{formatINR(posTotal)}</span>
                    </div>
                  </div>

                  {posUpiUri && posCart.length > 0 ? (
                    <div className="mt-3 flex items-center justify-between rounded-2xl border border-[#F1D8D6] bg-[#FFF8F6] p-2.5">
                      <div className="text-[11px] font-bold text-[#C30B12]">
                        Live UPI QR ({formatINR(posUpiAmount)})
                      </div>
                      <QrCodeBox value={posUpiUri} size={74} alt="Walk-in UPI QR" />
                    </div>
                  ) : null}

                  {posError ? (
                    <div className="mt-2 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">
                      {posError}
                    </div>
                  ) : null}

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => void submitPosBill(false)}
                      disabled={posCart.length === 0 || creatingBill}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#C30B12] bg-white py-3 text-xs font-bold text-[#C30B12] hover:bg-[#FFF1EE] disabled:opacity-40"
                    >
                      <Sparkles className="h-4 w-4" />
                      Send &amp; Print KOT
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

      {/* Mobile Jump Bar for Walk-In Bill */}
      {activeTab === 'billing' && posCart.length > 0 && !receiptState ? (
        <div className="no-print fixed inset-x-3 bottom-3 z-40 lg:hidden">
          <button
            type="button"
            onClick={() =>
              document.getElementById('pos-walkin-panel')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="flex w-full items-center justify-between rounded-2xl bg-[#C30B12] px-4 py-3 text-white shadow-2xl ring-2 ring-[#FAC50F]/70"
          >
            <span className="text-xs font-bold">
              {posCart.reduce((s, l) => s + l.qty, 0)} items &bull;{' '}
              <span className="font-mono text-[#FAC50F]">{formatINR(posTotal)}</span>
            </span>
            <span className="rounded-xl bg-white px-3 py-1 text-xs font-bold text-[#C30B12]">
              Go to Walk-In Bill ↑
            </span>
          </button>
        </div>
      ) : null}

      {/* Settlement Modal with Split Payment & Dynamic UPI QR */}
      {settlingOrder ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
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
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {(['upi', 'cash', 'card', 'split', 'khata'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setSettleMethod(m)}
                      className={`rounded-xl py-2.5 text-[11px] font-bold uppercase transition ${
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

              {settleMethod === 'khata' ? (
                <div className="rounded-2xl border border-[#F7941D]/50 bg-[#FFF7E8] p-3">
                  <label className="text-[10px] font-bold uppercase text-[#8F2800]">
                    Customer 10-Digit Mobile (Required for Monthly Khata Tab)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={settlePhone}
                    onChange={(e) => setSettlePhone(e.target.value)}
                    placeholder="e.g. 9840012345"
                    className="mt-1 w-full rounded-lg border border-[#ECCACA] bg-white px-3 py-2 font-mono text-xs font-bold"
                  />
                </div>
              ) : null}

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
                        aria-label="Decrease quantity"
                        className="rounded-lg border border-[#ECCACA] bg-white p-1"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={line.qty}
                        aria-label={`Quantity for ${line.name}`}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const next = Math.min(
                            100,
                            Math.max(1, Math.round(Number(e.target.value) || 1))
                          );
                          setEditItems((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, qty: next } : l))
                          );
                        }}
                        className="w-14 rounded-lg border border-[#ECCACA] bg-white py-0.5 text-center font-mono text-xs font-bold text-[#1B1112] outline-none focus:border-[#C30B12]"
                      />
                      <button
                        onClick={() =>
                          setEditItems((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, qty: Math.min(100, l.qty + 1) } : l
                            )
                          )
                        }
                        aria-label="Increase quantity"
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

      {receiptState ? (
        <ThermalReceiptModal
          order={receiptState.order}
          settings={settings}
          initialMode={receiptState.mode}
          onClose={() => setReceiptState(null)}
        />
      ) : null}

      {/* Unpaid Picked Up Guard Modal */}
      {unpaidPickupOrder ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#1B1112]">
              Order #{unpaidPickupOrder.tokenNumber} is Unpaid!
            </h3>
            <p className="mt-1 text-xs text-[#6B4C4E]">
              Amount due: <strong className="font-mono">{formatINR(unpaidPickupOrder.total)}</strong>.
              Collect payment before marking Picked Up?
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = unpaidPickupOrder;
                  setUnpaidPickupOrder(null);
                  setSettlingOrder(target);
                  setSettleDiscount(String(target.discount || 0));
                  setSettleMethod('upi');
                  setSettlePhone(target.customerPhone ?? '');
                  setSplitCash('0');
                  setSplitUpi(String(target.total));
                  setSplitCard('0');
                  setSettleError('');
                }}
                className="w-full rounded-xl bg-[#C30B12] py-2.5 text-xs font-bold text-white hover:bg-[#9B080E]"
              >
                Collect Payment Now
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = unpaidPickupOrder;
                  setUnpaidPickupOrder(null);
                  void patchOrder(target.id, { status: 'completed' });
                }}
                className="w-full rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                Mark Picked Up Anyway (Unpaid)
              </button>
              <button
                type="button"
                onClick={() => setUnpaidPickupOrder(null)}
                className="w-full rounded-xl border border-stone-200 py-2 text-xs font-semibold text-stone-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Inline WhatsApp Mobile Prompt Modal */}
      {waPromptOrder ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#1B1112]">
              Send WhatsApp Bill &bull; #{waPromptOrder.tokenNumber}
            </h3>
            <p className="mt-1 text-xs text-[#6B4C4E]">
              Enter the customer&apos;s 10-digit WhatsApp mobile to save to Loyalty &amp; send bill directly.
            </p>
            <input
              type="tel"
              inputMode="numeric"
              value={waPromptPhone}
              onChange={(e) => setWaPromptPhone(e.target.value)}
              placeholder="10-digit mobile (e.g. 9840012345)"
              className="mt-3 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#C30B12]"
            />
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={async () => {
                  const digits = waPromptPhone.replace(/\D/g, '');
                  const target = waPromptOrder;
                  setWaPromptOrder(null);
                  let updated = target;
                  if (digits.length >= 10) {
                    const patched = await patchOrder(target.id, { customerPhone: digits });
                    if (patched) updated = patched;
                    else updated = { ...target, customerPhone: digits };
                  }
                  window.open(
                    buildWhatsappBillUrl(
                      updated,
                      settings,
                      typeof window !== 'undefined' ? window.location.origin : ''
                    ),
                    '_blank',
                    'noopener,noreferrer'
                  );
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                Save Mobile &amp; Open WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setWaPromptOrder(null)}
                className="w-full rounded-xl border border-stone-200 py-2 text-xs font-semibold text-stone-600"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

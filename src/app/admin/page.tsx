'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  LayoutDashboard,
  LogOut,
  Plus,
  Printer,
  QrCode,
  ReceiptText,
  Save,
  Search,
  Settings,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Users,
  UtensilsCrossed,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { DietaryDot } from '@/components/DietaryDot';
import { logoutStaffSession, PinGate } from '@/components/PinGate';
import { QrCodeBox } from '@/components/QrCodeBox';
import { ThermalReceiptModal } from '@/components/ThermalReceipt';
import {
  broadcastSync,
  fetchCustomers,
  fetchExpenses,
  fetchHealth,
  fetchMenu,
  fetchOrders,
  fetchPromos,
  fetchSettings,
  formatDateTime,
  formatINR,
  type PublicShopSettings,
} from '@/lib/client-api';
import { DEFAULT_SETTINGS, SECTION_ORDER } from '@/lib/menu-seed';
import type {
  CustomerLoyalty,
  DietaryType,
  MenuItem,
  Order,
  PettyExpense,
  PromoCode,
  StoreHealth,
  VoiceLocale,
} from '@/lib/types';
import { announceOrderReady, unlockAudio } from '@/lib/voice';

type AdminTab = 'overview' | 'menu' | 'orders' | 'marketing' | 'settings';
type DateRangePreset = 'today' | 'yesterday' | '7d' | 'all' | 'custom';

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<CustomerLoyalty[]>([]);
  const [expenses, setExpenses] = useState<PettyExpense[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<StoreHealth | null>(null);
  const [todayYmd, setTodayYmd] = useState('');
  const [yesterdayYmd, setYesterdayYmd] = useState('');
  const [sevenDaysAgoMs, setSevenDaysAgoMs] = useState(0);
  const [originUrl, setOriginUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Date filter
  const [datePreset, setDatePreset] = useState<DateRangePreset>('today');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Z-Report & Petty Cash inputs
  const [openingFloat, setOpeningFloat] = useState('500');
  const [actualDrawerCash, setActualDrawerCash] = useState('');
  const [expCategory, setExpCategory] = useState('Milk & Dairy');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCash, setExpCash] = useState(true);
  const [printArtifact, setPrintArtifact] = useState<'zreport' | 'qrposter'>('zreport');

  // Menu manager state
  const [menuSearch, setMenuSearch] = useState('');
  const [menuSection, setMenuSection] = useState('All');
  const [menuFlagFilter, setMenuFlagFilter] = useState<'all' | 'unverified' | 'soldout'>('all');
  const [editingItem, setEditingItem] = useState<Partial<MenuItem> | null>(null);
  const [bulkMode, setBulkMode] = useState<'flat' | 'percent'>('flat');
  const [bulkValue, setBulkValue] = useState('5');

  // Promo builder state
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoType, setPromoType] = useState<'flat' | 'percent'>('flat');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinOrder, setPromoMinOrder] = useState('50');

  // Orders ledger state
  const [orderSearch, setOrderSearch] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  // Settings & QR Poster state
  const [settingsForm, setSettingsForm] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [newPin, setNewPin] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [qrPosterLabel, setQrPosterLabel] = useState('Table 1');

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }

  const loadAll = useCallback(async () => {
    try {
      const [m, o, s, h] = await Promise.all([
        fetchMenu(),
        fetchOrders(500, 'all'),
        fetchSettings(),
        fetchHealth(),
      ]);
      const [c, ex, pr] = await Promise.all([
        fetchCustomers().catch(() => []),
        fetchExpenses().catch(() => []),
        fetchPromos().catch(() => []),
      ]);
      setMenu(m);
      setOrders(o);
      setCustomers(c);
      setExpenses(ex);
      setPromos(pr);
      setSettings(s);
      setSettingsForm(s);
      setHealth(h);

      const now = new Date();
      const yest = new Date(now.getTime() - 86400000);
      setTodayYmd(toLocalYmd(now));
      setYesterdayYmd(toLocalYmd(yest));
      setSevenDaysAgoMs(now.getTime() - 7 * 86400000);
      if (typeof window !== 'undefined') {
        setOriginUrl(window.location.origin);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAll]);

  function matchesDateFilter(iso: string): boolean {
    if (datePreset === 'all') return true;
    const d = new Date(iso);
    const ymd = toLocalYmd(d);
    if (datePreset === 'today') return todayYmd ? ymd === todayYmd : true;
    if (datePreset === 'yesterday') return yesterdayYmd ? ymd === yesterdayYmd : false;
    if (datePreset === '7d') return sevenDaysAgoMs ? d.getTime() >= sevenDaysAgoMs : true;
    if (datePreset === 'custom') {
      if (customStart && ymd < customStart) return false;
      if (customEnd && ymd > customEnd) return false;
      return true;
    }
    return true;
  }

  const dateFilteredOrders = useMemo(
    () => orders.filter((o) => matchesDateFilter(o.createdAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orders, datePreset, todayYmd, yesterdayYmd, sevenDaysAgoMs, customStart, customEnd]
  );

  const dateFilteredExpenses = useMemo(
    () => expenses.filter((e) => matchesDateFilter(e.createdAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expenses, datePreset, todayYmd, yesterdayYmd, sevenDaysAgoMs, customStart, customEnd]
  );

  // Analytics & Z-Report
  const analytics = useMemo(() => {
    const validOrders = dateFilteredOrders.filter((o) => o.status !== 'cancelled');
    const cancelledOrders = dateFilteredOrders.filter((o) => o.status === 'cancelled');

    const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
    const totalDiscounts = validOrders.reduce((s, o) => s + o.discount, 0);
    const paidOrders = validOrders.filter((o) => o.paymentStatus === 'paid');

    let cashTotal = 0;
    let upiTotal = 0;
    let cardTotal = 0;
    for (const o of paidOrders) {
      if (o.paymentMethod === 'split' && o.paymentSplit) {
        cashTotal += o.paymentSplit.cash;
        upiTotal += o.paymentSplit.upi;
        cardTotal += o.paymentSplit.card;
      } else if (o.paymentMethod === 'cash') {
        cashTotal += o.total;
      } else if (o.paymentMethod === 'upi') {
        upiTotal += o.total;
      } else if (o.paymentMethod === 'card') {
        cardTotal += o.total;
      }
    }

    const totalExpenses = dateFilteredExpenses.reduce((s, e) => s + e.amount, 0);
    const cashExpenses = dateFilteredExpenses
      .filter((e) => e.paidFromCash)
      .reduce((s, e) => s + e.amount, 0);

    const itemCounts = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of validOrders) {
      for (const item of o.items) {
        const cur = itemCounts.get(item.name) ?? { name: item.name, qty: 0, revenue: 0 };
        cur.qty += item.qty;
        cur.revenue += item.price * item.qty;
        itemCounts.set(item.name, cur);
      }
    }
    const topItems = [...itemCounts.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);

    const floatNum = Number(openingFloat) || 0;
    const expectedCash = Math.round((floatNum + cashTotal - cashExpenses) * 100) / 100;
    const actualNum = actualDrawerCash.trim() !== '' ? Number(actualDrawerCash) : null;
    const cashVariance = actualNum !== null ? actualNum - expectedCash : null;

    return {
      totalOrders: validOrders.length,
      cancelledCount: cancelledOrders.length,
      cancelledValue: cancelledOrders.reduce((s, o) => s + o.total, 0),
      totalRevenue,
      totalDiscounts,
      avgOrderValue: validOrders.length > 0 ? totalRevenue / validOrders.length : 0,
      upiTotal,
      cashTotal,
      cardTotal,
      totalExpenses,
      cashExpenses,
      unpaidTotal: validOrders
        .filter((o) => o.paymentStatus !== 'paid')
        .reduce((s, o) => s + o.total, 0),
      expectedCash,
      cashVariance,
      topItems,
    };
  }, [dateFilteredOrders, dateFilteredExpenses, openingFloat, actualDrawerCash]);

  const unverifiedCount = useMemo(() => menu.filter((m) => !m.verified).length, [menu]);

  const sections = useMemo(() => {
    const present = new Set(menu.map((m) => m.section));
    const ordered = SECTION_ORDER.filter((s) => present.has(s));
    for (const s of present) {
      if (!ordered.includes(s)) ordered.push(s);
    }
    return ordered;
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menu.filter((item) => {
      if (menuSection !== 'All' && item.section !== menuSection) return false;
      if (menuFlagFilter === 'unverified' && item.verified) return false;
      if (menuFlagFilter === 'soldout' && item.available) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.section.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [menu, menuSection, menuFlagFilter, menuSearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return dateFilteredOrders;
    return dateFilteredOrders.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        String(o.tokenNumber).includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [dateFilteredOrders, orderSearch]);

  async function quickPatchMenuItem(id: string, patch: Partial<MenuItem>) {
    const res = await fetch(`/api/menu/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { item: MenuItem };
    setMenu((prev) => prev.map((m) => (m.id === id ? data.item : m)));
    broadcastSync('menu');
  }

  async function toggleSectionStock(section: string, available: boolean) {
    const res = await fetch('/api/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'set_section_availability',
        section,
        available,
      }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { items: MenuItem[] };
    setMenu(data.items);
    broadcastSync('menu');
    showToast(`${section} marked ${available ? 'In Stock' : 'Sold Out'}`);
  }

  async function applyBulkPriceAdjust() {
    if (menuSection === 'All') return;
    const num = Number(bulkValue);
    if (!Number.isFinite(num) || num === 0) return;
    const res = await fetch('/api/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'bulk_price_adjust',
        section: menuSection,
        mode: bulkMode,
        value: num,
      }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { items: MenuItem[] };
    setMenu(data.items);
    broadcastSync('menu');
    showToast(
      `Adjusted ${menuSection} prices by ${num > 0 ? '+' : ''}${num}${
        bulkMode === 'percent' ? '%' : '₹'
      }`
    );
  }

  async function saveMenuModal() {
    if (
      !editingItem?.name?.trim() ||
      !editingItem?.section?.trim() ||
      editingItem.price === undefined
    ) {
      return;
    }
    if (editingItem.id) {
      await quickPatchMenuItem(editingItem.id, editingItem);
      showToast(`Updated ${editingItem.name}`);
    } else {
      const res = await fetch('/api/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingItem),
      });
      if (res.ok) {
        const data = (await res.json()) as { item: MenuItem };
        setMenu((prev) => [...prev, data.item]);
        broadcastSync('menu');
        showToast(`Added ${data.item.name}`);
      }
    }
    setEditingItem(null);
  }

  async function deleteItem(item: MenuItem) {
    const res = await fetch(`/api/menu/${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setMenu((prev) => prev.filter((m) => m.id !== item.id));
      broadcastSync('menu');
      showToast(`Removed ${item.name}`);
    }
  }

  async function createExpense() {
    if (!expDesc.trim() || Number(expAmount) <= 0) return;
    const res = await fetch('/api/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: expCategory,
        description: expDesc,
        amount: Number(expAmount),
        paidFromCash: expCash,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { expense: PettyExpense };
      setExpenses((prev) => [data.expense, ...prev]);
      setExpDesc('');
      setExpAmount('');
      showToast(`Logged expense: ${data.expense.description}`);
    }
  }

  async function removeExpense(id: string) {
    const res = await fetch(`/api/expenses?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setExpenses((prev) => prev.filter((e) => e.id !== id));
    }
  }

  async function createOrUpdatePromo() {
    if (!promoCodeInput.trim()) return;
    const res = await fetch('/api/promos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: promoCodeInput,
        discountType: promoType,
        discountValue: Number(promoValue) || 10,
        minOrder: Number(promoMinOrder) || 0,
        active: true,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { promo: PromoCode };
      setPromos((prev) => {
        const rest = prev.filter((p) => p.code !== data.promo.code);
        return [...rest, data.promo].sort((a, b) => a.code.localeCompare(b.code));
      });
      setPromoCodeInput('');
      showToast(`Saved promo code ${data.promo.code}`);
    }
  }

  async function togglePromoActive(p: PromoCode) {
    const res = await fetch('/api/promos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...p, active: !p.active }),
    });
    if (res.ok) {
      const data = (await res.json()) as { promo: PromoCode };
      setPromos((prev) => prev.map((x) => (x.code === data.promo.code ? data.promo : x)));
    }
  }

  async function removePromo(code: string) {
    const res = await fetch(`/api/promos?code=${encodeURIComponent(code)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setPromos((prev) => prev.filter((p) => p.code !== code));
    }
  }

  async function seedSampleOrders() {
    const sample1Items = menu.filter((m) =>
      ['Masala Tea', 'Pani Puri', 'Peri Peri Fries'].includes(m.name)
    );
    const sample2Items = menu.filter((m) =>
      ['Pure Filter Coffee', 'Oreo Shake', 'Veg Sandwich'].includes(m.name)
    );
    if (sample1Items.length === 0) return;

    await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Ananya',
        customerPhone: '9876543210',
        orderType: 'dine-in',
        source: 'kiosk',
        items: sample1Items.map((m) => ({
          menuItemId: m.id,
          qty: m.name === 'Masala Tea' ? 2 : 1,
          notes: m.name === 'Masala Tea' ? ['Low Sugar', 'Strong'] : ['Less Spicy'],
        })),
      }),
    });

    if (sample2Items.length > 0) {
      await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Karthik',
          orderType: 'takeaway',
          source: 'pos',
          paymentStatus: 'paid',
          paymentMethod: 'upi',
          status: 'ready',
          items: sample2Items.map((m) => ({
            menuItemId: m.id,
            qty: 1,
            notes: m.name === 'Oreo Shake' ? ['Low Ice', 'Low Sugar'] : ['Parcel'],
          })),
        }),
      });
    }

    broadcastSync('orders');
    await loadAll();
    showToast('Loaded 2 sample orders into Kitchen Queue & Ledger');
  }

  async function saveShopSettings() {
    setSavingSettings(true);
    try {
      const payload: Record<string, unknown> = { ...settingsForm };
      if (newPin.trim()) {
        payload.staffPin = newPin.trim();
      }
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { settings: PublicShopSettings };
        setSettings(data.settings);
        setSettingsForm(data.settings);
        setNewPin('');
        broadcastSync('settings');
        showToast('Saved SPICE KITCHEN settings across Website, Kiosk & POS');
      }
    } finally {
      setSavingSettings(false);
    }
  }

  function triggerPrint(target: 'zreport' | 'qrposter') {
    setPrintArtifact(target);
    setTimeout(() => {
      window.print();
    }, 80);
  }

  function downloadCsv(filename: string, rows: string[][]) {
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportMenuCsv() {
    const rows = [
      ['Section', 'Item', 'Price (₹)', 'Dietary', 'Available', 'Verified', 'Note'],
      ...menu.map((m) => [
        m.section,
        m.name,
        String(m.price),
        m.dietary,
        m.available ? 'Yes' : 'Sold Out',
        m.verified ? 'Yes' : 'Needs Verify',
        m.verificationNote ?? '',
      ]),
    ];
    downloadCsv('spice-kitchen-menu.csv', rows);
  }

  function exportOrdersCsv() {
    const rows = [
      [
        'Token',
        'Order ID',
        'Date',
        'Source',
        'Type',
        'Customer',
        'Phone',
        'Promo',
        'Items',
        'Subtotal',
        'Discount',
        'Tax',
        'Total',
        'Status',
        'Payment Status',
        'Payment Mode',
      ],
      ...filteredOrders.map((o) => [
        String(o.tokenNumber),
        o.id,
        formatDateTime(o.createdAt),
        o.source,
        o.orderType,
        o.customerName,
        o.customerPhone ?? '',
        o.promoCode ?? '',
        o.items
          .map(
            (i) =>
              `${i.qty}x ${i.name}${i.notes.length > 0 ? ` [${i.notes.join('; ')}]` : ''}`
          )
          .join(' | '),
        String(o.subtotal),
        String(o.discount),
        String(o.taxAmount),
        String(o.total),
        o.status,
        o.paymentStatus,
        o.paymentMethod ?? '',
      ]),
    ];
    downloadCsv(`spice-kitchen-sales-${datePreset}.csv`, rows);
  }

  function exportCustomersCsv() {
    const rows = [
      ['Phone', 'Name', 'Visits', 'Rewards Redeemed', 'Stamps (of 10)', 'Total Spent (₹)', 'Last Visit'],
      ...customers.map((c) => [
        c.phone,
        c.name,
        String(c.visits),
        String(c.rewardsRedeemed),
        String(c.visits % 10),
        String(c.totalSpent),
        formatDateTime(c.lastVisitAt),
      ]),
    ];
    downloadCsv('spice-kitchen-customers-loyalty.csv', rows);
  }

  const qrPosterUrl = originUrl
    ? `${originUrl}/kiosk?table=${encodeURIComponent(qrPosterLabel.trim() || 'Counter')}`
    : '';

  return (
    <div className="min-h-screen bg-[#FFF8F6]">
      <AppNav shopName={settings.shopName} />

      <PinGate title="Admin Control Panel" requirePin={settings.requirePin}>
        <div className="no-print mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {/* Header & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#F1D8D6] bg-white p-5 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <LayoutDashboard className="h-5 w-5 text-[#C30B12]" />
                <h1 className="font-display text-2xl font-bold text-[#1B1112]">
                  {settings.shopName} &bull; Master Admin
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-[#6B4C4E]">
                One control center for Website, Counter Tablet, Billing POS, Expenses &amp; Marketing.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1 rounded-2xl bg-[#FFF1EE] p-1">
                {(
                  [
                    ['overview', 'Overview & Z-Report', BarChart3],
                    ['menu', `Menu (${menu.length})`, UtensilsCrossed],
                    ['orders', `Bills (${filteredOrders.length})`, ReceiptText],
                    ['marketing', `Promos & Loyalty (${customers.length})`, Users],
                    ['settings', 'Settings & QR', Settings],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                      tab === id
                        ? 'bg-[#C30B12] text-white'
                        : 'text-[#5C3A3D] hover:text-[#1B1112]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {settings.requirePin ? (
                <button
                  onClick={() => {
                    void logoutStaffSession().then(() => window.location.reload());
                  }}
                  className="flex items-center gap-1 rounded-xl border border-[#ECCACA] bg-white px-3 py-2 text-xs font-bold text-[#C30B12] hover:bg-[#FFF1EE]"
                  title="Lock staff session"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Lock
                </button>
              ) : null}
            </div>
          </div>

          {/* Date Range Bar */}
          {!loading && (tab === 'overview' || tab === 'orders') ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F1D8D6] bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-bold uppercase text-[#6B4C4E]">Period:</span>
                {(
                  [
                    ['today', 'Today'],
                    ['yesterday', 'Yesterday'],
                    ['7d', 'Last 7 Days'],
                    ['all', 'All Time'],
                    ['custom', 'Custom'],
                  ] as const
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    onClick={() => setDatePreset(preset)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      datePreset === preset
                        ? 'bg-[#C30B12] text-white'
                        : 'bg-[#FFF8F6] text-[#5C3A3D] hover:bg-[#FFF1EE]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {datePreset === 'custom' ? (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="rounded-lg border border-[#ECCACA] px-2.5 py-1"
                  />
                  <span>to</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="rounded-lg border border-[#ECCACA] px-2.5 py-1"
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {toast ? (
            <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
              {toast}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-6 h-64 animate-pulse rounded-3xl border border-[#F1D8D6] bg-white" />
          ) : null}

          {/* OVERVIEW & Z-REPORT TAB */}
          {!loading && tab === 'overview' ? (
            <div className="mt-6 space-y-6">
              {unverifiedCount > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#F7941D]/55 bg-[#FFF7E8] p-5">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C30B12]" />
                    <div>
                      <div className="text-sm font-bold text-[#5C1A00]">
                        {unverifiedCount} Menu Items From Photo Extraction Need Owner Verification
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B2D00]">
                        Items with glare or smudged prices (e.g., Butter Toast, Lemon Soda, Paneer
                        Rolls) are flagged for confirmation with the shop owner.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setTab('menu');
                      setMenuFlagFilter('unverified');
                    }}
                    className="rounded-xl bg-[#C30B12] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                  >
                    Review {unverifiedCount} Flagged Items
                  </button>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#916E71]">
                    Period Revenue
                  </div>
                  <div className="mt-2 font-mono text-3xl font-bold text-[#1B1112]">
                    {formatINR(analytics.totalRevenue)}
                  </div>
                  <div className="mt-1 text-xs text-[#6B4C4E]">
                    {analytics.totalOrders} orders &bull; Avg {formatINR(analytics.avgOrderValue)}
                  </div>
                </div>
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#916E71]">
                    Payment Breakdown
                  </div>
                  <div className="mt-2 space-y-1 text-xs font-semibold text-[#1B1112]">
                    <div className="flex justify-between">
                      <span>UPI</span>
                      <span className="font-mono">{formatINR(analytics.upiTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Cash</span>
                      <span className="font-mono">{formatINR(analytics.cashTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Card</span>
                      <span className="font-mono">{formatINR(analytics.cardTotal)}</span>
                    </div>
                  </div>
                </div>
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#916E71]">
                    Expenses &amp; Discounts
                  </div>
                  <div className="mt-2 space-y-1 text-xs font-semibold text-[#1B1112]">
                    <div className="flex justify-between">
                      <span>Petty Expenses</span>
                      <span className="font-mono text-[#C30B12]">
                        -{formatINR(analytics.totalExpenses)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Discounts Given</span>
                      <span className="font-mono">{formatINR(analytics.totalDiscounts)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Cancelled ({analytics.cancelledCount})</span>
                      <span className="font-mono">{formatINR(analytics.cancelledValue)}</span>
                    </div>
                  </div>
                </div>
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#916E71]">
                    Unpaid &amp; Loyalty
                  </div>
                  <div className="mt-2 font-mono text-3xl font-bold text-[#C30B12]">
                    {formatINR(analytics.unpaidTotal)}
                  </div>
                  <div className="mt-1 text-xs text-[#6B4C4E]">
                    Pending collection &bull; {customers.length} loyalty guests
                  </div>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                {/* Z-Report + Petty Cash Expenses */}
                <div className="space-y-6 lg:col-span-6">
                  <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-xl font-bold text-[#1B1112]">
                        Shift Closing (Z-Report)
                      </h2>
                      <button
                        onClick={() => triggerPrint('zreport')}
                        className="flex items-center gap-1 rounded-xl bg-[#C30B12] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#FAC50F]" />
                        Print Z-Report
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-[#6B4C4E]">
                          Opening Cash Float (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={openingFloat}
                          onChange={(e) => setOpeningFloat(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-[#6B4C4E]">
                          Actual Cash Counted (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={actualDrawerCash}
                          onChange={(e) => setActualDrawerCash(e.target.value)}
                          placeholder="Count drawer..."
                          className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-sm font-bold"
                        />
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 rounded-2xl bg-[#FFF8F6] p-4 text-xs">
                      <div className="flex justify-between">
                        <span>Cash Sales (+)</span>
                        <span className="font-mono font-semibold">
                          {formatINR(analytics.cashTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#C30B12]">
                        <span>Cash Petty Expenses (-)</span>
                        <span className="font-mono font-semibold">
                          -{formatINR(analytics.cashExpenses)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-[#F1D8D6] pt-1.5 font-bold">
                        <span>Expected Cash in Drawer</span>
                        <span className="font-mono text-[#1B1112]">
                          {formatINR(analytics.expectedCash)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Digital Collected (UPI + Card)</span>
                        <span className="font-mono font-bold text-emerald-800">
                          {formatINR(analytics.upiTotal + analytics.cardTotal)}
                        </span>
                      </div>
                      {analytics.cashVariance !== null ? (
                        <div className="flex justify-between border-t border-[#F1D8D6] pt-2 text-sm font-bold">
                          <span>Drawer Variance</span>
                          <span
                            className={`font-mono ${
                              Math.abs(analytics.cashVariance) < 1
                                ? 'text-emerald-700'
                                : 'text-[#C30B12]'
                            }`}
                          >
                            {analytics.cashVariance >= 0 ? '+' : ''}
                            {formatINR(analytics.cashVariance)}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Petty Cash Expense Logger */}
                  <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                    <div className="flex items-center gap-2">
                      <Wallet className="h-5 w-5 text-[#C30B12]" />
                      <h2 className="font-display text-lg font-bold text-[#1B1112]">
                        Daily Petty Cash Expenses
                      </h2>
                    </div>
                    <div className="mt-3 grid grid-cols-12 gap-2">
                      <select
                        value={expCategory}
                        onChange={(e) => setExpCategory(e.target.value)}
                        className="col-span-5 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-semibold"
                      >
                        <option>Milk &amp; Dairy</option>
                        <option>Tea &amp; Spices</option>
                        <option>Snacks &amp; Bread</option>
                        <option>Gas &amp; Utilities</option>
                        <option>Staff</option>
                        <option>Other</option>
                      </select>
                      <input
                        type="text"
                        value={expDesc}
                        onChange={(e) => setExpDesc(e.target.value)}
                        placeholder="e.g. 10L Milk"
                        className="col-span-4 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        placeholder="₹"
                        className="col-span-3 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 font-mono text-xs font-bold"
                      />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5C3A3D]">
                        <input
                          type="checkbox"
                          checked={expCash}
                          onChange={(e) => setExpCash(e.target.checked)}
                          className="h-4 w-4 accent-[#C30B12]"
                        />
                        Paid from Cash Drawer
                      </label>
                      <button
                        onClick={() => void createExpense()}
                        className="rounded-xl bg-[#C30B12] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                      >
                        + Add Expense
                      </button>
                    </div>

                    {dateFilteredExpenses.length > 0 ? (
                      <div className="mt-4 max-h-40 space-y-1.5 overflow-y-auto">
                        {dateFilteredExpenses.map((ex) => (
                          <div
                            key={ex.id}
                            className="flex items-center justify-between rounded-xl bg-[#FFF8F6] px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-bold text-[#1B1112]">{ex.description}</span>
                              <span className="ml-1.5 text-[10px] text-[#6B4C4E]">
                                ({ex.category} &bull; {ex.paidFromCash ? 'Cash' : 'Bank'})
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[#C30B12]">
                                {formatINR(ex.amount)}
                              </span>
                              <button
                                onClick={() => void removeExpense(ex.id)}
                                className="text-stone-400 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Top Selling & Storage Status */}
                <div className="space-y-6 lg:col-span-6">
                  <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                    <h2 className="font-display text-xl font-bold text-[#1B1112]">
                      Top Selling Items
                    </h2>
                    {analytics.topItems.length === 0 ? (
                      <div className="mt-4 rounded-2xl bg-[#FFF8F6] p-5 text-center text-xs text-[#6B4C4E]">
                        No orders in this date period yet.
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {analytics.topItems.map((item) => (
                          <div
                            key={item.name}
                            className="flex items-center justify-between rounded-2xl bg-[#FFF8F6] px-4 py-2.5 text-sm"
                          >
                            <span className="font-bold text-[#1B1112]">{item.name}</span>
                            <div className="flex items-center gap-3 font-mono text-xs">
                              <span className="rounded-lg bg-[#FFEBD2] px-2 py-0.5 font-bold text-[#5C1A00]">
                                {item.qty} sold
                              </span>
                              <span className="font-bold text-[#C30B12]">
                                {formatINR(item.revenue)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-3xl border border-[#F1D8D6] bg-white p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Database className="h-4 w-4 text-[#C30B12]" />
                        <span className="text-sm font-bold text-[#1B1112]">
                          Database Sync Status
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-3 py-0.5 text-[11px] font-bold ${
                          health?.databaseConfigured
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-[#FFEBD2] text-[#8F2800]'
                        }`}
                      >
                        {health?.databaseConfigured ? 'Neon Postgres Connected' : 'Local Dev Store'}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        onClick={() => void seedSampleOrders()}
                        className="flex items-center gap-1.5 rounded-xl bg-[#C30B12] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#FAC50F]" />
                        Load Sample Demo Orders
                      </button>
                      <button
                        onClick={exportMenuCsv}
                        className="flex items-center gap-1.5 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-4 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF1EE]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export Menu CSV
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* MENU MANAGER TAB */}
          {!loading && tab === 'menu' ? (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#F1D8D6] bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#916E71]" />
                    <input
                      type="text"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search menu..."
                      className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] py-2 pr-3 pl-9 text-xs outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <select
                    value={menuSection}
                    onChange={(e) => setMenuSection(e.target.value)}
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    <option value="All">All Sections</option>
                    {sections.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  {menuSection !== 'All' ? (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#F1D8D6] bg-[#FFF8F6] p-1">
                      <button
                        onClick={() => void toggleSectionStock(menuSection, true)}
                        className="rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-900"
                      >
                        All In Stock
                      </button>
                      <button
                        onClick={() => void toggleSectionStock(menuSection, false)}
                        className="rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-800"
                      >
                        All Sold Out
                      </button>
                      <input
                        type="number"
                        value={bulkValue}
                        onChange={(e) => setBulkValue(e.target.value)}
                        className="w-14 rounded-lg border border-[#ECCACA] bg-white px-2 py-1 font-mono text-[11px] font-bold"
                        title="Positive or negative adjustment"
                      />
                      <select
                        value={bulkMode}
                        onChange={(e) => setBulkMode(e.target.value as 'flat' | 'percent')}
                        className="rounded-lg border border-[#ECCACA] bg-white px-1.5 py-1 text-[11px] font-bold"
                      >
                        <option value="flat">₹</option>
                        <option value="percent">%</option>
                      </select>
                      <button
                        onClick={() => void applyBulkPriceAdjust()}
                        className="rounded-lg bg-[#C30B12] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Adjust Prices
                      </button>
                    </div>
                  ) : null}

                  <button
                    onClick={() =>
                      setMenuFlagFilter((f) => (f === 'unverified' ? 'all' : 'unverified'))
                    }
                    className={`rounded-xl px-3 py-2 text-xs font-bold ${
                      menuFlagFilter === 'unverified'
                        ? 'bg-[#F7941D] text-white'
                        : 'border border-[#F7941D]/55 bg-[#FFF7E8] text-[#8F2800]'
                    }`}
                  >
                    Needs Verification ({unverifiedCount})
                  </button>
                  <button
                    onClick={() => setMenuFlagFilter((f) => (f === 'soldout' ? 'all' : 'soldout'))}
                    className={`rounded-xl px-3 py-2 text-xs font-bold ${
                      menuFlagFilter === 'soldout'
                        ? 'bg-rose-600 text-white'
                        : 'border border-[#ECCACA] bg-white text-[#5C3A3D]'
                    }`}
                  >
                    Sold Out
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={exportMenuCsv}
                    className="flex items-center gap-1.5 rounded-xl border border-[#ECCACA] bg-white px-3.5 py-2 text-xs font-bold text-[#1B1112] hover:bg-[#FFF8F6]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </button>
                  <button
                    onClick={() =>
                      setEditingItem({
                        name: '',
                        section: sections[0] || 'Tea',
                        price: 30,
                        dietary: 'veg',
                        available: true,
                        featured: false,
                        isAddon: false,
                        verified: true,
                        verificationNote: null,
                      })
                    }
                    className="flex items-center gap-1.5 rounded-xl bg-[#C30B12] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Item / Combo
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-3xl border border-[#F1D8D6] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#FFF1EE] bg-[#FFF8F6] text-[11px] font-bold uppercase tracking-wider text-[#6B4C4E]">
                    <tr>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3">Section</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Verification / Tags</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F9E4E2]">
                    {filteredMenu.map((item) => (
                      <tr key={item.id} className="hover:bg-[#FFF8F6]/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <DietaryDot dietary={item.dietary} />
                            <span className="font-bold text-[#1B1112]">{item.name}</span>
                            {item.featured ? (
                              <Star className="h-3.5 w-3.5 fill-[#FAC50F] text-[#F7941D]" />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#5C3A3D]">{item.section}</td>
                        <td className="px-4 py-3 font-mono font-bold text-[#C30B12]">
                          {formatINR(item.price)}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() =>
                              void quickPatchMenuItem(item.id, { available: !item.available })
                            }
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                              item.available
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {item.available ? 'In Stock' : 'Sold Out'}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          {!item.verified ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-[#FFEBD2] px-2 py-0.5 text-[10px] font-bold text-[#5C1A00]">
                                {item.verificationNote || 'Verify with owner'}
                              </span>
                              <button
                                onClick={() =>
                                  void quickPatchMenuItem(item.id, {
                                    verified: true,
                                    verificationNote: null,
                                  })
                                }
                                className="text-[11px] font-bold text-emerald-700 underline"
                              >
                                Mark Verified
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Verified
                              </span>
                              {item.upsellForSections?.length ? (
                                <span className="rounded bg-[#FFF7E8] px-1.5 py-0.5 text-[10px] font-bold text-[#8F2800]">
                                  Upsell
                                </span>
                              ) : null}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                void quickPatchMenuItem(item.id, { featured: !item.featured })
                              }
                              title="Toggle Featured"
                              className="rounded-lg p-1.5 text-stone-500 hover:bg-[#FFF7E8] hover:text-[#C30B12]"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  item.featured ? 'fill-[#FAC50F] text-[#F7941D]' : ''
                                }`}
                              />
                            </button>
                            <button
                              onClick={() => setEditingItem({ ...item })}
                              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                              title="Edit Item"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => void deleteItem(item)}
                              className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-700"
                              title="Delete Item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* ORDERS & BILLS LEDGER TAB */}
          {!loading && tab === 'orders' ? (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#F1D8D6] bg-white p-4">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#916E71]" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Token, Order ID, Guest, Item..."
                    className="w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] py-2 pr-3 pl-9 text-xs outline-none focus:border-[#C30B12]"
                  />
                </div>
                <button
                  onClick={exportOrdersCsv}
                  className="flex items-center gap-1.5 rounded-xl bg-[#C30B12] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
                >
                  <Download className="h-4 w-4" />
                  Export Period CSV (Excel)
                </button>
              </div>

              <div className="overflow-x-auto rounded-3xl border border-[#F1D8D6] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#FFF1EE] bg-[#FFF8F6] text-[11px] font-bold uppercase tracking-wider text-[#6B4C4E]">
                    <tr>
                      <th className="px-4 py-3">Token &amp; Date</th>
                      <th className="px-4 py-3">Guest / Source</th>
                      <th className="px-4 py-3">Items &amp; Notes</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Bill</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F9E4E2]">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-[#6B4C4E]">
                          No orders recorded in this period.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-[#FFF8F6]/50">
                          <td className="px-4 py-3">
                            <div className="font-mono font-bold text-[#1B1112]">
                              #{o.tokenNumber} &bull; {o.id}
                            </div>
                            <div className="text-[11px] text-[#916E71]">
                              {formatDateTime(o.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#1B1112]">
                              {o.customerName}
                              {o.tableLabel ? ` (${o.tableLabel})` : ''}
                            </div>
                            <div className="text-[11px] uppercase text-[#916E71]">
                              {o.source} &bull; {o.orderType}
                              {o.promoCode ? ` • ${o.promoCode}` : ''}
                            </div>
                          </td>
                          <td className="max-w-xs px-4 py-3">
                            <div className="space-y-0.5 text-[#5C3A3D]">
                              {o.items.map((i, idx) => (
                                <div key={idx}>
                                  <span className="font-semibold">
                                    {i.qty}&times; {i.name}
                                  </span>
                                  {i.notes.length > 0 || i.customNote ? (
                                    <span className="ml-1 text-[10px] font-bold text-[#C30B12]">
                                      ({[...i.notes, i.customNote].filter(Boolean).join(', ')})
                                    </span>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-[#C30B12]">
                            <div>{formatINR(o.total)}</div>
                            <div className="text-[10px] font-semibold uppercase text-[#6B4C4E]">
                              {o.paymentStatus === 'paid'
                                ? `Paid (${o.paymentMethod || 'cash'})`
                                : 'Unpaid'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-[#FFF1EE] px-2.5 py-1 text-[10px] font-bold uppercase text-[#C30B12]">
                              {o.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => setReceiptOrder(o)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#ECCACA] bg-white px-3 py-1.5 text-[11px] font-bold text-[#1B1112] hover:bg-[#FFF8F6]"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Receipt
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* MARKETING, PROMO CODES & LOYALTY TAB */}
          {!loading && tab === 'marketing' ? (
            <div className="mt-6 space-y-6">
              {/* Promo Codes & Attribution */}
              <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Tag className="h-5 w-5 text-[#C30B12]" />
                      <h2 className="font-display text-xl font-bold text-[#1B1112]">
                        Promo Codes &amp; Campaign Attribution
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B4C4E]">
                      Create discount codes for Instagram Reels, WhatsApp broadcasts, or rainy-day
                      chai offers and track revenue generated.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value)}
                    placeholder="Code (e.g. CHAI10)"
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-bold uppercase sm:col-span-3"
                  />
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as 'flat' | 'percent')}
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-semibold sm:col-span-2"
                  >
                    <option value="flat">Flat ₹ Off</option>
                    <option value="percent">% Off</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder="Value"
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-xs font-bold sm:col-span-2"
                  />
                  <input
                    type="number"
                    min={0}
                    value={promoMinOrder}
                    onChange={(e) => setPromoMinOrder(e.target.value)}
                    placeholder="Min Order ₹"
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-xs font-bold sm:col-span-2"
                  />
                  <button
                    onClick={() => void createOrUpdatePromo()}
                    className="rounded-xl bg-[#C30B12] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B080E] sm:col-span-3"
                  >
                    + Save Promo Code
                  </button>
                </div>

                {promos.length > 0 ? (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#FFF1EE] text-[11px] font-bold uppercase text-[#6B4C4E]">
                        <tr>
                          <th className="py-2">Code</th>
                          <th className="py-2">Offer</th>
                          <th className="py-2">Redemptions</th>
                          <th className="py-2">Revenue Driven</th>
                          <th className="py-2">Status</th>
                          <th className="py-2 text-right">Delete</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F9E4E2]">
                        {promos.map((p) => (
                          <tr key={p.code}>
                            <td className="py-2.5 font-mono font-bold text-[#C30B12]">{p.code}</td>
                            <td className="py-2.5">
                              {p.discountType === 'percent'
                                ? `${p.discountValue}% off`
                                : `${formatINR(p.discountValue)} off`}{' '}
                              (Min {formatINR(p.minOrder)})
                            </td>
                            <td className="py-2.5 font-mono font-bold">{p.redemptions}</td>
                            <td className="py-2.5 font-mono font-bold text-emerald-800">
                              {formatINR(p.totalRevenueGenerated)}
                            </td>
                            <td className="py-2.5">
                              <button
                                onClick={() => void togglePromoActive(p)}
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  p.active
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : 'bg-stone-200 text-stone-600'
                                }`}
                              >
                                {p.active ? 'Active' : 'Paused'}
                              </button>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                onClick={() => void removePromo(p.code)}
                                className="text-stone-400 hover:text-rose-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>

              {/* Customer Loyalty List */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#F1D8D6] bg-white p-5">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#1B1112]">
                      Customer Loyalty &amp; WhatsApp List
                    </h2>
                    <p className="text-xs text-[#6B4C4E]">
                      10th Masala/Spl. Tea Free reward tracking.
                    </p>
                  </div>
                  <button
                    onClick={exportCustomersCsv}
                    className="flex items-center gap-1.5 rounded-xl bg-[#C30B12] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
                  >
                    <Download className="h-4 w-4" />
                    Export Customers CSV
                  </button>
                </div>

                <div className="overflow-x-auto rounded-3xl border border-[#F1D8D6] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#FFF1EE] bg-[#FFF8F6] text-[11px] font-bold uppercase tracking-wider text-[#6B4C4E]">
                      <tr>
                        <th className="px-4 py-3">Mobile</th>
                        <th className="px-4 py-3">Guest Name</th>
                        <th className="px-4 py-3">Visits / Stamp Card</th>
                        <th className="px-4 py-3">Redeemed</th>
                        <th className="px-4 py-3">Total Spent</th>
                        <th className="px-4 py-3">Last Visit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F9E4E2]">
                      {customers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-[#6B4C4E]">
                            No loyalty numbers captured yet.
                          </td>
                        </tr>
                      ) : (
                        customers.map((c) => (
                          <tr key={c.phone} className="hover:bg-[#FFF8F6]/50">
                            <td className="px-4 py-3 font-mono font-bold text-[#1B1112]">
                              {c.phone}
                            </td>
                            <td className="px-4 py-3 font-semibold text-[#1B1112]">{c.name}</td>
                            <td className="px-4 py-3">
                              <span className="rounded-lg bg-[#FFEBD2] px-2.5 py-1 font-mono font-bold text-[#8F2800]">
                                {c.visits} visits ({c.visits % 10}/10 stamps)
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono font-bold">
                              {c.rewardsRedeemed} free teas
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-[#C30B12]">
                              {formatINR(c.totalSpent)}
                            </td>
                            <td className="px-4 py-3 text-[#6B4C4E]">
                              {formatDateTime(c.lastVisitAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {/* SETTINGS, VOICE & QR POSTERS TAB */}
          {!loading && tab === 'settings' ? (
            <div className="mt-6 grid gap-6 lg:grid-cols-12">
              <div className="space-y-5 rounded-3xl border border-[#F1D8D6] bg-white p-6 lg:col-span-7">
                <h2 className="font-display text-xl font-bold text-[#1B1112]">
                  Shop, Website, Billing &amp; Google Reviews
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">Shop Name</label>
                    <input
                      type="text"
                      value={settingsForm.shopName}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, shopName: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">Phone</label>
                    <input
                      type="text"
                      value={settingsForm.phone}
                      onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Website Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.tagline}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">
                    Website Top Announcement Banner
                  </label>
                  <input
                    type="text"
                    value={settingsForm.heroBanner}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, heroBanner: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">Address</label>
                    <input
                      type="text"
                      value={settingsForm.address}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, address: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">Opening Hours</label>
                    <input
                      type="text"
                      value={settingsForm.openHours}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, openHours: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">GST Rate (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={28}
                      step={0.5}
                      value={settingsForm.gstRate}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, gstRate: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">GSTIN (Optional)</label>
                    <input
                      type="text"
                      value={settingsForm.gstin}
                      onChange={(e) => setSettingsForm({ ...settingsForm, gstin: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">UPI ID (Dynamic QR)</label>
                    <input
                      type="text"
                      value={settingsForm.upiId}
                      onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">
                    Google Review URL (Prints QR on Bills &amp; /track page)
                  </label>
                  <input
                    type="url"
                    value={settingsForm.googleReviewUrl}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, googleReviewUrl: e.target.value })
                    }
                    placeholder="https://g.page/r/..."
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-xs outline-none focus:border-[#C30B12]"
                  />
                </div>

                {/* Printable Table / Counter QR Poster Generator */}
                <div className="rounded-2xl border border-[#F1D8D6] bg-[#FFF8F6] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#1B1112]">
                      <QrCode className="h-4 w-4 text-[#C30B12]" />
                      Table / Counter QR Ordering Poster
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerPrint('qrposter')}
                      className="flex items-center gap-1 rounded-xl bg-[#C30B12] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                    >
                      <Printer className="h-3.5 w-3.5 text-[#FAC50F]" />
                      Print QR Poster
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <div className="flex-1 space-y-2">
                      <label className="text-[11px] font-bold text-[#6B4C4E]">
                        Counter or Table Name
                      </label>
                      <input
                        type="text"
                        value={qrPosterLabel}
                        onChange={(e) => setQrPosterLabel(e.target.value)}
                        placeholder="e.g. Table 1, Counter"
                        className="w-full rounded-xl border border-[#ECCACA] bg-white px-3 py-2 text-xs font-semibold"
                      />
                      <p className="font-mono text-[10px] break-all text-[#6B4C4E]">
                        {qrPosterUrl}
                      </p>
                    </div>
                    {qrPosterUrl ? (
                      <QrCodeBox value={qrPosterUrl} size={110} alt="Table Order QR" />
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Right Column: Counter Tablet Voice & Security */}
              <div className="space-y-5 lg:col-span-5">
                <div className="space-y-4 rounded-3xl border border-[#F1D8D6] bg-white p-6">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold text-[#1B1112]">
                      Counter Tablet Voice Alerts
                    </h2>
                    <input
                      type="checkbox"
                      checked={settingsForm.voiceEnabled}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, voiceEnabled: e.target.checked })
                      }
                      className="h-5 w-5 accent-[#C30B12]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">Voice Language</label>
                    <select
                      value={settingsForm.voiceLocale}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          voiceLocale: e.target.value as VoiceLocale,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-xs font-bold outline-none"
                    >
                      <option value="en-IN">English (India - en-IN)</option>
                      <option value="ta-IN">Tamil (India - ta-IN)</option>
                      <option value="hi-IN">Hindi (India - hi-IN)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      Announcement Script ({'{token}'}, {'{orderId}'}, {'{customerName}'})
                    </label>
                    <textarea
                      rows={3}
                      value={settingsForm.voiceTemplate}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, voiceTemplate: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-xs outline-none focus:border-[#C30B12]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      Speech Speed ({settingsForm.voiceRate}x)
                    </label>
                    <input
                      type="range"
                      min={0.7}
                      max={1.3}
                      step={0.05}
                      value={settingsForm.voiceRate}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, voiceRate: Number(e.target.value) })
                      }
                      className="mt-2 w-full accent-[#C30B12]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      announceOrderReady(
                        { id: 'SK-20261216-014', tokenNumber: 14, customerName: 'Rahul' },
                        settingsForm.voiceTemplate,
                        settingsForm.voiceRate,
                        settingsForm.voiceLocale
                      );
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#F7941D] bg-[#FFF7E8] py-2.5 text-xs font-bold text-[#5C1A00] hover:bg-[#FFE5B4]"
                  >
                    <Volume2 className="h-4 w-4" />
                    Test Counter Voice Alert
                  </button>
                </div>

                <div className="space-y-4 rounded-3xl border border-[#F1D8D6] bg-white p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#1B1112]">
                        Staff PIN Protection
                      </h2>
                      <p className="text-[11px] text-[#6B4C4E]">
                        HttpOnly session cookie + PIN gate on POS &amp; Admin
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsForm.requirePin}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, requirePin: e.target.checked })
                      }
                      className="h-5 w-5 accent-[#C30B12]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      Change Staff PIN (leave blank to keep current)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      placeholder="New 4-digit PIN"
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>

                  <button
                    onClick={() => void saveShopSettings()}
                    disabled={savingSettings}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C30B12] py-3.5 text-sm font-bold text-white hover:bg-[#9B080E] disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {savingSettings ? 'Saving...' : 'Save All Settings'}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </PinGate>

      {/* Dedicated Print-Only Output for Z-Report & QR Poster */}
      <div className="print-only-receipt hidden">
        {printArtifact === 'zreport' ? (
          <div className="space-y-2 font-mono text-[11px] leading-relaxed">
            <div className="text-center">
              <div className="text-base font-bold">{settings.shopName}</div>
              <div className="font-bold">SHIFT CLOSING Z-REPORT</div>
              <div className="text-[10px]">Period: {datePreset.toUpperCase()}</div>
            </div>
            <div className="border-t border-dashed border-black pt-2">
              <div className="flex justify-between">
                <span>Valid Orders:</span>
                <span>{analytics.totalOrders}</span>
              </div>
              <div className="flex justify-between">
                <span>Cancelled:</span>
                <span>
                  {analytics.cancelledCount} ({formatINR(analytics.cancelledValue)})
                </span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Total Revenue:</span>
                <span>{formatINR(analytics.totalRevenue)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discounts:</span>
                <span>-{formatINR(analytics.totalDiscounts)}</span>
              </div>
            </div>
            <div className="border-t border-dashed border-black pt-2">
              <div className="flex justify-between">
                <span>Opening Float:</span>
                <span>{formatINR(Number(openingFloat) || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span>Cash Sales:</span>
                <span>+{formatINR(analytics.cashTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Cash Expenses:</span>
                <span>-{formatINR(analytics.cashExpenses)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Expected Cash:</span>
                <span>{formatINR(analytics.expectedCash)}</span>
              </div>
              {analytics.cashVariance !== null ? (
                <div className="flex justify-between font-bold">
                  <span>Drawer Variance:</span>
                  <span>{formatINR(analytics.cashVariance)}</span>
                </div>
              ) : null}
            </div>
            <div className="border-t border-dashed border-black pt-2">
              <div className="flex justify-between">
                <span>UPI Collected:</span>
                <span>{formatINR(analytics.upiTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Card Collected:</span>
                <span>{formatINR(analytics.cardTotal)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-2 p-4 text-center font-mono">
            <div className="text-lg font-bold">{settings.shopName}</div>
            <div className="text-sm font-bold uppercase">{qrPosterLabel || 'COUNTER'}</div>
            <div className="text-xs">Scan to Order Fresh Chai &amp; Bites</div>
            {qrPosterUrl ? <QrCodeBox value={qrPosterUrl} size={180} alt="Order QR" /> : null}
            <div className="text-[10px]">Skip the line — listen for your Token #!</div>
          </div>
        )}
      </div>

      {/* Add / Edit Menu Item Modal */}
      {editingItem ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-display text-xl font-bold text-[#1B1112]">
                {editingItem.id ? 'Edit Menu Item' : 'Add New Menu Item / Combo'}
              </h3>
              <button
                onClick={() => setEditingItem(null)}
                className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs font-bold text-[#6B4C4E]">Item Name</label>
                <input
                  type="text"
                  value={editingItem.name ?? ''}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Section</label>
                  <input
                    type="text"
                    list="spice-sections"
                    value={editingItem.section ?? ''}
                    onChange={(e) => setEditingItem({ ...editingItem, section: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                  />
                  <datalist id="spice-sections">
                    {sections.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingItem.price ?? 0}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 font-mono text-sm font-bold outline-none focus:border-[#C30B12]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Dietary</label>
                  <select
                    value={editingItem.dietary ?? 'veg'}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, dietary: e.target.value as DietaryType })
                    }
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none"
                  >
                    <option value="veg">Veg</option>
                    <option value="egg">Egg</option>
                    <option value="non-veg">Non-Veg</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end gap-1 pb-1">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#1B1112]">
                    <input
                      type="checkbox"
                      checked={editingItem.verified ?? true}
                      onChange={(e) =>
                        setEditingItem({
                          ...editingItem,
                          verified: e.target.checked,
                          verificationNote: e.target.checked
                            ? null
                            : editingItem.verificationNote,
                        })
                      }
                      className="h-4 w-4 accent-emerald-700"
                    />
                    Owner Verified
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold text-[#1B1112]">
                    <input
                      type="checkbox"
                      checked={editingItem.isAddon ?? false}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, isAddon: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#C30B12]"
                    />
                    Is Add-on
                  </label>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#6B4C4E]">
                  Suggest as Upsell For Sections (comma-separated, e.g. Tea, Coffee)
                </label>
                <input
                  type="text"
                  value={(editingItem.upsellForSections ?? []).join(', ')}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      upsellForSections: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Tea, Coffee"
                  className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-xs outline-none focus:border-[#C30B12]"
                />
              </div>

              {editingItem.isAddon ? (
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">
                    Add-on Applies To Sections (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(editingItem.addonSections ?? []).join(', ')}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        addonSections: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Pizza, Sandwiches - Veg & Toast"
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-xs outline-none focus:border-[#C30B12]"
                  />
                </div>
              ) : null}

              <div>
                <label className="text-xs font-bold text-[#6B4C4E]">Note (Optional)</label>
                <input
                  type="text"
                  value={editingItem.verificationNote ?? ''}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      verificationNote: e.target.value || null,
                    })
                  }
                  placeholder="e.g. Price confirmed with owner"
                  className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-xs outline-none focus:border-[#C30B12]"
                />
              </div>

              <button
                onClick={() => void saveMenuModal()}
                className="w-full rounded-2xl bg-[#C30B12] py-3 text-sm font-bold text-white hover:bg-[#9B080E]"
              >
                Save Menu Item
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

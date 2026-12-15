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
  Plus,
  Printer,
  ReceiptText,
  Save,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  UtensilsCrossed,
  Volume2,
  X,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { DietaryDot } from '@/components/DietaryDot';
import { PinGate } from '@/components/PinGate';
import { ThermalReceiptModal } from '@/components/ThermalReceipt';
import {
  broadcastSync,
  fetchHealth,
  fetchMenu,
  fetchOrders,
  fetchSettings,
  formatDateTime,
  formatINR,
  type PublicShopSettings,
} from '@/lib/client-api';
import { DEFAULT_SETTINGS, SECTION_ORDER } from '@/lib/menu-seed';
import type { DietaryType, MenuItem, Order, StoreHealth } from '@/lib/types';
import { announceOrderReady, unlockAudio } from '@/lib/voice';

type AdminTab = 'overview' | 'menu' | 'orders' | 'settings';

export default function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<StoreHealth | null>(null);
  const [todayStr, setTodayStr] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Menu manager state
  const [menuSearch, setMenuSearch] = useState('');
  const [menuSection, setMenuSection] = useState('All');
  const [menuFlagFilter, setMenuFlagFilter] = useState<'all' | 'unverified' | 'soldout'>('all');
  const [editingItem, setEditingItem] = useState<Partial<MenuItem> | null>(null);

  // Orders ledger state
  const [orderSearch, setOrderSearch] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [newPin, setNewPin] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }

  const loadAll = useCallback(async () => {
    try {
      const [m, o, s, h] = await Promise.all([
        fetchMenu(),
        fetchOrders(500),
        fetchSettings(),
        fetchHealth(),
      ]);
      setMenu(m);
      setOrders(o);
      setSettings(s);
      setSettingsForm(s);
      setHealth(h);
      setTodayStr(new Date().toDateString());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Analytics
  const analytics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const todayOrders = todayStr
      ? validOrders.filter((o) => new Date(o.createdAt).toDateString() === todayStr)
      : [];

    const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
    const todayRevenue = todayOrders.reduce((s, o) => s + o.total, 0);
    const paidOrders = validOrders.filter((o) => o.paymentStatus === 'paid');
    const upiTotal = paidOrders
      .filter((o) => o.paymentMethod === 'upi')
      .reduce((s, o) => s + o.total, 0);
    const cashTotal = paidOrders
      .filter((o) => o.paymentMethod === 'cash')
      .reduce((s, o) => s + o.total, 0);
    const cardTotal = paidOrders
      .filter((o) => o.paymentMethod === 'card')
      .reduce((s, o) => s + o.total, 0);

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

    return {
      totalOrders: validOrders.length,
      todayOrders: todayOrders.length,
      totalRevenue,
      todayRevenue,
      avgOrderValue: validOrders.length > 0 ? totalRevenue / validOrders.length : 0,
      upiTotal,
      cashTotal,
      cardTotal,
      topItems,
    };
  }, [orders, todayStr]);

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
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [orders, orderSearch]);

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

  async function saveMenuModal() {
    if (!editingItem?.name?.trim() || !editingItem?.section?.trim() || editingItem.price === undefined) {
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
        'Order ID',
        'Date',
        'Source',
        'Type',
        'Customer',
        'Items',
        'Subtotal',
        'Discount',
        'Tax',
        'Total',
        'Status',
        'Payment Status',
        'Payment Mode',
      ],
      ...orders.map((o) => [
        o.id,
        formatDateTime(o.createdAt),
        o.source,
        o.orderType,
        o.customerName,
        o.items
          .map(
            (i) =>
              `${i.qty}x ${i.name}${
                i.notes.length > 0 ? ` [${i.notes.join('; ')}]` : ''
              }`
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
    downloadCsv('spice-kitchen-sales.csv', rows);
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0]">
      <AppNav shopName={settings.shopName} />

      <PinGate title="Admin Control Panel" requirePin={settings.requirePin}>
        <div className="no-print mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {/* Header & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E7DDD0] bg-white p-5 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <LayoutDashboard className="h-5 w-5 text-amber-700" />
                <h1 className="font-display text-2xl font-bold text-[#1C1613]">
                  {settings.shopName} &bull; Master Admin
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-[#6E5C4E]">
                One control center managing your Website, Counter Tablet, and Billing Software.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#EFE6DA] p-1">
              {(
                [
                  ['overview', 'Overview', BarChart3],
                  ['menu', `Menu (${menu.length})`, UtensilsCrossed],
                  ['orders', `Bills (${orders.length})`, ReceiptText],
                  ['settings', 'Settings & Voice', Settings],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    tab === id
                      ? 'bg-[#2A1B12] text-amber-200'
                      : 'text-[#5C4B3F] hover:text-[#1C1613]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {toast ? (
            <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
              {toast}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-6 h-64 animate-pulse rounded-3xl border border-[#E7DDD0] bg-white" />
          ) : null}

          {/* OVERVIEW TAB */}
          {!loading && tab === 'overview' ? (
            <div className="mt-6 space-y-6">
              {/* Photo verification alert */}
              {unverifiedCount > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-amber-300 bg-amber-50 p-5">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                    <div>
                      <div className="text-sm font-bold text-amber-950">
                        {unverifiedCount} Menu Items From Your Photo Extraction Need Owner
                        Verification
                      </div>
                      <p className="mt-0.5 text-xs text-amber-900/80">
                        Items with glare or smudged prices (e.g., Butter Toast, Lemon Soda, Paneer
                        Rolls) are flagged so you can verify them with the shop owner.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setTab('menu');
                      setMenuFlagFilter('unverified');
                    }}
                    className="rounded-xl bg-[#2A1B12] px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-[#3B261A]"
                  >
                    Review {unverifiedCount} Flagged Items
                  </button>
                </div>
              ) : null}

              {/* KPI Cards */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-3xl border border-[#E7DDD0] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#8C7A6B]">
                    Today&apos;s Sales
                  </div>
                  <div className="mt-2 font-mono text-3xl font-bold text-[#1C1613]">
                    {formatINR(analytics.todayRevenue)}
                  </div>
                  <div className="mt-1 text-xs text-[#6E5C4E]">
                    {analytics.todayOrders} orders today
                  </div>
                </div>
                <div className="rounded-3xl border border-[#E7DDD0] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#8C7A6B]">
                    Total Revenue
                  </div>
                  <div className="mt-2 font-mono text-3xl font-bold text-[#1C1613]">
                    {formatINR(analytics.totalRevenue)}
                  </div>
                  <div className="mt-1 text-xs text-[#6E5C4E]">
                    Avg bill: {formatINR(analytics.avgOrderValue)}
                  </div>
                </div>
                <div className="rounded-3xl border border-[#E7DDD0] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#8C7A6B]">
                    Payment Split
                  </div>
                  <div className="mt-2 space-y-1 text-xs font-semibold text-[#1C1613]">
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
                <div className="rounded-3xl border border-[#E7DDD0] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#8C7A6B]">
                    Menu Catalog
                  </div>
                  <div className="mt-2 font-mono text-3xl font-bold text-[#1C1613]">
                    {menu.length}
                  </div>
                  <div className="mt-1 text-xs text-[#6E5C4E]">
                    {menu.filter((m) => m.available).length} active &bull;{' '}
                    {menu.filter((m) => !m.available).length} sold out
                  </div>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                {/* Top Selling Items */}
                <div className="rounded-3xl border border-[#E7DDD0] bg-white p-6 lg:col-span-6">
                  <h2 className="font-display text-xl font-bold text-[#1C1613]">
                    Top Selling Items
                  </h2>
                  {analytics.topItems.length === 0 ? (
                    <div className="mt-4 rounded-2xl bg-[#FAF6F0] p-6 text-center text-xs text-[#6E5C4E]">
                      No orders yet. Place an order on the Counter Tablet or click &ldquo;Load Demo
                      Orders&rdquo; to preview reports.
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      {analytics.topItems.map((item) => (
                        <div
                          key={item.name}
                          className="flex items-center justify-between rounded-2xl bg-[#FAF6F0] px-4 py-3 text-sm"
                        >
                          <span className="font-bold text-[#1C1613]">{item.name}</span>
                          <div className="flex items-center gap-4 font-mono text-xs">
                            <span className="rounded-lg bg-amber-100 px-2 py-0.5 font-bold text-amber-950">
                              {item.qty} sold
                            </span>
                            <span className="font-bold text-[#2A1B12]">
                              {formatINR(item.revenue)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Vercel Deployment & Database Card */}
                <div className="rounded-3xl border border-[#E7DDD0] bg-white p-6 lg:col-span-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Database className="h-5 w-5 text-amber-700" />
                      <h2 className="font-display text-xl font-bold text-[#1C1613]">
                        Storage &amp; Vercel Sync Status
                      </h2>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        health?.databaseConfigured
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {health?.databaseConfigured ? 'Neon Postgres Connected' : 'Local Dev Store'}
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#6E5C4E]">
                    {health?.databaseConfigured
                      ? 'Your Neon Postgres database is active. Counter Tablet, Kitchen POS, Website, and Admin stay synced across all shop devices.'
                      : 'Running on local JSON storage for fast local testing. When you push to GitHub and deploy to Vercel, add Neon Postgres from Vercel Storage Marketplace so your Counter Tablet and Kitchen PC share live orders.'}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      onClick={() => void seedSampleOrders()}
                      className="flex items-center gap-1.5 rounded-xl bg-[#2A1B12] px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-[#3B261A]"
                    >
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      Load Sample Demo Orders
                    </button>
                    <button
                      onClick={exportMenuCsv}
                      className="flex items-center gap-1.5 rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-4 py-2.5 text-xs font-bold text-[#1C1613] hover:bg-amber-50"
                    >
                      <Download className="h-4 w-4" />
                      Export Menu CSV
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* MENU MANAGER TAB */}
          {!loading && tab === 'menu' ? (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E7DDD0] bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8C7A6B]" />
                    <input
                      type="text"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search menu..."
                      className="rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] py-2 pr-3 pl-9 text-xs outline-none focus:border-amber-600"
                    />
                  </div>
                  <select
                    value={menuSection}
                    onChange={(e) => setMenuSection(e.target.value)}
                    className="rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    <option value="All">All Sections</option>
                    {sections.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() =>
                      setMenuFlagFilter((f) => (f === 'unverified' ? 'all' : 'unverified'))
                    }
                    className={`rounded-xl px-3 py-2 text-xs font-bold ${
                      menuFlagFilter === 'unverified'
                        ? 'bg-amber-600 text-white'
                        : 'border border-amber-300 bg-amber-50 text-amber-900'
                    }`}
                  >
                    Needs Verification ({unverifiedCount})
                  </button>
                  <button
                    onClick={() => setMenuFlagFilter((f) => (f === 'soldout' ? 'all' : 'soldout'))}
                    className={`rounded-xl px-3 py-2 text-xs font-bold ${
                      menuFlagFilter === 'soldout'
                        ? 'bg-rose-600 text-white'
                        : 'border border-[#DFD3C3] bg-white text-[#5C4B3F]'
                    }`}
                  >
                    Sold Out
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={exportMenuCsv}
                    className="flex items-center gap-1.5 rounded-xl border border-[#DFD3C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C1613] hover:bg-[#FAF6F0]"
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
                    className="flex items-center gap-1.5 rounded-xl bg-[#2A1B12] px-4 py-2 text-xs font-bold text-amber-200 hover:bg-[#3B261A]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Item
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-3xl border border-[#E7DDD0] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#EFE6DA] bg-[#FAF6F0] text-[11px] font-bold uppercase tracking-wider text-[#6E5C4E]">
                    <tr>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3">Section</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Verification / Note</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3ECE2]">
                    {filteredMenu.map((item) => (
                      <tr key={item.id} className="hover:bg-[#FAF6F0]/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <DietaryDot dietary={item.dietary} />
                            <span className="font-bold text-[#1C1613]">{item.name}</span>
                            {item.featured ? (
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#5C4B3F]">{item.section}</td>
                        <td className="px-4 py-3 font-mono font-bold text-[#2A1B12]">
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
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950">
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
                          ) : item.verificationNote ? (
                            <span className="text-[11px] text-[#6E5C4E]">
                              {item.verificationNote}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Verified
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                void quickPatchMenuItem(item.id, { featured: !item.featured })
                              }
                              title="Toggle Featured on Website"
                              className="rounded-lg p-1.5 text-stone-500 hover:bg-amber-50 hover:text-amber-700"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  item.featured ? 'fill-amber-400 text-amber-500' : ''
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
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E7DDD0] bg-white p-4">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8C7A6B]" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Order ID, Guest, Item..."
                    className="w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] py-2 pr-3 pl-9 text-xs outline-none focus:border-amber-600"
                  />
                </div>
                <button
                  onClick={exportOrdersCsv}
                  className="flex items-center gap-1.5 rounded-xl bg-[#2A1B12] px-4 py-2 text-xs font-bold text-amber-200 hover:bg-[#3B261A]"
                >
                  <Download className="h-4 w-4" />
                  Export Sales CSV (Excel)
                </button>
              </div>

              <div className="overflow-x-auto rounded-3xl border border-[#E7DDD0] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#EFE6DA] bg-[#FAF6F0] text-[11px] font-bold uppercase tracking-wider text-[#6E5C4E]">
                    <tr>
                      <th className="px-4 py-3">Order ID &amp; Date</th>
                      <th className="px-4 py-3">Guest / Source</th>
                      <th className="px-4 py-3">Items &amp; Notes</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Bill</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3ECE2]">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-[#6E5C4E]">
                          No orders recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-[#FAF6F0]/50">
                          <td className="px-4 py-3">
                            <div className="font-mono font-bold text-[#1C1613]">{o.id}</div>
                            <div className="text-[11px] text-[#8C7A6B]">
                              {formatDateTime(o.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#1C1613]">{o.customerName}</div>
                            <div className="text-[11px] uppercase text-[#8C7A6B]">
                              {o.source} &bull; {o.orderType}
                            </div>
                          </td>
                          <td className="max-w-xs px-4 py-3">
                            <div className="space-y-0.5 text-[#5C4B3F]">
                              {o.items.map((i, idx) => (
                                <div key={idx}>
                                  <span className="font-semibold">
                                    {i.qty}&times; {i.name}
                                  </span>
                                  {i.notes.length > 0 || i.customNote ? (
                                    <span className="ml-1 text-[10px] font-bold text-amber-800">
                                      ({[...i.notes, i.customNote].filter(Boolean).join(', ')})
                                    </span>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-[#2A1B12]">
                            <div>{formatINR(o.total)}</div>
                            <div className="text-[10px] font-semibold uppercase text-[#6E5C4E]">
                              {o.paymentStatus === 'paid'
                                ? `Paid (${o.paymentMethod || 'cash'})`
                                : 'Unpaid'}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full bg-[#EFE6DA] px-2.5 py-1 text-[10px] font-bold uppercase text-[#2A1B12]">
                              {o.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => setReceiptOrder(o)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#DFD3C3] bg-white px-3 py-1.5 text-[11px] font-bold text-[#1C1613] hover:bg-[#FAF6F0]"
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

          {/* SETTINGS & VOICE TAB */}
          {!loading && tab === 'settings' ? (
            <div className="mt-6 grid gap-6 lg:grid-cols-12">
              <div className="space-y-5 rounded-3xl border border-[#E7DDD0] bg-white p-6 lg:col-span-7">
                <h2 className="font-display text-xl font-bold text-[#1C1613]">
                  Shop, Website &amp; Billing Details
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">Shop Name</label>
                    <input
                      type="text"
                      value={settingsForm.shopName}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, shopName: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">Phone</label>
                    <input
                      type="text"
                      value={settingsForm.phone}
                      onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6E5C4E]">Website Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.tagline}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6E5C4E]">
                    Website Top Announcement Banner
                  </label>
                  <input
                    type="text"
                    value={settingsForm.heroBanner}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, heroBanner: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">Address</label>
                    <input
                      type="text"
                      value={settingsForm.address}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, address: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">Opening Hours</label>
                    <input
                      type="text"
                      value={settingsForm.openHours}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, openHours: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">GST Rate (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={28}
                      step={0.5}
                      value={settingsForm.gstRate}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, gstRate: Number(e.target.value) || 0 })
                      }
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">GSTIN (Optional)</label>
                    <input
                      type="text"
                      value={settingsForm.gstin}
                      onChange={(e) => setSettingsForm({ ...settingsForm, gstin: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">UPI ID on Bill</label>
                    <input
                      type="text"
                      value={settingsForm.upiId}
                      onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Counter Tablet Voice & Security */}
              <div className="space-y-5 lg:col-span-5">
                <div className="space-y-4 rounded-3xl border border-[#E7DDD0] bg-white p-6">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold text-[#1C1613]">
                      Counter Tablet Voice Alerts
                    </h2>
                    <input
                      type="checkbox"
                      checked={settingsForm.voiceEnabled}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, voiceEnabled: e.target.checked })
                      }
                      className="h-5 w-5 accent-amber-700"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">
                      Announcement Script (uses {'{orderId}'} and {'{customerName}'})
                    </label>
                    <textarea
                      rows={3}
                      value={settingsForm.voiceTemplate}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, voiceTemplate: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-xs outline-none focus:border-amber-600"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">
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
                      className="mt-2 w-full accent-amber-700"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      unlockAudio();
                      announceOrderReady(
                        { id: 'SK-104', tokenNumber: 104, customerName: 'Rahul' },
                        settingsForm.voiceTemplate,
                        settingsForm.voiceRate
                      );
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-50 py-2.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                  >
                    <Volume2 className="h-4 w-4" />
                    Test Counter Voice Alert
                  </button>
                </div>

                <div className="space-y-4 rounded-3xl border border-[#E7DDD0] bg-white p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#1C1613]">
                        Staff PIN Protection
                      </h2>
                      <p className="text-[11px] text-[#6E5C4E]">
                        Require PIN on Billing POS &amp; Admin Panel
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsForm.requirePin}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, requirePin: e.target.checked })
                      }
                      className="h-5 w-5 accent-amber-700"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#6E5C4E]">
                      Change Staff PIN (leave blank to keep current)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      placeholder="New 4-digit PIN"
                      className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                    />
                  </div>

                  <button
                    onClick={() => void saveShopSettings()}
                    disabled={savingSettings}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2A1B12] py-3.5 text-sm font-bold text-amber-200 hover:bg-[#3B261A] disabled:opacity-50"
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

      {/* Add / Edit Menu Item Modal */}
      {editingItem ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-display text-xl font-bold text-[#1C1613]">
                {editingItem.id ? 'Edit Menu Item' : 'Add New Menu Item'}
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
                <label className="text-xs font-bold text-[#6E5C4E]">Item Name</label>
                <input
                  type="text"
                  value={editingItem.name ?? ''}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#6E5C4E]">Section</label>
                  <input
                    type="text"
                    list="spice-sections"
                    value={editingItem.section ?? ''}
                    onChange={(e) => setEditingItem({ ...editingItem, section: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                  />
                  <datalist id="spice-sections">
                    {sections.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6E5C4E]">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingItem.price ?? 0}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 font-mono text-sm font-bold outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#6E5C4E]">Dietary</label>
                  <select
                    value={editingItem.dietary ?? 'veg'}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, dietary: e.target.value as DietaryType })
                    }
                    className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-sm outline-none"
                  >
                    <option value="veg">Veg</option>
                    <option value="egg">Egg</option>
                    <option value="non-veg">Non-Veg</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#1C1613]">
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
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#6E5C4E]">Note (Optional)</label>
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
                  className="mt-1 w-full rounded-xl border border-[#DFD3C3] bg-[#FAF6F0] px-3.5 py-2.5 text-xs outline-none focus:border-amber-600"
                />
              </div>

              <button
                onClick={() => void saveMenuModal()}
                className="w-full rounded-2xl bg-[#2A1B12] py-3 text-sm font-bold text-amber-200 hover:bg-[#3B261A]"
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

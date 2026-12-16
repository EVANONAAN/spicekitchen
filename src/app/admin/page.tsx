'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Edit3,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  ReceiptText,
  RefreshCw,
  Save,
  Search,
  Settings,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  Users,
  UtensilsCrossed,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { DietaryDot } from '@/components/DietaryDot';
import { logoutStaffSession, PinGate } from '@/components/PinGate';
import { buildUpiUri, QrCodeBox } from '@/components/QrCodeBox';
import { SyncStatusPill } from '@/components/SyncStatusPill';
import { ThermalReceiptModal } from '@/components/ThermalReceipt';
import {
  broadcastSync,
  fetchCustomers,
  fetchExpenses,
  fetchFeedback,
  fetchHealth,
  fetchPromos,
  fetchSuppliers,
  fetchZReports,
  formatDateTime,
  formatINR,
  type PublicShopSettings,
} from '@/lib/client-api';
import { DEFAULT_SETTINGS, SECTION_ORDER } from '@/lib/menu-seed';
import { useAppLanguage } from '@/lib/i18n';
import {
  loadCombosOfflineSafe,
  loadMenuOfflineSafe,
  loadOrdersOfflineSafe,
  loadOwnerCollectionOfflineSafe,
  loadSettingsOfflineSafe,
  mutateOfflineAware,
} from '@/lib/offline-store';
import { normalizeWhatsappDigits } from '@/lib/translations';
import type {
  ComboBundle,
  CustomerFeedback,
  CustomerLoyalty,
  DietaryType,
  MenuItem,
  Order,
  PettyExpense,
  PromoCode,
  StoreHealth,
  SupplierEntry,
  VoiceLocale,
  ZReportEntry,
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
  const [lang] = useAppLanguage();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<CustomerLoyalty[]>([]);
  const [expenses, setExpenses] = useState<PettyExpense[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierEntry[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [zReports, setZReports] = useState<ZReportEntry[]>([]);
  const [combos, setCombos] = useState<ComboBundle[]>([]);
  const [feedbacks, setFeedbacks] = useState<CustomerFeedback[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<StoreHealth | null>(null);
  const [todayYmd, setTodayYmd] = useState('');
  const [yesterdayYmd, setYesterdayYmd] = useState('');
  const [sevenDaysAgoMs, setSevenDaysAgoMs] = useState(0);
  const [nowEpochMs, setNowEpochMs] = useState(0);
  const [originUrl, setOriginUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Date filter
  const [datePreset, setDatePreset] = useState<DateRangePreset>('today');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Z-Report, Shifts, Petty Cash & Suppliers
  const [shiftFilter, setShiftFilter] = useState<'all' | 'morning' | 'evening'>('all');
  const [shiftCashier, setShiftCashier] = useState('');
  const [openingFloat, setOpeningFloat] = useState('500');
  const [actualDrawerCash, setActualDrawerCash] = useState('');
  const [milkLitres, setMilkLitres] = useState('');
  const [khataPayAmounts, setKhataPayAmounts] = useState<Record<string, string>>({});
  const [comboName, setComboName] = useState('');
  const [comboNameTa, setComboNameTa] = useState('');
  const [comboPrice, setComboPrice] = useState('');
  const [comboPickId, setComboPickId] = useState('');
  const [comboDraftItems, setComboDraftItems] = useState<
    Array<{ menuItemId: string; name: string; price: number; qty: number }>
  >([]);
  const [expCategory, setExpCategory] = useState('Milk & Dairy');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCash, setExpCash] = useState(true);
  const [supVendor, setSupVendor] = useState('');
  const [supCategory, setSupCategory] = useState('Milk & Dairy');
  const [supQty, setSupQty] = useState('');
  const [supTotal, setSupTotal] = useState('');
  const [supPaid, setSupPaid] = useState('');
  const [printArtifact, setPrintArtifact] = useState<'zreport' | 'qrposter'>('zreport');

  // Menu manager state
  const [menuSearch, setMenuSearch] = useState('');
  const [menuSection, setMenuSection] = useState('All');
  const [menuFlagFilter, setMenuFlagFilter] = useState<'all' | 'unverified' | 'soldout'>('all');
  const [editingItem, setEditingItem] = useState<Partial<MenuItem> | null>(null);
  const [bulkMode, setBulkMode] = useState<'flat' | 'percent'>('flat');
  const [bulkValue, setBulkValue] = useState('5');

  // Promo & Loyalty segmentation state
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoType, setPromoType] = useState<'flat' | 'percent'>('flat');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinOrder, setPromoMinOrder] = useState('50');
  const [customerSegment, setCustomerSegment] = useState<'all' | 'regulars' | 'freereward' | 'lapsed'>('all');

  // Orders ledger state
  const [orderSearch, setOrderSearch] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  // Settings & QR Poster state
  const [settingsForm, setSettingsForm] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [newPin, setNewPin] = useState('');
  const [newOwnerPin, setNewOwnerPin] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [qrPosterLabel, setQrPosterLabel] = useState('Table 1');

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }

  const loadAll = useCallback(async () => {
    try {
      const [m, o, s, cb, h] = await Promise.all([
        loadMenuOfflineSafe(),
        loadOrdersOfflineSafe(2000, 'all'),
        loadSettingsOfflineSafe(),
        loadCombosOfflineSafe(),
        fetchHealth().catch(() => null),
      ]);
      const [c, ex, pr, sup, zr, fb] = await Promise.all([
        loadOwnerCollectionOfflineSafe('customers', fetchCustomers, []),
        loadOwnerCollectionOfflineSafe('expenses', fetchExpenses, []),
        loadOwnerCollectionOfflineSafe('promos', fetchPromos, []),
        loadOwnerCollectionOfflineSafe('suppliers', fetchSuppliers, []),
        loadOwnerCollectionOfflineSafe('zreports', fetchZReports, []),
        loadOwnerCollectionOfflineSafe('feedback', fetchFeedback, []),
      ]);
      setMenu(m);
      setOrders(o);
      setCustomers(c);
      setExpenses(ex);
      setPromos(pr);
      setSuppliers(sup);
      setZReports(zr);
      setCombos(cb);
      setFeedbacks(fb);
      setSettings(s);
      setSettingsForm(s);
      if (h) setHealth(h);

      const now = new Date();
      const yest = new Date(now.getTime() - 86400000);
      setTodayYmd(toLocalYmd(now));
      setYesterdayYmd(toLocalYmd(yest));
      setSevenDaysAgoMs(now.getTime() - 7 * 86400000);
      setNowEpochMs(now.getTime());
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

  // Analytics & Shift Z-Report
  const analytics = useMemo(() => {
    const matchesShift = (iso: string) => {
      if (shiftFilter === 'all') return true;
      const d = new Date(iso);
      const hr = Number(
        d.toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          hour12: false,
        })
      );
      if (shiftFilter === 'morning') return hr >= 5 && hr < 14;
      return hr >= 14;
    };

    const validOrders = dateFilteredOrders.filter(
      (o) => o.status !== 'cancelled' && matchesShift(o.createdAt)
    );
    const cancelledOrders = dateFilteredOrders.filter(
      (o) => o.status === 'cancelled' && matchesShift(o.createdAt)
    );
    const shiftExpenses = dateFilteredExpenses.filter((e) => matchesShift(e.createdAt));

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

    const aggregatorOrders = validOrders.filter(
      (o) => o.source === 'swiggy' || o.source === 'zomato'
    );
    const aggregatorGross = aggregatorOrders.reduce((s, o) => s + o.total, 0);
    const aggregatorFees = aggregatorOrders.reduce((s, o) => s + (o.aggregatorFee ?? 0), 0);

    const totalExpenses = shiftExpenses.reduce((s, e) => s + e.amount, 0);
    const cashExpenses = shiftExpenses
      .filter((e) => e.paidFromCash)
      .reduce((s, e) => s + e.amount, 0);

    const supplierPending = suppliers.reduce(
      (s, sup) => s + Math.max(0, sup.totalAmount - sup.paidAmount),
      0
    );

    const costByName = new Map(
      menu.map((m) => [m.name, m.costPrice ?? null] as const)
    );
    const itemCounts = new Map<
      string,
      { name: string; qty: number; revenue: number; profit: number | null }
    >();
    for (const o of validOrders) {
      for (const item of o.items) {
        const cur = itemCounts.get(item.name) ?? {
          name: item.name,
          qty: 0,
          revenue: 0,
          profit: null,
        };
        cur.qty += item.qty;
        cur.revenue += item.price * item.qty;
        const unitCost = costByName.get(item.name);
        if (unitCost !== null && unitCost !== undefined) {
          cur.profit = (cur.profit ?? 0) + (item.price - unitCost) * item.qty;
        }
        itemCounts.set(item.name, cur);
      }
    }
    const topItems = [...itemCounts.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);
    const topProfitItems = [...itemCounts.values()]
      .filter((x) => x.profit !== null)
      .sort((a, b) => (b.profit ?? 0) - (a.profit ?? 0))
      .slice(0, 5);

    const floatNum = Number(openingFloat) || 0;
    const expectedCash = Math.round((floatNum + cashTotal - cashExpenses) * 100) / 100;
    const actualNum = actualDrawerCash.trim() !== '' ? Number(actualDrawerCash) : null;
    const cashVariance = actualNum !== null ? actualNum - expectedCash : null;

    const teaCupsSold = validOrders.reduce(
      (sum, o) =>
        sum +
        o.items
          .filter((i) => i.section === 'Tea' || i.section === 'Coffee')
          .reduce((s, i) => s + i.qty, 0),
      0
    );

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
      aggregatorCount: aggregatorOrders.length,
      aggregatorGross,
      aggregatorFees,
      aggregatorNet: Math.max(0, aggregatorGross - aggregatorFees),
      totalExpenses,
      cashExpenses,
      supplierPending,
      unpaidTotal: validOrders
        .filter((o) => o.paymentStatus !== 'paid')
        .reduce((s, o) => s + o.total, 0),
      expectedCash,
      cashVariance,
      teaCupsSold,
      topItems,
      topProfitItems,
    };
  }, [
    dateFilteredOrders,
    dateFilteredExpenses,
    suppliers,
    menu,
    shiftFilter,
    openingFloat,
    actualDrawerCash,
  ]);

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
    const body = {
      category: expCategory,
      description: expDesc.trim(),
      amount: Number(expAmount),
      paidFromCash: expCash,
    };
    const res = await mutateOfflineAware({
      kind: 'create_expense',
      endpoint: '/api/expenses',
      method: 'POST',
      body,
    });
    if (res.ok) {
      const expense = (res.data?.expense as PettyExpense | undefined) ?? {
        id: `OFF-EXP-${Date.now()}`,
        category: body.category,
        description: body.description,
        amount: body.amount,
        paidFromCash: body.paidFromCash,
        createdAt: new Date().toISOString(),
      };
      setExpenses((prev) => [expense, ...prev]);
      setExpDesc('');
      setExpAmount('');
      showToast(
        res.offline
          ? `Offline: queued expense "${expense.description}"`
          : `Logged expense: ${expense.description}`
      );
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

  async function resetDailyStock() {
    const res = await fetch('/api/menu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset_daily_stock' }),
    });
    if (res.ok) {
      const data = (await res.json()) as { items: MenuItem[] };
      setMenu(data.items);
      broadcastSync('menu');
      showToast("Reset today's batch stock caps & re-enabled sold-out items");
    }
  }

  async function saveSectionSchedule(section: string, from: string, to: string) {
    const nextSchedules = { ...(settingsForm.sectionSchedules ?? {}) };
    if (!from.trim() && !to.trim()) {
      delete nextSchedules[section];
    } else {
      nextSchedules[section] = {
        availableFrom: from.trim() || undefined,
        availableTo: to.trim() || undefined,
      };
    }
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sectionSchedules: nextSchedules }),
    });
    if (res.ok) {
      const data = (await res.json()) as { settings: PublicShopSettings };
      setSettings(data.settings);
      setSettingsForm(data.settings);
      broadcastSync('settings');
      showToast(`Updated service window for ${section}`);
    }
  }

  async function createSupplier() {
    if (!supVendor.trim() || Number(supTotal) <= 0) return;
    const body = {
      vendorName: supVendor.trim(),
      category: supCategory,
      quantityDesc: supQty || '-',
      totalAmount: Number(supTotal),
      paidAmount: Number(supPaid) || 0,
    };
    const res = await mutateOfflineAware({
      kind: 'create_supplier',
      endpoint: '/api/suppliers',
      method: 'POST',
      body,
    });
    if (res.ok) {
      const supplier = (res.data?.supplier as SupplierEntry | undefined) ?? {
        id: `OFF-SUP-${Date.now()}`,
        ...body,
        createdAt: new Date().toISOString(),
      };
      setSuppliers((prev) => [supplier, ...prev]);
      setSupVendor('');
      setSupQty('');
      setSupTotal('');
      setSupPaid('');
      showToast(
        res.offline
          ? `Offline: queued supplier ${supplier.vendorName}`
          : `Logged supplier entry for ${supplier.vendorName}`
      );
    }
  }

  async function saveClosingZReport() {
    const actualNum = actualDrawerCash.trim() !== '' ? Number(actualDrawerCash) : analytics.expectedCash;
    const milkNum = milkLitres.trim() !== '' ? Number(milkLitres) : null;
    const body = {
      periodLabel: datePreset.toUpperCase(),
      shiftFilter,
      cashierName: shiftCashier.trim() || 'Counter Shift',
      openingFloat: Number(openingFloat) || 0,
      cashSales: analytics.cashTotal,
      upiSales: analytics.upiTotal,
      cardSales: analytics.cardTotal,
      khataSales: 0,
      cashExpenses: analytics.cashExpenses,
      expectedCash: analytics.expectedCash,
      actualCash: actualNum,
      variance: Math.round((actualNum - analytics.expectedCash) * 100) / 100,
      morningMilkLitres: milkNum,
      cupsSold: analytics.teaCupsSold,
      totalOrders: analytics.totalOrders,
      totalRevenue: analytics.totalRevenue,
    };
    const res = await mutateOfflineAware({
      kind: 'create_zreport',
      endpoint: '/api/zreports',
      method: 'POST',
      body,
    });
    if (res.ok) {
      const created: ZReportEntry = (res.data?.zReport as ZReportEntry | undefined) ?? {
        id: `OFF-ZR-${Date.now()}`,
        ...body,
        createdAt: new Date().toISOString(),
      };
      setZReports((prev) => [created, ...prev]);
      showToast(
        res.offline
          ? 'Offline: queued Shift Z-Report for sync'
          : `Saved closing Z-Report (${created.shiftFilter})`
      );
    }
  }

  async function deleteSavedZReport(id: string) {
    const res = await fetch(`/api/zreports?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      setZReports((prev) => prev.filter((z) => z.id !== id));
    }
  }

  async function settleKhata(c: CustomerLoyalty) {
    const amt = Number(khataPayAmounts[c.phone] ?? c.khataBalance ?? 0);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const res = await mutateOfflineAware({
      kind: 'pay_khata',
      endpoint: '/api/khata',
      method: 'POST',
      body: { phone: c.phone, amount: amt },
    });
    if (res.ok) {
      const updated = res.data?.customer as CustomerLoyalty | undefined;
      setCustomers((prev) =>
        prev.map((x) =>
          x.phone === c.phone
            ? updated ?? { ...x, khataBalance: Math.max(0, (x.khataBalance ?? 0) - amt) }
            : x
        )
      );
      setKhataPayAmounts((prev) => ({ ...prev, [c.phone]: '' }));
      showToast(`Recorded ₹${amt} Khata payment for ${c.name}`);
    }
  }

  async function createComboBundle() {
    if (!comboName.trim() || comboDraftItems.length === 0 || Number(comboPrice) <= 0) return;
    const originalPrice = comboDraftItems.reduce((s, i) => s + i.price * i.qty, 0);
    const body = {
      name: comboName.trim(),
      nameTa: comboNameTa.trim() || undefined,
      description: comboDraftItems.map((i) => `${i.qty}x ${i.name}`).join(' + '),
      items: comboDraftItems.map(({ menuItemId, name, qty }) => ({ menuItemId, name, qty })),
      price: Number(comboPrice),
      originalPrice: originalPrice || Number(comboPrice),
      active: true,
      featured: true,
    };
    const res = await fetch('/api/combos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = (await res.json()) as { combo: ComboBundle };
      setCombos((prev) => [...prev, data.combo]);
      setComboName('');
      setComboNameTa('');
      setComboPrice('');
      setComboDraftItems([]);
      broadcastSync('menu');
      showToast(`Created combo "${data.combo.name}"`);
    }
  }

  async function toggleComboBundle(combo: ComboBundle) {
    const res = await fetch('/api/combos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...combo, active: !combo.active }),
    });
    if (res.ok) {
      const data = (await res.json()) as { combo: ComboBundle };
      setCombos((prev) => prev.map((c) => (c.id === combo.id ? data.combo : c)));
      broadcastSync('menu');
    }
  }

  async function removeComboBundle(id: string) {
    const res = await fetch(`/api/combos?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      setCombos((prev) => prev.filter((c) => c.id !== id));
      broadcastSync('menu');
    }
  }

  async function paySupplier(id: string, balance: number) {
    if (balance <= 0) return;
    const res = await fetch('/api/suppliers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, addPaidAmount: balance }),
    });
    if (res.ok) {
      const data = (await res.json()) as { supplier: SupplierEntry };
      setSuppliers((prev) => prev.map((s) => (s.id === id ? data.supplier : s)));
      showToast(`Settled balance for ${data.supplier.vendorName}`);
    }
  }

  async function removeSupplier(id: string) {
    const res = await fetch(`/api/suppliers?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setSuppliers((prev) => prev.filter((s) => s.id !== id));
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
      if (newOwnerPin.trim()) {
        payload.ownerPin = newOwnerPin.trim();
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
        setNewOwnerPin('');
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

  const segmentedCustomers = useMemo(() => {
    const fourteenDaysMs = 14 * 86400000;
    return customers.filter((c) => {
      if (customerSegment === 'regulars') return c.visits >= 5;
      if (customerSegment === 'freereward') return c.visits - c.rewardsRedeemed * 10 >= 10;
      if (customerSegment === 'lapsed') {
        return nowEpochMs > 0 && nowEpochMs - new Date(c.lastVisitAt).getTime() >= fourteenDaysMs;
      }
      return true;
    });
  }, [customers, customerSegment, nowEpochMs]);

  function exportOrdersCsv() {
    const rows = [
      [
        'Token',
        'Order ID',
        'Date',
        'Source',
        'Cashier',
        'Type',
        'Customer',
        'Phone',
        'Promo',
        'Items',
        'Subtotal',
        'Parcel Charge',
        'Discount',
        'Aggregator Fee',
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
        o.cashierName ?? '',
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
        String(o.parcelCharge ?? 0),
        String(o.discount),
        String(o.aggregatorFee ?? 0),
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
      ...segmentedCustomers.map((c) => [
        c.phone,
        c.name,
        String(c.visits),
        String(c.rewardsRedeemed),
        String(c.visits % 10),
        String(c.totalSpent),
        formatDateTime(c.lastVisitAt),
      ]),
    ];
    downloadCsv(`spice-kitchen-customers-${customerSegment}.csv`, rows);
  }

  const qrPosterUrl = originUrl
    ? `${originUrl}/kiosk?table=${encodeURIComponent(qrPosterLabel.trim() || 'Counter')}`
    : '';

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FFF8F6]">
      <AppNav shopName={settings.shopName} />

      <PinGate title="Admin Control Panel" requirePin={settings.requirePin} requiredRole="owner">
        <div className="no-print mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
          {/* Header & Tabs */}
          <div className="flex flex-col gap-3 rounded-3xl border border-[#F1D8D6] bg-white p-4 shadow-xs sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <LayoutDashboard className="h-5 w-5 shrink-0 text-[#C30B12]" />
                  <h1 className="truncate font-display text-lg font-bold text-[#1B1112] sm:text-2xl">
                    {settings.shopName} &bull; {lang === 'ta' ? 'நிர்வாகப் பலகை' : 'Master Admin'}
                  </h1>
                </div>
                <p className="mt-0.5 text-xs text-[#6B4C4E]">
                  {lang === 'ta'
                    ? 'விற்பனை, Z-அறிக்கை, மெனு, கடன் கணக்குகள், விளம்பரம் & அமைப்புகள்.'
                    : 'Website, Counter Tablet, Billing POS, Expenses, Suppliers & Marketing.'}
                </p>
              </div>
              {settings.requirePin ? (
                <button
                  onClick={() => {
                    void logoutStaffSession().then(() => window.location.reload());
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-xl border border-[#ECCACA] bg-white px-3 py-2 text-xs font-bold text-[#C30B12] hover:bg-[#FFF1EE] lg:hidden"
                  title="Lock staff session"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {lang === 'ta' ? 'பூட்டு' : 'Lock'}
                </button>
              ) : null}
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SyncStatusPill compact />
              <div className="flex w-full flex-wrap gap-1 rounded-2xl bg-[#FFF1EE] p-1 lg:w-auto">
                {(
                  [
                    ['overview', lang === 'ta' ? 'சுருக்கம் & Z-அறிக்கை' : 'Overview & Z-Report', BarChart3],
                    ['menu', lang === 'ta' ? `மெனு (${menu.length})` : `Menu (${menu.length})`, UtensilsCrossed],
                    ['orders', lang === 'ta' ? `பில்கள் (${filteredOrders.length})` : `Bills (${filteredOrders.length})`, ReceiptText],
                    ['marketing', lang === 'ta' ? `சலுகை & கடன் (${customers.length})` : `Promos & Loyalty (${customers.length})`, Users],
                    ['settings', lang === 'ta' ? 'அமைப்புகள் & QR' : 'Settings & QR', Settings],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition sm:px-3 sm:py-2 ${
                      tab === id
                        ? 'bg-[#C30B12] text-white'
                        : 'text-[#5C3A3D] hover:text-[#1B1112]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {label}
                  </button>
                ))}
              </div>

              {settings.requirePin ? (
                <button
                  onClick={() => {
                    void logoutStaffSession().then(() => window.location.reload());
                  }}
                  className="hidden shrink-0 items-center gap-1 rounded-xl border border-[#ECCACA] bg-white px-3 py-2 text-xs font-bold text-[#C30B12] hover:bg-[#FFF1EE] lg:flex"
                  title="Lock staff session"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {lang === 'ta' ? 'பூட்டு' : 'Lock'}
                </button>
              ) : null}
            </div>
          </div>

          {/* Date Range Bar */}
          {!loading && (tab === 'overview' || tab === 'orders') ? (
            <div className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-[#F1D8D6] bg-white px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 shrink-0 text-xs font-bold uppercase text-[#6B4C4E]">
                  {lang === 'ta' ? 'காலம்:' : 'Period:'}
                </span>
                {(
                  [
                    ['today', lang === 'ta' ? 'இன்று' : 'Today'],
                    ['yesterday', lang === 'ta' ? 'நேற்று' : 'Yesterday'],
                    ['7d', lang === 'ta' ? '7 நாட்கள்' : 'Last 7 Days'],
                    ['all', lang === 'ta' ? 'அனைத்தும்' : 'All Time'],
                    ['custom', lang === 'ta' ? 'தேதி தேர்வு' : 'Custom'],
                  ] as const
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    onClick={() => setDatePreset(preset)}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition sm:px-3 ${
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
                    Expenses, Khata &amp; Discounts
                  </div>
                  <div className="mt-2 space-y-1 text-xs font-semibold text-[#1B1112]">
                    <div className="flex justify-between">
                      <span>Petty Expenses</span>
                      <span className="font-mono text-[#C30B12]">
                        -{formatINR(analytics.totalExpenses)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Supplier Balance Due</span>
                      <span className="font-mono text-amber-800">
                        {formatINR(analytics.supplierPending)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Discounts ({analytics.cancelledCount} cancelled)</span>
                      <span className="font-mono">{formatINR(analytics.totalDiscounts)}</span>
                    </div>
                  </div>
                </div>
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#916E71]">
                    Swiggy/Zomato Net &amp; Unpaid
                  </div>
                  <div className="mt-2 space-y-1 text-xs font-semibold text-[#1B1112]">
                    <div className="flex justify-between">
                      <span>Agg. Net ({analytics.aggregatorCount})</span>
                      <span className="font-mono text-emerald-800">
                        {formatINR(analytics.aggregatorNet)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Unpaid Bills</span>
                      <span className="font-mono text-[#C30B12]">
                        {formatINR(analytics.unpaidTotal)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#6B4C4E]">
                      {customers.length} loyalty guests
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                {/* Z-Report + Petty Cash Expenses */}
                <div className="space-y-6 lg:col-span-6">
                  <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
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

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-bold text-[#6B4C4E]">Shift Window</label>
                        <select
                          value={shiftFilter}
                          onChange={(e) =>
                            setShiftFilter(e.target.value as 'all' | 'morning' | 'evening')
                          }
                          className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-bold"
                        >
                          <option value="all">Full Day (All Shifts)</option>
                          <option value="morning">Morning Shift (6 AM–2 PM)</option>
                          <option value="evening">Evening Shift (2 PM–11 PM)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-[#6B4C4E]">Cashier Name</label>
                        <input
                          type="text"
                          value={shiftCashier}
                          onChange={(e) => setShiftCashier(e.target.value)}
                          placeholder="e.g. Murugan"
                          className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-semibold"
                        />
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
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

                    {/* Milk / Tea Yield Tracker + Save Z-Report */}
                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-[#F1D8D6] bg-white p-3">
                      <div>
                        <label className="text-[11px] font-bold text-[#6B4C4E]">
                          Milk Used (Litres)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={milkLitres}
                          onChange={(e) => setMilkLitres(e.target.value)}
                          placeholder="e.g. 20"
                          className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-1.5 font-mono text-xs font-bold"
                        />
                      </div>
                      <div className="flex flex-col justify-center">
                        <div className="text-[11px] font-bold text-[#6B4C4E]">
                          Tea/Coffee Yield ({analytics.teaCupsSold} cups)
                        </div>
                        <div className="font-mono text-sm font-extrabold text-[#C30B12]">
                          {Number(milkLitres) > 0
                            ? `${(analytics.teaCupsSold / Number(milkLitres)).toFixed(1)} cups / L`
                            : 'Enter milk L to check'}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void saveClosingZReport()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#C30B12] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
                      >
                        <Save className="h-3.5 w-3.5 text-[#FAC50F]" />
                        Save Closing Shift Z-Report
                      </button>
                    </div>

                    {zReports.length > 0 ? (
                      <div className="mt-4 space-y-1.5 border-t border-[#F1D8D6] pt-3">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B4C4E]">
                          Saved Shift Closings
                        </div>
                        <div className="max-h-40 space-y-1.5 overflow-y-auto">
                          {zReports.slice(0, 8).map((zr) => {
                            const varianceVal = zr.variance ?? 0;
                            return (
                            <div
                              key={zr.id}
                              className="flex items-center justify-between rounded-xl bg-[#FFF8F6] px-3 py-2 text-[11px]"
                            >
                              <div>
                                <span className="font-bold uppercase text-[#1B1112]">
                                  {zr.shiftFilter}
                                </span>{' '}
                                &bull; {zr.cashierName || 'Counter'} &bull;{' '}
                                <span className="text-[#6B4C4E]">
                                  {formatDateTime(zr.createdAt)}
                                </span>
                                {zr.morningMilkLitres ? (
                                  <span className="ml-1.5 font-semibold text-[#8F2800]">
                                    ({zr.cupsSold ?? 0} cups / {zr.morningMilkLitres}L)
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-[#1B1112]">
                                  {formatINR(zr.actualCash ?? zr.expectedCash)}
                                </span>
                                <span
                                  className={`font-mono font-bold ${
                                    Math.abs(varianceVal) < 1
                                      ? 'text-emerald-700'
                                      : 'text-rose-700'
                                  }`}
                                >
                                  ({varianceVal >= 0 ? '+' : ''}
                                  {formatINR(varianceVal)})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void deleteSavedZReport(zr.id)}
                                  className="text-stone-400 hover:text-rose-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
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
                        className="col-span-12 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-semibold sm:col-span-5"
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
                        className="col-span-8 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs sm:col-span-4"
                      />
                      <input
                        type="number"
                        min={1}
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        placeholder="₹"
                        className="col-span-4 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 font-mono text-xs font-bold sm:col-span-3"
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

                  {/* Suppliers & Stock-In Credit Ledger */}
                  <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Truck className="h-5 w-5 text-[#C30B12]" />
                        <h2 className="font-display text-lg font-bold text-[#1B1112]">
                          Suppliers &amp; Stock Khata
                        </h2>
                      </div>
                      <span className="rounded-full bg-[#FFF7E8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#8F2800]">
                        Due: {formatINR(analytics.supplierPending)}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={supVendor}
                        onChange={(e) => setSupVendor(e.target.value)}
                        placeholder="Vendor (e.g. Aavin / Bakery)"
                        className="col-span-6 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs"
                      />
                      <select
                        value={supCategory}
                        onChange={(e) => setSupCategory(e.target.value)}
                        className="col-span-6 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs font-semibold"
                      >
                        <option>Milk &amp; Dairy</option>
                        <option>Bakery &amp; Buns</option>
                        <option>Samosa &amp; Snacks</option>
                        <option>Commercial Gas</option>
                        <option>Tea Powder &amp; Sugar</option>
                      </select>
                      <input
                        type="text"
                        value={supQty}
                        onChange={(e) => setSupQty(e.target.value)}
                        placeholder="Qty (e.g. 20L Milk)"
                        className="col-span-4 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        value={supTotal}
                        onChange={(e) => setSupTotal(e.target.value)}
                        placeholder="Bill ₹"
                        className="col-span-4 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 font-mono text-xs font-bold"
                      />
                      <input
                        type="number"
                        min={0}
                        value={supPaid}
                        onChange={(e) => setSupPaid(e.target.value)}
                        placeholder="Paid ₹"
                        className="col-span-4 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-2.5 py-2 font-mono text-xs font-bold"
                      />
                    </div>
                    <div className="mt-2.5 flex justify-end">
                      <button
                        onClick={() => void createSupplier()}
                        className="rounded-xl bg-[#C30B12] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                      >
                        + Log Supplier Bill
                      </button>
                    </div>

                    {suppliers.length > 0 ? (
                      <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto">
                        {suppliers.map((sup) => {
                          const balance = Math.max(0, sup.totalAmount - sup.paidAmount);
                          return (
                            <div
                              key={sup.id}
                              className="flex items-center justify-between rounded-xl bg-[#FFF8F6] px-3 py-2 text-xs"
                            >
                              <div>
                                <div className="font-bold text-[#1B1112]">
                                  {sup.vendorName} ({sup.quantityDesc})
                                </div>
                                <div className="text-[10px] text-[#6B4C4E]">
                                  Bill {formatINR(sup.totalAmount)} &bull; Paid{' '}
                                  {formatINR(sup.paidAmount)}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {balance > 0 ? (
                                  <button
                                    onClick={() => void paySupplier(sup.id, balance)}
                                    className="rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-200"
                                  >
                                    Pay {formatINR(balance)}
                                  </button>
                                ) : (
                                  <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                    Settled
                                  </span>
                                )}
                                <button
                                  onClick={() => void removeSupplier(sup.id)}
                                  className="text-stone-400 hover:text-rose-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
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

                  {analytics.topProfitItems.length > 0 ? (
                    <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                      <h2 className="font-display text-lg font-bold text-[#1B1112]">
                        Top Profit Makers (Revenue &minus; Cost Price)
                      </h2>
                      <div className="mt-3 space-y-2">
                        {analytics.topProfitItems.map((item) => (
                          <div
                            key={item.name}
                            className="flex items-center justify-between rounded-2xl bg-[#FFF8F6] px-4 py-2 text-xs"
                          >
                            <span className="font-bold text-[#1B1112]">
                              {item.name} ({item.qty} sold)
                            </span>
                            <span className="font-mono font-bold text-emerald-800">
                              +{formatINR(item.profit ?? 0)} margin
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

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
                      <span className="ml-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#6B4C4E]">
                        <Clock className="h-3 w-3" />
                        Hours:
                      </span>
                      <input
                        type="time"
                        value={settingsForm.sectionSchedules?.[menuSection]?.availableFrom ?? ''}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            sectionSchedules: {
                              ...(settingsForm.sectionSchedules ?? {}),
                              [menuSection]: {
                                ...(settingsForm.sectionSchedules?.[menuSection] ?? {}),
                                availableFrom: e.target.value,
                              },
                            },
                          })
                        }
                        className="rounded-lg border border-[#ECCACA] bg-white px-1.5 py-0.5 text-[11px]"
                        title="Section opening time (IST)"
                      />
                      <span className="text-[10px]">–</span>
                      <input
                        type="time"
                        value={settingsForm.sectionSchedules?.[menuSection]?.availableTo ?? ''}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            sectionSchedules: {
                              ...(settingsForm.sectionSchedules ?? {}),
                              [menuSection]: {
                                ...(settingsForm.sectionSchedules?.[menuSection] ?? {}),
                                availableTo: e.target.value,
                              },
                            },
                          })
                        }
                        className="rounded-lg border border-[#ECCACA] bg-white px-1.5 py-0.5 text-[11px]"
                        title="Section closing time (IST)"
                      />
                      <button
                        onClick={() =>
                          void saveSectionSchedule(
                            menuSection,
                            settingsForm.sectionSchedules?.[menuSection]?.availableFrom ?? '',
                            settingsForm.sectionSchedules?.[menuSection]?.availableTo ?? ''
                          )
                        }
                        className="rounded-lg bg-[#1B1112] px-2 py-1 text-[10px] font-bold text-white"
                      >
                        Set Hours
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

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => void resetDailyStock()}
                    className="flex items-center gap-1.5 rounded-xl border border-[#F7941D] bg-[#FFF7E8] px-3 py-2 text-xs font-bold text-[#8F2800] hover:bg-[#FFEBD2]"
                    title="Reset daily batch caps back to full"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reset Batch Stock
                  </button>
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

              <div className="min-w-0 w-full overflow-x-auto rounded-3xl border border-[#F1D8D6] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#FFF1EE] bg-[#FFF8F6] text-[11px] font-bold uppercase tracking-wider text-[#6B4C4E]">
                    <tr>
                      <th className="px-2.5 py-2.5 sm:px-4 sm:py-3">Item</th>
                      <th className="hidden px-2.5 py-2.5 md:table-cell sm:px-4 sm:py-3">Section</th>
                      <th className="px-2.5 py-2.5 sm:px-4 sm:py-3">Price</th>
                      <th className="px-2.5 py-2.5 sm:px-4 sm:py-3">Status</th>
                      <th className="hidden px-2.5 py-2.5 sm:table-cell sm:px-4 sm:py-3">Verification / Tags</th>
                      <th className="px-2.5 py-2.5 text-right sm:px-4 sm:py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F9E4E2]">
                    {filteredMenu.map((item) => (
                      <tr key={item.id} className="hover:bg-[#FFF8F6]/50">
                        <td className="px-2.5 py-2.5 sm:px-4 sm:py-3">
                          <div className="flex items-center gap-2">
                            <DietaryDot dietary={item.dietary} />
                            <div>
                              <span className="font-bold text-[#1B1112]">{item.name}</span>
                              <div className="text-[10px] text-[#916E71] md:hidden">{item.section}</div>
                              {item.nameTa ? (
                                <div className="text-[11px] text-[#6B4C4E]">{item.nameTa}</div>
                              ) : null}
                            </div>
                            {item.featured ? (
                              <Star className="h-3.5 w-3.5 shrink-0 fill-[#FAC50F] text-[#F7941D]" />
                            ) : null}
                          </div>
                        </td>
                        <td className="hidden px-2.5 py-2.5 text-[#5C3A3D] md:table-cell sm:px-4 sm:py-3">{item.section}</td>
                        <td className="px-2.5 py-2.5 font-mono font-bold text-[#C30B12] sm:px-4 sm:py-3">
                          <div>{formatINR(item.price)}</div>
                          {item.costPrice !== null && item.costPrice !== undefined ? (
                            <div className="text-[10px] font-normal text-emerald-700">
                              Cost {formatINR(item.costPrice)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-2.5 py-2.5 sm:px-4 sm:py-3">
                          <div className="flex flex-col items-start gap-1">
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
                            {item.dailyStock && item.dailyStock > 0 ? (
                              <span className="font-mono text-[10px] text-[#8F2800]">
                                Batch: {item.remainingStock ?? item.dailyStock}/{item.dailyStock}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="hidden px-2.5 py-2.5 sm:table-cell sm:px-4 sm:py-3">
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

              <div className="min-w-0 w-full overflow-x-auto rounded-3xl border border-[#F1D8D6] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#FFF1EE] bg-[#FFF8F6] text-[11px] font-bold uppercase tracking-wider text-[#6B4C4E]">
                    <tr>
                      <th className="px-2.5 py-2.5 sm:px-4 sm:py-3">Token &amp; Date</th>
                      <th className="hidden px-2.5 py-2.5 sm:table-cell sm:px-4 sm:py-3">Guest / Source</th>
                      <th className="hidden px-2.5 py-2.5 md:table-cell sm:px-4 sm:py-3">Items &amp; Notes</th>
                      <th className="px-2.5 py-2.5 sm:px-4 sm:py-3">Total</th>
                      <th className="hidden px-2.5 py-2.5 sm:table-cell sm:px-4 sm:py-3">Status</th>
                      <th className="px-2.5 py-2.5 text-right sm:px-4 sm:py-3">Bill</th>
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
                          <td className="px-2.5 py-2.5 sm:px-4 sm:py-3">
                            <div className="font-mono font-bold text-[#1B1112]">
                              #{o.tokenNumber} &bull; {o.id}
                            </div>
                            <div className="text-[11px] text-[#916E71]">
                              {formatDateTime(o.createdAt)}
                            </div>
                            <div className="mt-0.5 text-[10px] font-semibold text-[#5C3A3D] sm:hidden">
                              {o.customerName} &bull; {o.status}
                            </div>
                          </td>
                          <td className="hidden px-2.5 py-2.5 sm:table-cell sm:px-4 sm:py-3">
                            <div className="font-semibold text-[#1B1112]">
                              {o.customerName}
                              {o.tableLabel ? ` (${o.tableLabel})` : ''}
                            </div>
                            <div className="text-[11px] uppercase text-[#916E71]">
                              {o.source} &bull; {o.orderType}
                              {o.promoCode ? ` • ${o.promoCode}` : ''}
                            </div>
                          </td>
                          <td className="hidden max-w-xs px-2.5 py-2.5 md:table-cell sm:px-4 sm:py-3">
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
                          <td className="px-2.5 py-2.5 font-mono font-bold text-[#C30B12] sm:px-4 sm:py-3">
                            <div>{formatINR(o.total)}</div>
                            <div className="text-[10px] font-semibold uppercase text-[#6B4C4E]">
                              {o.paymentStatus === 'paid'
                                ? `Paid (${o.paymentMethod || 'cash'})`
                                : 'Unpaid'}
                            </div>
                          </td>
                          <td className="hidden px-2.5 py-2.5 sm:table-cell sm:px-4 sm:py-3">
                            <span className="rounded-full bg-[#FFF1EE] px-2.5 py-1 text-[10px] font-bold uppercase text-[#C30B12]">
                              {o.status}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-right sm:px-4 sm:py-3">
                            <button
                              onClick={() => setReceiptOrder(o)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#ECCACA] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#1B1112] hover:bg-[#FFF8F6] sm:px-3"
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

          {/* MARKETING, PROMO CODES, COMBOS, KHATA & FEEDBACK TAB */}
          {!loading && tab === 'marketing' ? (
            <div className="mt-6 space-y-6">
              {/* Monthly Office / Shop Khata Accounts */}
              <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#1B1112]">
                      Monthly Khata Accounts (Office &amp; Regular Credit)
                    </h2>
                    <p className="text-xs text-[#6B4C4E]">
                      Nearby offices &amp; regulars who settle bills weekly or monthly via UPI/WhatsApp.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#FFF7E8] px-3 py-1 font-mono text-xs font-extrabold text-[#C30B12]">
                    Total Receivable:{' '}
                    {formatINR(
                      customers.reduce((s, c) => s + (c.khataBalance ?? 0), 0)
                    )}
                  </span>
                </div>

                {customers.filter((c) => (c.khataBalance ?? 0) > 0).length === 0 ? (
                  <p className="mt-3 text-xs text-[#6B4C4E]">
                    No pending Khata balances right now. Select &ldquo;Monthly Khata Tab&rdquo; in
                    POS billing to put a regular guest on credit.
                  </p>
                ) : (
                  <div className="mt-4 space-y-2">
                    {customers
                      .filter((c) => (c.khataBalance ?? 0) > 0)
                      .map((c) => {
                        const bal = c.khataBalance ?? 0;
                        const waDigits = normalizeWhatsappDigits(c.phone);
                        const upiLink = settings.upiId
                          ? buildUpiUri({
                              upiId: settings.upiId,
                              shopName: settings.shopName,
                              amount: bal,
                              orderId: `KHATA-${c.phone.slice(-4)}`,
                            })
                          : '';
                        const waStatement = `Vanakkam ${c.name}! Your Monthly Khata Tab balance at ${settings.shopName}, Pammal is *₹${bal}*.${
                          settings.upiId ? ` Pay via UPI ID: *${settings.upiId}*` : ''
                        }${upiLink ? `\nUPI Link: ${upiLink}` : ''}\nThank you!`;
                        return (
                          <div
                            key={c.phone}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F1D8D6] bg-[#FFF8F6] p-3.5 text-xs"
                          >
                            <div>
                              <div className="font-bold text-[#1B1112]">
                                {c.name} &bull; <span className="font-mono">{c.phone}</span>
                              </div>
                              <div className="mt-0.5 font-mono text-sm font-extrabold text-[#C30B12]">
                                Due: {formatINR(bal)}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                                  waStatement
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp Bill
                              </a>
                              <input
                                type="number"
                                min={1}
                                value={khataPayAmounts[c.phone] ?? String(bal)}
                                onChange={(e) =>
                                  setKhataPayAmounts((prev) => ({
                                    ...prev,
                                    [c.phone]: e.target.value,
                                  }))
                                }
                                className="w-24 rounded-xl border border-[#ECCACA] bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => void settleKhata(c)}
                                className="rounded-xl bg-[#C30B12] px-3 py-1.5 font-bold text-white hover:bg-[#9B080E]"
                              >
                                Record Paid
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Combo Bundles Builder */}
              <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                <h2 className="font-display text-xl font-bold text-[#1B1112]">
                  Combo Bundles Builder
                </h2>
                <p className="mt-0.5 text-xs text-[#6B4C4E]">
                  Publish bundled chai + snack offers to the public Website &amp; Counter Kiosk.
                </p>

                <div className="mt-3 grid gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={comboName}
                    onChange={(e) => setComboName(e.target.value)}
                    placeholder="Combo Name (e.g. Evening Chai + Vada Pav)"
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-semibold sm:col-span-4"
                  />
                  <input
                    type="text"
                    value={comboNameTa}
                    onChange={(e) => setComboNameTa(e.target.value)}
                    placeholder="Tamil Name (optional)"
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs sm:col-span-3"
                  />
                  <input
                    type="number"
                    min={1}
                    value={comboPrice}
                    onChange={(e) => setComboPrice(e.target.value)}
                    placeholder="Bundle ₹"
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-xs font-bold sm:col-span-2"
                  />
                  <select
                    value={comboPickId}
                    onChange={(e) => {
                      const picked = menu.find((m) => m.id === e.target.value);
                      setComboPickId('');
                      if (!picked) return;
                      setComboDraftItems((prev) => {
                        const existing = prev.find((i) => i.menuItemId === picked.id);
                        if (existing) {
                          return prev.map((i) =>
                            i.menuItemId === picked.id ? { ...i, qty: i.qty + 1 } : i
                          );
                        }
                        return [
                          ...prev,
                          { menuItemId: picked.id, name: picked.name, price: picked.price, qty: 1 },
                        ];
                      });
                    }}
                    className="rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-semibold sm:col-span-3"
                  >
                    <option value="">+ Add item to combo...</option>
                    {menu
                      .filter((m) => m.available)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} (₹{m.price})
                        </option>
                      ))}
                  </select>
                </div>

                {comboDraftItems.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFF8F6] p-3 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {comboDraftItems.map((ci) => (
                        <span
                          key={ci.menuItemId}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFEBD2] px-2.5 py-1 font-bold text-[#5C1A00]"
                        >
                          {ci.qty}x {ci.name}
                          <button
                            type="button"
                            onClick={() =>
                              setComboDraftItems((prev) =>
                                prev.filter((x) => x.menuItemId !== ci.menuItemId)
                              )
                            }
                            className="text-rose-700"
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void createComboBundle()}
                      className="rounded-xl bg-[#C30B12] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                    >
                      Save Combo Bundle
                    </button>
                  </div>
                ) : null}

                {combos.length > 0 ? (
                  <div className="mt-3 space-y-1.5">
                    {combos.map((cb) => (
                      <div
                        key={cb.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFF8F6] px-3.5 py-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-[#1B1112]">{cb.name}</span>
                          <span className="ml-2 text-[#6B4C4E]">{cb.description}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#C30B12]">
                            {formatINR(cb.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void toggleComboBundle(cb)}
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              cb.active
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {cb.active ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeComboBundle(cb.id)}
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

              {/* Private Customer Feedback (1-3 Star Review Gate) */}
              {feedbacks.length > 0 ? (
                <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6">
                  <div className="flex items-center gap-2">
                    <Star className="h-5 w-5 text-[#F7941D]" />
                    <h2 className="font-display text-xl font-bold text-[#1B1112]">
                      Private Customer Feedback Inbox (1&ndash;3&#9733; Gate)
                    </h2>
                  </div>
                  <div className="mt-3 space-y-2">
                    {feedbacks.map((fb) => (
                      <div
                        key={fb.id}
                        className="rounded-2xl border border-[#F1D8D6] bg-[#FFF8F6] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#1B1112]">
                            {'★'.repeat(fb.rating)} &bull; Token #{fb.tokenNumber ?? '-'} &bull;{' '}
                            {fb.customerName} {fb.customerPhone ? `(${fb.customerPhone})` : ''}
                          </span>
                          <span className="text-[11px] text-[#6B4C4E]">
                            {formatDateTime(fb.createdAt)}
                          </span>
                        </div>
                        {fb.comment ? (
                          <p className="mt-1 text-[#5C3A3D]">{fb.comment}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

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

                {/* 1-Click Chennai / Pammal Campaign Presets */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-[#6B4C4E]">Chennai Presets:</span>
                  {[
                    { code: 'RAINYCHAI', type: 'flat' as const, val: 10, min: 60 },
                    { code: 'PAMMAL10', type: 'percent' as const, val: 10, min: 100 },
                    { code: 'EVENINGCHAAT', type: 'flat' as const, val: 15, min: 120 },
                    { code: 'COMEBACK15', type: 'percent' as const, val: 15, min: 150 },
                  ].map((preset) => (
                    <button
                      key={preset.code}
                      type="button"
                      onClick={() => {
                        setPromoCodeInput(preset.code);
                        setPromoType(preset.type);
                        setPromoValue(String(preset.val));
                        setPromoMinOrder(String(preset.min));
                      }}
                      className="rounded-lg border border-[#F7941D]/50 bg-[#FFF7E8] px-2.5 py-1 font-mono font-bold text-[#8F2800] hover:bg-[#FFEBD2]"
                    >
                      + {preset.code}
                    </button>
                  ))}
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

              {/* Customer Loyalty List & WhatsApp Segments */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#F1D8D6] bg-white p-5">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#1B1112]">
                      Customer Loyalty &amp; WhatsApp Segments
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(
                        [
                          ['all', 'All Guests'],
                          ['regulars', 'Chai Regulars (5+)'],
                          ['freereward', 'Free Chai Ready (10+)'],
                          ['lapsed', 'Win-Back (14+ Days)'],
                        ] as const
                      ).map(([seg, label]) => (
                        <button
                          key={seg}
                          onClick={() => setCustomerSegment(seg)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                            customerSegment === seg
                              ? 'bg-[#C30B12] text-white'
                              : 'bg-[#FFF8F6] text-[#5C3A3D] hover:bg-[#FFF1EE]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={exportCustomersCsv}
                    className="flex items-center gap-1.5 rounded-xl bg-[#C30B12] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
                  >
                    <Download className="h-4 w-4" />
                    Export Segment CSV ({segmentedCustomers.length})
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
                        <th className="px-4 py-3 text-right">WhatsApp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F9E4E2]">
                      {segmentedCustomers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-[#6B4C4E]">
                            No loyalty numbers match this segment yet.
                          </td>
                        </tr>
                      ) : (
                        segmentedCustomers.map((c) => {
                          const waNum = normalizeWhatsappDigits(c.phone);
                          const msg =
                            customerSegment === 'freereward'
                              ? `Vanakkam ${c.name}! Your FREE 10th Chai reward at ${settings.shopName} (Pozhichalur Main Rd, Pammal) is ready to claim today!`
                              : `Vanakkam ${c.name}! Hot Masala Chai & Mumbai Chaats await at ${settings.shopName}, Pammal. Use code PAMMAL10 for 10% off today!`;
                          return (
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
                              <td className="px-4 py-3 text-right">
                                <a
                                  href={`https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-200"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  Message
                                </a>
                              </td>
                            </tr>
                          );
                        })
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
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      WhatsApp &amp; Phone Number
                    </label>
                    <input
                      type="text"
                      value={settingsForm.whatsappNumber}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          whatsappNumber: e.target.value,
                          phone: e.target.value,
                        })
                      }
                      placeholder="+91 99588 24308"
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
                    <label className="text-xs font-bold text-[#6B4C4E]">Pammal Shop Address</label>
                    <textarea
                      rows={2}
                      value={settingsForm.address}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, address: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-xs outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label className="text-xs font-bold text-[#6B4C4E]">Landmark</label>
                      <input
                        type="text"
                        value={settingsForm.landmark ?? ''}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, landmark: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-xs outline-none focus:border-[#C30B12]"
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
                        className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-xs outline-none focus:border-[#C30B12]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">UPI ID (Dynamic QR)</label>
                    <input
                      type="text"
                      value={settingsForm.upiId}
                      onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      FSSAI Lic No. (Optional)
                    </label>
                    <input
                      type="text"
                      value={settingsForm.fssaiNumber ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, fssaiNumber: e.target.value })
                      }
                      placeholder="14-digit FSSAI"
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 font-mono text-xs outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      Swiggy/Zomato Comm. (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={settingsForm.aggregatorCommissionPct ?? 24}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          aggregatorCommissionPct: Number(e.target.value) || 0,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 font-mono text-sm outline-none focus:border-[#C30B12]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      Google Maps Directions URL
                    </label>
                    <input
                      type="url"
                      value={settingsForm.googleMapsUrl ?? ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, googleMapsUrl: e.target.value })
                      }
                      placeholder="https://maps.google.com/?q=..."
                      className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-xs outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#6B4C4E]">
                      Google Review URL (QR on Bills &amp; /track)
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
                </div>

                {/* Parcel Charge & Thermal Printer Settings */}
                <div className="grid gap-4 rounded-2xl border border-[#F1D8D6] bg-[#FFF8F6] p-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="flex items-center justify-between text-xs font-bold text-[#1B1112]">
                      <span>Parcel / Takeaway Packing Fee</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settingsForm.parcelChargeEnabled)}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            parcelChargeEnabled: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#C30B12]"
                      />
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsForm.parcelChargePerOrder ?? 10}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          parcelChargePerOrder: Number(e.target.value) || 0,
                        })
                      }
                      placeholder="₹ per Takeaway order"
                      className="w-full rounded-xl border border-[#ECCACA] bg-white px-3 py-2 font-mono text-xs font-bold"
                    />
                    <label className="flex items-center justify-between pt-1 text-xs font-semibold text-[#5C3A3D]">
                      <span>Include Tamil Footer on Receipts</span>
                      <input
                        type="checkbox"
                        checked={settingsForm.tamilReceipts ?? true}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, tamilReceipts: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#C30B12]"
                      />
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#1B1112]">Thermal Printer Setup</div>
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={settingsForm.paperWidth ?? '58mm'}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            paperWidth: e.target.value as '58mm' | '80mm',
                          })
                        }
                        className="rounded-xl border border-[#ECCACA] bg-white px-2.5 py-2 text-xs font-bold"
                      >
                        <option value="58mm">58mm Roll</option>
                        <option value="80mm">80mm Roll</option>
                      </select>
                      <select
                        value={settingsForm.receiptCopies ?? 1}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            receiptCopies: Number(e.target.value) === 2 ? 2 : 1,
                          })
                        }
                        className="rounded-xl border border-[#ECCACA] bg-white px-2.5 py-2 text-xs font-bold"
                      >
                        <option value={1}>1 Copy</option>
                        <option value={2}>2 Copies</option>
                      </select>
                      <select
                        value={settingsForm.printerMode ?? 'browser'}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            printerMode: e.target.value as 'browser' | 'webserial_58mm',
                          })
                        }
                        className="rounded-xl border border-[#ECCACA] bg-white px-2.5 py-2 text-xs font-bold"
                      >
                        <option value="browser">Browser Print</option>
                        <option value="webserial_58mm">Direct USB 58mm</option>
                      </select>
                    </div>
                    <label className="flex items-center justify-between pt-1 text-xs font-semibold text-[#5C3A3D]">
                      <span>Auto-Open KOT on Kiosk Order</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settingsForm.autoPrintKotOnKioskOrder)}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            autoPrintKotOnKioskOrder: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#C30B12]"
                      />
                    </label>
                  </div>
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
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#6B4C4E]">
                        Announcement Script ({'{token}'}, {'{orderId}'}, {'{customerName}'})
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsForm({
                            ...settingsForm,
                            voiceLocale: 'ta-IN',
                            voiceTemplate:
                              'டோக்கன் {token} {customerName} அவர்களுக்கு ரெடி! கவுண்டரில் வாங்கிக்கொள்ளுங்கள். நன்றி!',
                          })
                        }
                        className="text-[11px] font-bold text-[#C30B12] underline"
                      >
                        Use Tamil Preset
                      </button>
                    </div>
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

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-bold text-[#6B4C4E]">
                        Cashier Staff PIN (POS)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value)}
                        placeholder="Keep current (def 1234)"
                        className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs outline-none focus:border-[#C30B12]"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-[#6B4C4E]">
                        Owner Admin PIN (Admin)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        value={newOwnerPin}
                        onChange={(e) => setNewOwnerPin(e.target.value)}
                        placeholder="Keep current (def 4321)"
                        className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs outline-none focus:border-[#C30B12]"
                      />
                    </div>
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

      {/* Dedicated Print-Only Output for Z-Report & QR Poster (suppressed when Receipt modal open) */}
      {!receiptOrder ? (
      <div className="print-only-receipt hidden" data-paper={settings.paperWidth ?? '58mm'}>
        {printArtifact === 'zreport' ? (
          <div className="space-y-2 font-mono text-[11px] leading-relaxed">
            <div className="text-center">
              <div className="text-base font-bold">{settings.shopName}</div>
              <div className="font-bold">SHIFT CLOSING Z-REPORT</div>
              <div className="text-[10px]">
                Period: {datePreset.toUpperCase()} &bull; Shift: {shiftFilter.toUpperCase()}
              </div>
              {shiftCashier ? (
                <div className="text-[10px]">Cashier: {shiftCashier}</div>
              ) : null}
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
      ) : null}

      {/* Add / Edit Menu Item Modal */}
      {editingItem ? (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Item Name (EN)</label>
                  <input
                    type="text"
                    value={editingItem.name ?? ''}
                    onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-sm outline-none focus:border-[#C30B12]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Tamil Name (தமிழ்)</label>
                  <input
                    type="text"
                    value={editingItem.nameTa ?? ''}
                    onChange={(e) => setEditingItem({ ...editingItem, nameTa: e.target.value })}
                    placeholder="e.g. மசாலா டீ"
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-sm outline-none focus:border-[#C30B12]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Selling Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingItem.price ?? 0}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })
                    }
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-sm font-bold outline-none focus:border-[#C30B12]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Cost Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingItem.costPrice ?? ''}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        costPrice: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-sm outline-none focus:border-[#C30B12]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6B4C4E]">Daily Batch Cap</label>
                  <input
                    type="number"
                    min={0}
                    value={editingItem.dailyStock ?? ''}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        dailyStock: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    placeholder="Unlimited"
                    className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 font-mono text-sm outline-none focus:border-[#C30B12]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#6B4C4E]">Section</label>
                <input
                  type="text"
                  list="spice-sections"
                  value={editingItem.section ?? ''}
                  onChange={(e) => setEditingItem({ ...editingItem, section: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-sm outline-none focus:border-[#C30B12]"
                />
                <datalist id="spice-sections">
                  {sections.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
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

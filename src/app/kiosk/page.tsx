'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Coffee,
  Gift,
  Lock,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppNav } from '@/components/AppNav';
import { DietaryDot } from '@/components/DietaryDot';
import { LanguageToggle } from '@/components/LanguageToggle';
import { buildUpiUri, QrCodeBox } from '@/components/QrCodeBox';
import { SyncStatusPill } from '@/components/SyncStatusPill';
import {
  broadcastSync,
  formatDateTime,
  formatINR,
  subscribeOrdersStream,
  subscribeSync,
  type PublicShopSettings,
} from '@/lib/client-api';
import {
  getDietaryLabel,
  getMenuName,
  getNoteLabel,
  getSectionName,
  isSectionOpenNow,
  normalizeWhatsappDigits,
  useAppLanguage,
} from '@/lib/i18n';
import {
  DEFAULT_SETTINGS,
  getQuickNoteChips,
  isBeverageSection,
  SECTION_ORDER,
} from '@/lib/menu-seed';
import {
  checkLoyaltyOfflineSafe,
  createOrderOfflineAware,
  loadCombosOfflineSafe,
  loadMenuOfflineSafe,
  loadOrdersOfflineSafe,
  loadSettingsOfflineSafe,
  verifyPromoOfflineSafe,
} from '@/lib/offline-store';
import type {
  ComboBundle,
  CustomerLoyalty,
  DietaryType,
  MenuItem,
  Order,
  OrderItem,
  OrderType,
} from '@/lib/types';
import { announceOrderReady, unlockAudio } from '@/lib/voice';

interface CartLine extends OrderItem {
  lineKey: string;
}

function subscribeNoop() {
  return () => {};
}

function getTableParamSnapshot(): string {
  if (typeof window === 'undefined') return '';
  const raw = new URLSearchParams(window.location.search).get('table');
  if (!raw) return '';
  const clean = raw.trim();
  return clean ? (clean.toLowerCase().startsWith('table') ? clean : `Table ${clean}`) : '';
}

function getEmptySnapshot(): string {
  return '';
}

function getLockedParamSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('locked') === '1';
}

function getFalseSnapshot(): boolean {
  return false;
}

export default function KioskPage() {
  const tableLabel = useSyncExternalStore(
    subscribeNoop,
    getTableParamSnapshot,
    getEmptySnapshot
  );
  const urlLocked = useSyncExternalStore(
    subscribeNoop,
    getLockedParamSnapshot,
    getFalseSnapshot
  );

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [combos, setCombos] = useState<ComboBundle[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [lang] = useAppLanguage();

  const [kioskLockedStored, setKioskLockedStored] = useState(false);
  const kioskLocked = urlLocked || kioskLockedStored;

  function setAndPersistKioskLock(next: boolean) {
    setKioskLockedStored(next);
    if (typeof window !== 'undefined') {
      try {
        if (next) {
          window.localStorage.setItem('sk_kiosk_locked', 'true');
        } else {
          window.localStorage.removeItem('sk_kiosk_locked');
        }
      } catch {
        // Ignore storage errors
      }
    }
  }
  const [holdProgress, setHoldProgress] = useState(0);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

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
  const [customerPhone, setCustomerPhone] = useState('');
  const [loyaltyStatus, setLoyaltyStatus] = useState<{
    found: boolean;
    visits: number;
    freeChaiAvailable: boolean;
    stamps: number;
  } | null>(null);
  const [applyLoyaltyReward, setApplyLoyaltyReward] = useState(false);

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discount: number;
  } | null>(null);
  const [promoMsg, setPromoMsg] = useState('');
  const [selectedComboIds, setSelectedComboIds] = useState<string[]>([]);

  const [orderType, setOrderType] = useState<OrderType>('dine-in');
  const [orderNote, setOrderNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [placedLoyalty, setPlacedLoyalty] = useState<CustomerLoyalty | null>(null);
  const [claimingUpi, setClaimingUpi] = useState(false);
  const [confirmCountdown, setConfirmCountdown] = useState(10);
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
        settings.voiceRate,
        settings.voiceLocale
      );
      setReadyPopupOrder({ order, spokenText });
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      popupTimerRef.current = setTimeout(() => {
        setReadyPopupOrder(null);
      }, 18000);
    },
    [
      settings.voiceEnabled,
      settings.voiceLocale,
      settings.voiceRate,
      settings.voiceTemplate,
    ]
  );

  const applyLatestOrders = useCallback(
    (latest: Order[]) => {
      setOrders(latest);

      if (announcedMapRef.current === null) {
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
    },
    [triggerReadyAlert]
  );

  const loadOrders = useCallback(async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (inFlightPollRef.current) return;
    inFlightPollRef.current = true;
    const mySeq = ++pollSeqRef.current;
    try {
      const latest = await loadOrdersOfflineSafe(120, 'active');
      if (mySeq !== pollSeqRef.current) return;
      applyLatestOrders(latest);
    } catch {
      // Silent retry on next poll
    } finally {
      inFlightPollRef.current = false;
    }
  }, [applyLatestOrders]);

  const loadStaticData = useCallback(async () => {
    try {
      const [menuRes, settingsRes, combosRes] = await Promise.all([
        loadMenuOfflineSafe(),
        loadSettingsOfflineSafe(),
        loadCombosOfflineSafe(),
      ]);
      setMenu(menuRes);
      setSettings(settingsRes);
      setCombos(combosRes.filter((c) => c.active));
    } catch {
      // Keep existing state if transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      try {
        if (window.localStorage.getItem('sk_kiosk_locked') === 'true') {
          setKioskLockedStored(true);
        }
      } catch {
        // Ignore
      }
      void loadStaticData();
      void loadOrders();
    }, 0);

    // Real-time SSE stream + gentle 8s safety poll fallback
    const unsubscribeStream = subscribeOrdersStream((streamed) => {
      pollSeqRef.current += 1;
      applyLatestOrders(streamed);
    });

    const interval = setInterval(() => {
      void loadOrders();
    }, 8000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadOrders();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const unsubscribe = subscribeSync((reason) => {
      if (reason === 'orders') void loadOrders();
      if (reason === 'menu' || reason === 'settings') void loadStaticData();
    });

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribeStream();
      unsubscribe();
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
      void wakeLockRef.current?.release().catch(() => {});
    };
  }, [applyLatestOrders, loadOrders, loadStaticData]);

  // Check loyalty eligibility when 10 digits entered
  useEffect(() => {
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      const t = setTimeout(() => {
        setLoyaltyStatus(null);
        setApplyLoyaltyReward(false);
      }, 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    const t = setTimeout(() => {
      void checkLoyaltyOfflineSafe(digits).then((res) => {
        if (!cancelled) {
          setLoyaltyStatus(res);
          if (!res.freeChaiAvailable) setApplyLoyaltyReward(false);
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [customerPhone]);

  // Close Customization Modal on Escape key
  useEffect(() => {
    if (!customizingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCustomizingItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [customizingItem]);
  useEffect(() => {
    let active = true;
    async function syncWakeLock() {
      if (kioskLocked && 'wakeLock' in navigator) {
        try {
          const lock = await (
            navigator as Navigator & {
              wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
            }
          ).wakeLock.request('screen');
          if (active) {
            wakeLockRef.current = lock;
          } else {
            await lock.release();
          }
        } catch {
          // Optional
        }
      } else if (!kioskLocked && wakeLockRef.current) {
        await wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    }
    void syncWakeLock();
    return () => {
      active = false;
    };
  }, [kioskLocked]);

  const resetForNextCustomer = useCallback(() => {
    setPlacedOrder(null);
    setPlacedLoyalty(null);
    setActiveSection('All');
    setDietaryFilter('all');
    setOrderType('dine-in');
    setSearch('');
  }, []);

  // 10-second auto-reset countdown on Order Confirmation Modal
  useEffect(() => {
    if (!placedOrder) return;
    const t = setInterval(() => {
      setConfirmCountdown((prev) => {
        if (prev <= 1) {
          resetForNextCustomer();
          return 10;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [placedOrder, resetForNextCustomer]);

  function startHoldUnlock() {
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    const started = Date.now();
    holdIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - started;
      const pct = Math.min(100, Math.round((elapsed / 3000) * 100));
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
        holdIntervalRef.current = null;
        setHoldProgress(0);
        setAndPersistKioskLock(false);
      }
    }, 50);
  }

  function cancelHoldUnlock() {
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
    setHoldProgress(0);
  }

  const sections = useMemo(() => {
    const present = new Set(menu.filter((m) => !m.isAddon).map((m) => m.section));
    const ordered = SECTION_ORDER.filter((s) => present.has(s));
    for (const s of present) {
      if (!ordered.includes(s)) ordered.push(s);
    }
    return ordered;
  }, [menu]);

  const quickTopItems = useMemo(
    () => menu.filter((m) => m.featured && m.available && !m.isAddon).slice(0, 6),
    [menu]
  );

  const addons = useMemo(() => menu.filter((m) => m.isAddon && m.available), [menu]);

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menu.filter((item) => {
      if (item.isAddon && activeSection === 'All' && !q) return true;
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
  }, [menu, activeSection, dietaryFilter, search]);

  const readyOrders = useMemo(
    () => orders.filter((o) => o.status === 'ready').slice(0, 8),
    [orders]
  );

  const activeKitchenCount = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'preparing').length,
    [orders]
  );

  const estimatedWaitMins = Math.max(3, activeKitchenCount * 2 + 2);

  // Admin-driven dynamic upsells based on sections in cart
  const upsellItems = useMemo(() => {
    const cartSections = new Set(cart.map((c) => c.section));
    const cartIds = new Set(cart.map((c) => c.menuItemId));
    if (cartSections.size === 0) return [];
    return menu
      .filter(
        (m) =>
          m.available &&
          !cartIds.has(m.id) &&
          Array.isArray(m.upsellForSections) &&
          m.upsellForSections.some((sec) => cartSections.has(sec))
      )
      .slice(0, 4);
  }, [cart, menu]);

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.price * line.qty, 0),
    [cart]
  );

  const { appliedComboIds, comboDiscountEst } = useMemo(() => {
    if (selectedComboIds.length === 0 || cart.length === 0) {
      return { appliedComboIds: [] as string[], comboDiscountEst: 0 };
    }
    const remByName = new Map<string, number>();
    for (const line of cart) {
      const k = line.name.trim().toLowerCase();
      remByName.set(k, (remByName.get(k) ?? 0) + line.qty);
    }
    const validIds: string[] = [];
    let savings = 0;
    for (const cid of selectedComboIds) {
      const combo = combos.find((c) => c.id === cid && c.active);
      if (!combo || combo.originalPrice <= combo.price) continue;
      const ok = combo.items.every(
        (req) => (remByName.get(req.name.trim().toLowerCase()) ?? 0) >= req.qty
      );
      if (ok) {
        for (const req of combo.items) {
          const k = req.name.trim().toLowerCase();
          remByName.set(k, (remByName.get(k) ?? 0) - req.qty);
        }
        validIds.push(cid);
        savings += combo.originalPrice - combo.price;
      }
    }
    return { appliedComboIds: validIds, comboDiscountEst: savings };
  }, [selectedComboIds, combos, cart]);

  const loyaltyDiscountEst = useMemo(() => {
    if (!applyLoyaltyReward || !loyaltyStatus?.freeChaiAvailable || cart.length === 0) return 0;
    const teas = cart.filter((c) => c.section === 'Tea');
    if (teas.length > 0) return Math.min(...teas.map((t) => t.price));
    return Math.min(25, cartSubtotal);
  }, [applyLoyaltyReward, loyaltyStatus, cart, cartSubtotal]);

  const promoDiscount = appliedPromo ? Math.min(cartSubtotal, appliedPromo.discount) : 0;
  const effectiveDiscount = Math.min(
    cartSubtotal,
    loyaltyDiscountEst + promoDiscount + comboDiscountEst
  );
  const parcelCharge =
    settings.parcelChargeEnabled && orderType === 'takeaway'
      ? Math.max(0, Number(settings.parcelChargePerOrder ?? 0))
      : 0;
  const cartTotal = Math.max(0, Math.round((cartSubtotal - effectiveDiscount + parcelCharge) * 100) / 100);

  function isItemOrderable(item: MenuItem): boolean {
    if (!item.available) return false;
    if (!isSectionOpenNow(settings.sectionSchedules?.[item.section])) return false;
    if (item.dailyStock && item.dailyStock > 0) {
      const rem = item.remainingStock ?? item.dailyStock;
      if (rem <= 0) return false;
    }
    return true;
  }

  function openCustomizeModal(item: MenuItem) {
    if (!isItemOrderable(item)) return;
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
    return addons.filter(
      (a) => Array.isArray(a.addonSections) && a.addonSections.includes(item.section)
    );
  }

  const menuById = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const item of menu) map.set(item.id, item);
    return map;
  }, [menu]);

  function getStockCap(item: MenuItem): number | null {
    if (item.dailyStock && item.dailyStock > 0) {
      return Math.max(0, item.remainingStock ?? item.dailyStock);
    }
    return null;
  }

  function getCartQtyForItem(menuItemId: string, list: CartLine[] = cart): number {
    return list.reduce((sum, l) => (l.menuItemId === menuItemId ? sum + l.qty : sum), 0);
  }

  function confirmAddToCart() {
    if (!customizingItem) return;
    const sortedNotes = [...modalNotes].sort();
    const cleanCustom = modalCustomNote.trim();
    const lineKey = `${customizingItem.id}__${sortedNotes.join('|')}__${cleanCustom}`;
    const cap = getStockCap(customizingItem);
    const inCart = getCartQtyForItem(customizingItem.id);
    const addableQty = cap !== null ? Math.max(0, Math.min(modalQty, cap - inCart)) : modalQty;
    if (addableQty <= 0) {
      setErrorMsg(`Only ${cap} left in today's batch for ${customizingItem.name}.`);
      setCustomizingItem(null);
      return;
    }

    setCart((prev) => {
      const next = [...prev];
      const existingIdx = next.findIndex((l) => l.lineKey === lineKey);
      if (existingIdx >= 0) {
        next[existingIdx] = {
          ...next[existingIdx],
          qty: next[existingIdx].qty + addableQty,
        };
      } else {
        next.push({
          lineKey,
          menuItemId: customizingItem.id,
          name: customizingItem.name,
          section: customizingItem.section,
          price: customizingItem.price,
          qty: addableQty,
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
            next[aIdx] = { ...next[aIdx], qty: next[aIdx].qty + addableQty };
          } else {
            next.push({
              lineKey: addonKey,
              menuItemId: addon.id,
              name: `${addon.name} (for ${customizingItem.name})`,
              section: addon.section,
              price: addon.price,
              qty: addableQty,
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
    if (!isItemOrderable(item)) return;
    const cap = getStockCap(item);
    const inCart = getCartQtyForItem(item.id);
    if (cap !== null && inCart >= cap) {
      setErrorMsg(`Only ${cap} left in today's batch for ${item.name}.`);
      return;
    }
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

  function addComboToCart(combo: ComboBundle) {
    unlockAudio();
    setAudioUnlocked(true);
    setSelectedComboIds((prev) => [...prev, combo.id]);
    setCart((prev) => {
      const next = [...prev];
      for (const ci of combo.items) {
        const matched =
          (ci.menuItemId ? menuById.get(ci.menuItemId) : undefined) ??
          menu.find((m) => m.name.toLowerCase() === ci.name.toLowerCase());
        if (matched && !isItemOrderable(matched)) continue;
        const unitPrice = matched?.price ?? Math.round(combo.price / Math.max(1, combo.items.length));
        const itemId = matched?.id ?? ci.menuItemId ?? `combo-${combo.id}-${ci.name}`;
        const lineKey = `${itemId}__combo_${combo.id}`;
        const existingIdx = next.findIndex((l) => l.lineKey === lineKey);
        if (existingIdx >= 0) {
          next[existingIdx] = { ...next[existingIdx], qty: next[existingIdx].qty + ci.qty };
        } else {
          next.push({
            lineKey,
            menuItemId: itemId,
            name: ci.name,
            section: matched?.section ?? 'Combos',
            price: unitPrice,
            qty: ci.qty,
            notes: [],
            customNote: `Combo: ${combo.name}`,
          });
        }
      }
      return next;
    });
  }

  function updateCartQty(lineKey: string, delta: number) {
    setCart((prev) => {
      if (delta > 0) {
        const target = prev.find((l) => l.lineKey === lineKey);
        if (target) {
          const item = menuById.get(target.menuItemId);
          if (item) {
            const cap = getStockCap(item);
            if (cap !== null && getCartQtyForItem(item.id, prev) + delta > cap) {
              setErrorMsg(`Max batch stock (${cap}) reached for ${item.name}.`);
              return prev;
            }
          }
        }
      }
      return prev
        .map((line) => (line.lineKey === lineKey ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0);
    });
  }

  // Dynamic Promo Min-Order Re-Validation when cart changes
  useEffect(() => {
    if (!appliedPromo) return;
    if (cartSubtotal <= 0) {
      const t = setTimeout(() => {
        setAppliedPromo(null);
        setPromoMsg('');
      }, 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    const t = setTimeout(() => {
      void verifyPromoOfflineSafe(appliedPromo.code, cartSubtotal).then((res) => {
        if (cancelled) return;
        if (!res.valid) {
          setAppliedPromo(null);
          setPromoMsg(res.reason || 'Promo removed: minimum order not met');
        } else if (res.discount !== appliedPromo.discount) {
          setAppliedPromo({ code: appliedPromo.code, discount: res.discount });
        }
      });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [cartSubtotal, appliedPromo]);

  async function applyPromoCode() {
    setPromoMsg('');
    if (!promoInput.trim()) {
      setAppliedPromo(null);
      return;
    }
    const res = await verifyPromoOfflineSafe(promoInput, cartSubtotal);
    if (res.valid) {
      setAppliedPromo({
        code: promoInput.trim().toUpperCase(),
        discount: res.discount,
      });
      setPromoMsg(`Applied! Saved ${formatINR(res.discount)}`);
    } else {
      setAppliedPromo(null);
      setPromoMsg(res.reason || 'Invalid promo code');
    }
  }

  async function submitOrder() {
    if (cart.length === 0) return;
    unlockAudio();
    setAudioUnlocked(true);
    setSubmitting(true);
    setErrorMsg('');

    try {
      const data = await createOrderOfflineAware({
        customerName: customerName.trim() || 'Counter Guest',
        customerPhone: customerPhone.trim() || undefined,
        tableLabel: tableLabel || undefined,
        orderType,
        paymentMethod: null,
        paymentStatus: 'unpaid',
        source: 'kiosk',
        promoCode: appliedPromo?.code,
        comboIds: appliedComboIds,
        applyLoyaltyReward,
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
      });
      pollSeqRef.current += 1;
      setOrders((prev) => [data.order, ...prev.filter((o) => o.id !== data.order.id)]);
      setConfirmCountdown(10);
      setPlacedOrder(data.order);
      setPlacedLoyalty(data.customerLoyalty ?? null);
      setCart([]);
      setSelectedComboIds([]);
      setCustomerName('');
      setCustomerPhone('');
      setLoyaltyStatus(null);
      setApplyLoyaltyReward(false);
      setPromoInput('');
      setAppliedPromo(null);
      setPromoMsg('');
      setOrderNote('');
      broadcastSync('orders');
      if (!data.offline) void loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit order');
    } finally {
      setSubmitting(false);
    }
  }

  async function claimUpiOnKiosk() {
    if (!placedOrder) return;
    setClaimingUpi(true);
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(placedOrder.id)}`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = (await res.json()) as { order: Order };
        setPlacedOrder(data.order);
        broadcastSync('orders');
      }
    } finally {
      setClaimingUpi(false);
    }
  }

  const placedUpiUri =
    placedOrder && settings.upiId
      ? buildUpiUri({
          upiId: settings.upiId,
          shopName: settings.shopName,
          amount: placedOrder.total,
          orderId: placedOrder.id,
        })
      : '';

  return (
    <div className={`min-h-screen bg-[#FFF8F6] ${cart.length > 0 ? 'pb-24 lg:pb-6' : 'pb-6'}`}>
      {!kioskLocked ? <AppNav shopName={settings.shopName} /> : null}

      {/* Kiosk Top Bar */}
      <div className="border-b border-[#F1D8D6] bg-[#C30B12] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FAC50F] text-[#C30B12]">
              <Coffee className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2 font-display text-lg font-bold tracking-wide text-white">
                <span>
                  {settings.shopName} &bull;{' '}
                  {tableLabel
                    ? tableLabel.toUpperCase()
                    : lang === 'ta'
                    ? 'கவுண்டர் டேப்லெட்'
                    : 'COUNTER TABLET'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 font-sans text-[11px] font-bold text-[#FAC50F]">
                  <Clock className="h-3 w-3" />
                  {lang === 'ta' ? `சுமார் ~${estimatedWaitMins} நிமிடம்` : `Est. ~${estimatedWaitMins} mins`}
                </span>
              </div>
              <div className="text-xs text-white/85">
                {lang === 'ta'
                  ? `சர்க்கரை, ஐஸ் & காரம் தேர்வு செய்யவும் • ${activeKitchenCount} ஆர்டர்கள் தயாரிப்பில்`
                  : `Tap items to add sugar, ice & spice notes • ${activeKitchenCount} orders in kitchen`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SyncStatusPill compact />
            {kioskLocked ? <LanguageToggle dark /> : null}
            <button
              onClick={() => {
                unlockAudio();
                setAudioUnlocked(true);
                triggerReadyAlert(
                  { id: 'SK-101', tokenNumber: 1, customerName: 'Guest' } as Order,
                  true
                );
              }}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                audioUnlocked
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'animate-pulse bg-[#FAC50F] text-[#C30B12] hover:bg-[#F7941D]'
              }`}
            >
              {audioUnlocked ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>
                {audioUnlocked
                  ? lang === 'ta'
                    ? 'குரல் அறிவிப்பு தயார் (சோதனை)'
                    : 'Voice Alerts Active (Test)'
                  : lang === 'ta'
                  ? 'குரல் அறிவிப்பை இயக்க தட்டவும்'
                  : 'Tap to Enable Voice Alerts'}
              </span>
            </button>

            {kioskLocked ? (
              <button
                onPointerDown={startHoldUnlock}
                onPointerUp={cancelHoldUnlock}
                onPointerLeave={cancelHoldUnlock}
                onPointerCancel={cancelHoldUnlock}
                className="relative overflow-hidden rounded-xl border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-bold text-white select-none"
                title="Press and hold for 3 seconds to unlock"
              >
                <span
                  style={{ width: `${holdProgress}%` }}
                  className="absolute inset-y-0 left-0 bg-[#FAC50F]/40 transition-none"
                />
                <span className="relative flex items-center gap-1.5">
                  <Unlock className="h-4 w-4" />
                  {holdProgress > 0 ? `Hold (${holdProgress}%)` : 'Hold 3s to Exit Lock'}
                </span>
              </button>
            ) : (
              <button
                onClick={() => setAndPersistKioskLock(true)}
                className="flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                title="Hide top navigation and keep screen awake on counter tablet"
              >
                <Lock className="h-4 w-4" />
                <span>{lang === 'ta' ? 'டேப்லெட் பூட்டு' : 'Lock Tablet Mode'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Persistent Now Serving Board */}
        {readyOrders.length > 0 ? (
          <div className="border-t border-white/15 bg-emerald-900/75 px-4 py-2.5 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-emerald-200">
                <BellRing className="h-3.5 w-3.5 animate-bounce" />
                Now Serving:
              </span>
              {readyOrders.map((o) => (
                <span
                  key={o.id}
                  className="rounded-lg bg-emerald-400/20 px-2.5 py-1 font-mono font-bold text-emerald-100 ring-1 ring-emerald-400/40"
                >
                  Token #{o.tokenNumber} &bull; {o.customerName}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Main Split Layout */}
      <div className="mx-auto grid max-w-7xl gap-6 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-12">
        {/* Menu Area */}
        <div className="min-w-0 lg:col-span-8">
          {/* Counter Combo Bundles Strip */}
          {combos.length > 0 && !search.trim() && activeSection === 'All' ? (
            <div className="mb-3 rounded-2xl border border-[#C30B12]/25 bg-white p-3">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#C30B12]">
                {lang === 'ta' ? 'பம்மல் சிறப்பு காம்போ (1-தட்டு)' : 'Value Combos (1-Tap Add)'}
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {combos.map((combo) => (
                  <button
                    key={combo.id}
                    type="button"
                    onClick={() => addComboToCart(combo)}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-[#F7941D]/60 bg-[#FFF7E8] px-3 py-2 text-xs font-bold text-[#1B1112] transition hover:border-[#C30B12] hover:bg-[#FFEBD2]"
                  >
                    <span>{lang === 'ta' && combo.nameTa ? combo.nameTa : combo.name}</span>
                    <span className="font-mono text-[#C30B12]">+{formatINR(combo.price)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Quick Order 1-Tap Favorites Strip */}
          {quickTopItems.length > 0 && !search.trim() && activeSection === 'All' ? (
            <div className="mb-4 rounded-2xl border border-[#F7941D]/45 bg-[#FFF7E8] p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8F2800] sm:text-xs">
                <Sparkles className="h-3.5 w-3.5 text-[#C30B12]" />
                {lang === 'ta' ? 'விரைவு ஆர்டர் (1-தட்டு)' : 'Quick Order (1-Tap Counter Favorites)'}
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {quickTopItems.filter(isItemOrderable).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => quickAdd(item)}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-[#F7941D]/50 bg-white px-3 py-2 text-xs font-bold text-[#1B1112] shadow-2xs transition hover:border-[#C30B12] hover:bg-[#FFF1EE]"
                  >
                    <DietaryDot dietary={item.dietary} />
                    <span>{getMenuName(item, lang)}</span>
                    <span className="font-mono text-[#C30B12]">+{formatINR(item.price)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#916E71]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === 'ta'
                    ? 'டீ, காபி, சாட், மேகி, ஜூஸ் தேடுக...'
                    : 'Search Tea, Coffee, Chaat, Maggi, Juice...'
                }
                className="w-full rounded-2xl border border-[#ECCACA] bg-white py-3 pr-4 pl-11 text-sm font-medium text-[#1B1112] shadow-xs outline-none focus:border-[#C30B12] sm:py-3.5"
              />
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
              {(['all', 'veg', 'egg', 'non-veg'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setDietaryFilter(type)}
                  className={`shrink-0 rounded-2xl px-3.5 py-2.5 text-xs font-bold capitalize transition sm:py-3 ${
                    dietaryFilter === type
                      ? 'bg-[#C30B12] text-white'
                      : 'border border-[#ECCACA] bg-white text-[#5C3A3D] hover:bg-[#FFF1EE]'
                  }`}
                >
                  {getDietaryLabel(type, lang)}
                </button>
              ))}
            </div>
          </div>

          <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setActiveSection('All')}
              className={`shrink-0 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                activeSection === 'All'
                  ? 'bg-[#C30B12] text-white shadow-sm'
                  : 'border border-[#F1D8D6] bg-white text-[#5C3A3D] hover:bg-[#FFF1EE]'
              }`}
            >
              {lang === 'ta' ? 'அனைத்தும்' : 'All Menu'}
            </button>
            {sections.map((sec) => {
              const sched = settings.sectionSchedules?.[sec];
              const open = isSectionOpenNow(sched);
              return (
                <button
                  key={sec}
                  onClick={() => setActiveSection(sec)}
                  className={`shrink-0 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                    activeSection === sec
                      ? 'bg-[#C30B12] text-white shadow-sm'
                      : 'border border-[#F1D8D6] bg-white text-[#5C3A3D] hover:bg-[#FFF1EE]'
                  }`}
                >
                  {getSectionName(sec, lang)}
                  {!open && sched?.availableFrom ? ` (${sched.availableFrom})` : ''}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl border border-[#F1D8D6] bg-white/70"
                />
              ))}
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {filteredMenu.map((item) => {
                const orderable = isItemOrderable(item);
                const sectionClosed = !isSectionOpenNow(settings.sectionSchedules?.[item.section]);
                const sched = settings.sectionSchedules?.[item.section];
                const remStock =
                  item.dailyStock && item.dailyStock > 0
                    ? item.remainingStock ?? item.dailyStock
                    : null;
                return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    orderable
                      ? 'border-[#F1D8D6] bg-white shadow-xs hover:border-[#F7941D]'
                      : 'border-stone-200 bg-stone-100/80 opacity-60'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <DietaryDot dietary={item.dietary} />
                        <span className="text-[11px] font-semibold text-[#916E71]">
                          {getSectionName(item.section, lang, item.sectionTa)}
                        </span>
                      </div>
                      <span className="font-mono text-base font-bold text-[#C30B12]">
                        {formatINR(item.price)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#1B1112]">
                        {getMenuName(item, lang)}
                      </h3>
                      {remStock !== null && remStock > 0 && remStock <= 10 ? (
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          {lang === 'ta' ? `மீதம் ${remStock}` : `${remStock} left`}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    {orderable ? (
                      <>
                        <button
                          onClick={() => openCustomizeModal(item)}
                          className="flex-1 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2.5 text-xs font-bold text-[#C30B12] transition hover:border-[#C30B12] hover:bg-[#FFF1EE]"
                        >
                          {isBeverageSection(item.section)
                            ? lang === 'ta'
                              ? '+ விருப்பம் (சர்க்கரை/ஐஸ்)'
                              : '+ Customize (Sugar/Ice/Note)'
                            : lang === 'ta'
                            ? '+ விருப்பம் (காரம்/பார்சல்)'
                            : '+ Customize (Spice/Note)'}
                        </button>
                        <button
                          onClick={() => quickAdd(item)}
                          className="rounded-xl bg-[#C30B12] px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-[#9B080E]"
                        >
                          +1
                        </button>
                      </>
                    ) : (
                      <span className="w-full rounded-xl bg-rose-100 py-2 text-center text-xs font-bold text-rose-700">
                        {sectionClosed && sched?.availableFrom
                          ? `Available ${sched.availableFrom}–${sched.availableTo || 'Close'}`
                          : lang === 'ta'
                          ? 'விற்றுத் தீர்ந்தது'
                          : 'Sold Out'}
                      </span>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cart & Checkout Panel */}
        <div id="kiosk-cart-panel" className="min-w-0 lg:col-span-4">
          <div className="rounded-3xl border border-[#F1D8D6] bg-white p-4 shadow-xl shadow-red-950/5 sm:p-5 lg:sticky lg:top-20">
            <div className="flex items-center justify-between border-b border-[#FFF1EE] pb-3.5">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-[#C30B12]" />
                <h2 className="font-display text-xl font-bold text-[#1B1112]">
                  {lang === 'ta' ? 'உங்கள் ஆர்டர்' : 'Your Order'}
                </h2>
              </div>
              <span className="rounded-full bg-[#FFEBD2] px-3 py-0.5 font-mono text-xs font-bold text-[#8F2800]">
                {(() => {
                  const totalQty = cart.reduce((s, c) => s + c.qty, 0);
                  if (lang === 'ta') return `${totalQty} ${totalQty === 1 ? 'பொருள்' : 'பொருட்கள்'}`;
                  return `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;
                })()}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#FFF8F6] p-1">
              {(['dine-in', 'takeaway'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setOrderType(type)}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    orderType === type
                      ? 'bg-[#C30B12] text-white shadow-xs'
                      : 'text-[#6B4C4E] hover:text-[#1B1112]'
                  }`}
                >
                  {type === 'dine-in'
                    ? lang === 'ta'
                      ? 'இங்கே சாப்பிட'
                      : 'Drink Here (Dine-In)'
                    : lang === 'ta'
                    ? 'பார்சல்'
                    : 'Parcel (Takeaway)'}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={
                  lang === 'ta' ? 'உங்கள் பெயர் (குரல் அழைப்பிற்கு)' : 'Your Name (for Voice Call Pickup)'
                }
                className="w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2.5 text-sm font-medium text-[#1B1112] outline-none focus:border-[#C30B12] focus:bg-white"
              />
              <div className="relative">
                <Phone className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#916E71]" />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={
                    lang === 'ta'
                      ? 'மொபைல் எண் (விருப்பம் • 10வது டீ இலவசம்)'
                      : 'Mobile (Optional • 10th Chai Free)'
                  }
                  className="w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] py-2 pr-3.5 pl-9 text-xs font-medium text-[#1B1112] outline-none focus:border-[#C30B12] focus:bg-white"
                />
              </div>

              {loyaltyStatus?.found ? (
                <div className="rounded-xl border border-[#F7941D]/50 bg-[#FFF7E8] px-3 py-2 text-[11px]">
                  {loyaltyStatus.freeChaiAvailable ? (
                    <label className="flex cursor-pointer items-center justify-between gap-2 font-bold text-[#8F2800]">
                      <span className="flex items-center gap-1.5">
                        <Gift className="h-4 w-4 text-[#C30B12]" />
                        Free Tea Reward Unlocked!
                      </span>
                      <input
                        type="checkbox"
                        checked={applyLoyaltyReward}
                        onChange={(e) => setApplyLoyaltyReward(e.target.checked)}
                        className="h-4 w-4 accent-[#C30B12]"
                      />
                    </label>
                  ) : (
                    <div className="font-semibold text-[#6B2D00]">
                      Loyalty: {loyaltyStatus.stamps}/10 stamps ({10 - loyaltyStatus.stamps} more for
                      a free tea)
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Cart Lines */}
            <div className="mt-4 max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#ECCACA] bg-[#FFF8F6]/60 p-6 text-center text-xs text-[#7D5B5E]">
                  {lang === 'ta'
                    ? 'உங்கள் ஆர்டரில் சேர்க்க டீ, சாட் அல்லது ஸ்நாக்ஸைத் தட்டவும்.'
                    : 'Tap any Tea, Chaat, or Snack to add it to your counter order.'}
                </div>
              ) : (
                cart.map((line) => (
                  <div
                    key={line.lineKey}
                    className="rounded-2xl border border-[#FFF1EE] bg-[#FFF8F6]/70 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#1B1112]">
                          {getMenuName(menuById.get(line.menuItemId) ?? { name: line.name }, lang)}
                        </div>
                        <div className="font-mono text-xs text-[#6B4C4E]">
                          {formatINR(line.price)} {lang === 'ta' ? 'ஒவ்வொன்றும்' : 'each'}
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
                            className="rounded-md bg-[#FFEBD2] px-2 py-0.5 text-[10px] font-bold text-[#5C1A00]"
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
                      <div className="flex items-center gap-2 rounded-xl border border-[#ECCACA] bg-white px-1.5 py-1">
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
                      <span className="font-mono text-sm font-bold text-[#C30B12]">
                        {formatINR(line.price * line.qty)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Dynamic Admin-Configured Upsells */}
            {upsellItems.length > 0 ? (
              <div className="mt-3 rounded-2xl border border-[#F7941D]/45 bg-[#FFF7E8] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#8F2800]">
                  {lang === 'ta' ? 'இதனுடன் சேர்த்து சாப்பிட' : 'Pair With Your Order'}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {upsellItems.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => quickAdd(u)}
                      className="rounded-xl border border-[#F7941D]/50 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#1B1112] hover:bg-[#FFEBD2]"
                    >
                      + {getMenuName(u, lang)} ({formatINR(u.price)})
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {cart.length > 0 ? (
              <div className="mt-3 space-y-2">
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Tag className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#916E71]" />
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder={lang === 'ta' ? 'சலுகைக் குறியீடு (எ.கா. CHAI10)' : 'Promo code (e.g. CHAI10)'}
                      className="w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] py-2 pr-3 pl-8 text-xs font-semibold uppercase outline-none focus:border-[#C30B12]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void applyPromoCode()}
                    className="rounded-xl border border-[#C30B12] bg-white px-3 py-2 text-xs font-bold text-[#C30B12] hover:bg-[#FFF1EE]"
                  >
                    {lang === 'ta' ? 'பயன்படுத்து' : 'Apply'}
                  </button>
                </div>
                {promoMsg ? (
                  <div
                    className={`text-[11px] font-semibold ${
                      appliedPromo ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {promoMsg}
                  </div>
                ) : null}

                <input
                  type="text"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder={lang === 'ta' ? 'மொத்த ஆர்டர் குறிப்பு (விருப்பம்)' : 'Overall order note (optional)'}
                  className="w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3.5 py-2 text-xs text-[#1B1112] outline-none focus:border-[#C30B12] focus:bg-white"
                />
              </div>
            ) : null}

            <div className="mt-4 space-y-1.5 border-t border-[#FFF1EE] pt-3 text-sm">
              <div className="flex justify-between text-[#6B4C4E]">
                <span>{lang === 'ta' ? 'கூட்டுத்தொகை' : 'Subtotal'}</span>
                <span className="font-mono font-semibold">{formatINR(cartSubtotal)}</span>
              </div>
              {parcelCharge > 0 ? (
                <div className="flex justify-between text-[#6B4C4E]">
                  <span>{lang === 'ta' ? 'பார்சல் கட்டணம்' : 'Parcel Packing'}</span>
                  <span className="font-mono font-semibold">{formatINR(parcelCharge)}</span>
                </div>
              ) : null}
              {effectiveDiscount > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <span>{lang === 'ta' ? 'தள்ளுபடி' : 'Savings (Promo / Loyalty)'}</span>
                  <span className="font-mono font-semibold">-{formatINR(effectiveDiscount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-bold text-[#1B1112]">
                <span>{lang === 'ta' ? 'மொத்தத் தொகை' : 'Total Payable'}</span>
                <span className="font-mono text-lg text-[#C30B12]">{formatINR(cartTotal)}</span>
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
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C30B12] py-3.5 text-sm font-bold text-white shadow-lg shadow-red-950/15 transition hover:bg-[#9B080E] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4 text-[#FAC50F]" />
              {submitting
                ? lang === 'ta'
                  ? 'ஆர்டர் அனுப்பப்படுகிறது...'
                  : 'Sending Order to Kitchen...'
                : lang === 'ta'
                ? 'ஆர்டர் செய்யவும்'
                : 'Place Order Now'}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Portrait Tablet Floating Cart Bar */}
      {cart.length > 0 && !placedOrder && !customizingItem ? (
        <div className="fixed inset-x-3 bottom-3 z-40 lg:hidden">
          <button
            type="button"
            onClick={() =>
              document.getElementById('kiosk-cart-panel')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="flex w-full items-center justify-between rounded-2xl bg-[#C30B12] px-4 py-3.5 text-white shadow-2xl ring-2 ring-[#FAC50F]/70"
          >
            <span className="flex items-center gap-2 text-xs font-bold sm:text-sm">
              <ShoppingBag className="h-4 w-4 text-[#FAC50F]" />
              {(() => {
                const totalQty = cart.reduce((s, c) => s + c.qty, 0);
                if (lang === 'ta') return `${totalQty} ${totalQty === 1 ? 'பொருள்' : 'பொருட்கள்'}`;
                return `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;
              })()}{' '}
              &bull; <span className="font-mono text-[#FAC50F]">{formatINR(cartTotal)}</span>
            </span>
            <span className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#C30B12]">
              {lang === 'ta' ? 'பில் பார்க்க ↑' : 'Review & Order ↑'}
            </span>
          </button>
        </div>
      ) : null}

      {/* Item Customization Modal */}
      {customizingItem ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between border-b border-stone-200 bg-[#FFF8F6] px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <DietaryDot dietary={customizingItem.dietary} />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#C30B12]">
                    {getSectionName(customizingItem.section, lang, customizingItem.sectionTa)}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-[#1B1112]">
                  {getMenuName(customizingItem, lang)}
                </h3>
                <p className="font-mono text-sm font-bold text-[#C30B12]">
                  {formatINR(customizingItem.price)}
                </p>
              </div>
              <button
                onClick={() => setCustomizingItem(null)}
                aria-label="Close customization modal"
                className="rounded-xl p-2 text-stone-500 hover:bg-stone-200/70"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
              <div className="flex items-center justify-between rounded-2xl border border-[#FFF1EE] bg-[#FFF8F6] px-4 py-3">
                <span className="text-sm font-bold text-[#1B1112]">
                  {lang === 'ta' ? 'அளவு' : 'Quantity'}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#ECCACA] bg-white text-[#1B1112]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-6 text-center font-mono text-base font-bold">{modalQty}</span>
                  <button
                    onClick={() => setModalQty((q) => Math.min(50, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#ECCACA] bg-white text-[#1B1112]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#6B4C4E]">
                  {lang === 'ta'
                    ? 'விருப்பங்களைத் தேர்ந்தெடுக்கவும்'
                    : 'Customize Preferences (Tap to Select)'}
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
                            ? 'bg-[#C30B12] text-white shadow-xs'
                            : 'border border-[#ECCACA] bg-white text-[#5C3A3D] hover:border-[#F7941D]'
                        }`}
                      >
                        {getNoteLabel(chip, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {relevantAddonsForItem(customizingItem).length > 0 ? (
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-[#6B4C4E]">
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
                              ? 'border-[#C30B12] bg-[#FFF7E8] text-[#5C1A00]'
                              : 'border-[#F1D8D6] bg-white text-[#1B1112]'
                          }`}
                        >
                          <span>{getMenuName(addon, lang)}</span>
                          <span className="font-mono font-bold">+{formatINR(addon.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#6B4C4E]">
                  {lang === 'ta' ? 'சமையல் குழுவிற்கு சிறப்பு குறிப்பு' : 'Special Note for Team'}
                </label>
                <input
                  type="text"
                  value={modalCustomNote}
                  onChange={(e) => setModalCustomNote(e.target.value)}
                  placeholder={
                    lang === 'ta'
                      ? 'எ.கா. சூடாக, குறைந்த எண்ணெய், ஒன்றாக தரவும்...'
                      : 'e.g. extra hot, less oil, serve together...'
                  }
                  className="mt-2 w-full rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-4 py-2.5 text-sm text-[#1B1112] outline-none focus:border-[#C30B12] focus:bg-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-stone-200 bg-stone-50 px-6 py-4">
              <div>
                <div className="text-xs text-[#6B4C4E]">
                  {lang === 'ta' ? 'மொத்த விலை' : 'Item Total'}
                </div>
                <div className="font-mono text-lg font-bold text-[#C30B12]">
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
                className="rounded-2xl bg-[#C30B12] px-6 py-3 text-sm font-bold text-white hover:bg-[#9B080E]"
              >
                {lang === 'ta' ? 'ஆர்டரில் சேர்' : 'Add to Order'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Order Placed Confirmation Modal with UPI QR + Claim Ping + Phone Tracker + 10s Auto-Reset */}
      {placedOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 text-center shadow-2xl sm:p-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="mt-2 text-xs font-bold uppercase tracking-widest text-emerald-700">
              {lang === 'ta' ? 'சமையல் குழுவிற்கு அனுப்பப்பட்டது' : 'Sent to Kitchen Team'}
            </div>
            <h3 className="mt-1 font-display text-3xl font-bold text-[#1B1112]">
              {lang === 'ta' ? `டோக்கன் #${placedOrder.tokenNumber}` : `Token #${placedOrder.tokenNumber}`}
            </h3>
            <p className="font-mono text-xs text-[#6B4C4E]">
              {placedOrder.id} &bull; {formatDateTime(placedOrder.createdAt)}
            </p>

            {placedLoyalty ? (
              <div className="mt-3 rounded-xl border border-[#F7941D]/50 bg-[#FFF7E8] px-3 py-2 text-xs font-bold text-[#8F2800]">
                {placedOrder.loyaltyRewardApplied
                  ? 'Free 10th-Chai Reward Applied!'
                  : `Loyalty Visit #${placedLoyalty.visits} recorded! ${
                      10 - (placedLoyalty.visits % 10)
                    } more for a free chai!`}
              </div>
            ) : null}

            <div className="mt-3 rounded-2xl bg-[#FFF8F6] p-3.5 text-left text-xs">
              <div className="mb-1.5 flex justify-between font-bold text-[#1B1112]">
                <span>
                  Guest: {placedOrder.customerName}
                  {placedOrder.tableLabel ? ` (${placedOrder.tableLabel})` : ''}
                </span>
                <span className="font-mono">{formatINR(placedOrder.total)}</span>
              </div>
              <ul className="space-y-1 text-[#5C3A3D]">
                {placedOrder.items.map((item, idx) => (
                  <li key={idx}>
                    {item.qty} &times;{' '}
                    {getMenuName(menuById.get(item.menuItemId) ?? { name: item.name }, lang)}
                    {item.notes.length > 0 || item.customNote
                      ? ` (${[...item.notes.map((n) => getNoteLabel(n, lang)), item.customNote]
                          .filter(Boolean)
                          .join(', ')})`
                      : ''}
                  </li>
                ))}
              </ul>
            </div>

            {placedUpiUri && placedOrder.paymentStatus !== 'paid' ? (
              <div className="mt-3 flex flex-col items-center rounded-2xl border border-[#F1D8D6] bg-white p-3">
                <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C30B12]">
                  {lang === 'ta'
                    ? `UPI மூலம் செலுத்தவும் (${formatINR(placedOrder.total)})`
                    : `Pay via UPI (${formatINR(placedOrder.total)})`}
                </div>
                <QrCodeBox value={placedUpiUri} size={126} alt="Scan to pay via UPI" />
                <div className="mt-1 font-mono text-[10px] text-[#6B4C4E]">
                  {settings.upiId}
                </div>
                {placedOrder.upiClaimed ? (
                  <div className="mt-2 rounded-lg bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
                    {lang === 'ta'
                      ? 'UPI பணம் செலுத்தப்பட்டது — கவுண்டரில் சரிபார்க்கப்படும்'
                      : 'UPI Payment Claimed — Counter will verify'}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void claimUpiOnKiosk()}
                    disabled={claimingUpi}
                    className="mt-2 rounded-xl border border-[#C30B12] bg-[#FFF1EE] px-3 py-1.5 text-[11px] font-bold text-[#C30B12] hover:bg-[#FFE5B4]"
                  >
                    {claimingUpi
                      ? lang === 'ta'
                        ? 'அறிவிக்கிறது...'
                        : 'Notifying...'
                      : lang === 'ta'
                      ? 'UPI பணம் செலுத்திவிட்டேன்'
                      : "I've Completed UPI Payment"}
                  </button>
                )}
              </div>
            ) : null}

            <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#FFF7E8] px-3.5 py-2.5 text-left text-xs text-[#8F2800]">
              <div>
                <div className="font-bold">
                  {lang === 'ta' ? 'உங்கள் ஃபோனில் நேரடி நிலை பார்க்க' : 'Watch Live Status on Your Phone'}
                </div>
                <Link
                  href={`/track/${encodeURIComponent(placedOrder.id)}`}
                  target="_blank"
                  className="text-[11px] font-bold text-[#C30B12] underline"
                >
                  Open /track/{placedOrder.id} &rarr;
                </Link>
              </div>
              <Volume2 className="h-5 w-5 shrink-0 text-[#C30B12]" />
            </div>

            <a
              href={`https://wa.me/${normalizeWhatsappDigits(settings.whatsappNumber) || '919958824308'}?text=${encodeURIComponent(
                `Hi ${settings.shopName}, my Token is #${placedOrder.tokenNumber} (Order ID: ${placedOrder.id}).`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              {lang === 'ta'
                ? 'வாட்ஸ்அப்பில் கடைக்கு செய்தி அனுப்பவும்'
                : 'Message Shop on WhatsApp'}
            </a>

            <button
              onClick={resetForNextCustomer}
              className="mt-3 w-full rounded-2xl bg-[#C30B12] py-3 text-sm font-bold text-white hover:bg-[#9B080E]"
            >
              {lang === 'ta'
                ? `முடிந்தது • அடுத்த ஆர்டர் (${confirmCountdown} வினாடியில் மூடும்)`
                : `Done • Next Order (Auto-closes in ${confirmCountdown}s)`}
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
                    Token #{readyPopupOrder.order.tokenNumber} &bull;{' '}
                    {readyPopupOrder.order.customerName}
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

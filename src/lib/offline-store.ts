'use client';

import { useSyncExternalStore } from 'react';
import { resolveOrderTimestampForBillDate } from './bill-date';
import { broadcastSync, type PublicShopSettings } from './client-api';
import { createSeedCombos, createSeedMenu, DEFAULT_SETTINGS } from './menu-seed';
import type {
  ComboBundle,
  CustomerFeedback,
  CustomerLoyalty,
  MenuItem,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentSplit,
  PaymentStatus,
  PettyExpense,
  PromoCode,
  SupplierEntry,
  ZReportEntry,
} from './types';

const IDB_NAME = 'spice-kitchen-offline-v1';
const IDB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const STORE_OUTBOX = 'outbox';
const LS_PREFIX = 'sk_idb_fallback_';
const QUEUE_EVENT = 'sk-offline-queue-change';

export type OutboxKind =
  | 'create_order'
  | 'patch_order'
  | 'create_expense'
  | 'create_supplier'
  | 'pay_supplier'
  | 'create_zreport'
  | 'save_settings'
  | 'patch_menu'
  | 'upsert_promo'
  | 'submit_feedback'
  | 'pay_khata';

export interface OutboxEntry {
  id: string;
  createdAt: string;
  kind: OutboxKind;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  body: Record<string, unknown>;
  localOrderId?: string;
  retries: number;
  lastError?: string;
}

interface SyncSnapshotState {
  online: boolean;
  pendingCount: number;
  syncing: boolean;
  lastSyncedAt: string | null;
}

let syncSnapshot: SyncSnapshotState = {
  online: true,
  pendingCount: 0,
  syncing: false,
  lastSyncedAt: null,
};

let listenersRegistered = false;
let _syncPromise: Promise<{ synced: number; failed: number; remaining: number }> | null = null;

function emitSyncChange(partial?: Partial<SyncSnapshotState>) {
  if (partial) {
    syncSnapshot = { ...syncSnapshot, ...partial };
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(QUEUE_EVENT));
  }
}

function getSyncSnapshot(): SyncSnapshotState {
  return syncSnapshot;
}

const SERVER_SYNC_SNAPSHOT: SyncSnapshotState = {
  online: true,
  pendingCount: 0,
  syncing: false,
  lastSyncedAt: null,
};

function getServerSyncSnapshot(): SyncSnapshotState {
  return SERVER_SYNC_SNAPSHOT;
}

function subscribeSyncStatus(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!listenersRegistered) {
    listenersRegistered = true;
    syncSnapshot = {
      ...syncSnapshot,
      online: navigator.onLine,
    };
    window.addEventListener('online', () => emitSyncChange({ online: true }));
    window.addEventListener('offline', () => emitSyncChange({ online: false }));
    void refreshPendingCount();
  }
  window.addEventListener(QUEUE_EVENT, cb);
  return () => window.removeEventListener(QUEUE_EVENT, cb);
}

export function useSyncStatus(): SyncSnapshotState & {
  triggerSync: () => Promise<{ synced: number; failed: number; remaining: number }>;
} {
  const snap = useSyncExternalStore(
    subscribeSyncStatus,
    getSyncSnapshot,
    getServerSyncSnapshot
  );
  return { ...snap, triggerSync: syncOutboxNow };
}

export function generateClientRequestId(prefix = 'req'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS);
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedSnapshot<T>(key: string, fallback: T): Promise<T> {
  if (typeof window === 'undefined') return fallback;
  const db = await openIdb();
  if (db) {
    try {
      const val = await new Promise<T | undefined>((resolve) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
        const req = tx.objectStore(STORE_SNAPSHOTS).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => resolve(undefined);
      });
      if (val !== undefined) return val;
    } catch {
      // Fallback to localStorage
    }
  }
  try {
    const raw = window.localStorage.getItem(`${LS_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function saveCachedSnapshot<T>(key: string, data: T): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await openIdb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
        tx.objectStore(STORE_SNAPSHOTS).put(data, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Fallback below
    }
  }
  try {
    window.localStorage.setItem(`${LS_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // Ignore quota overflow
  }
}

export async function listOutbox(): Promise<OutboxEntry[]> {
  if (typeof window === 'undefined') return [];
  const db = await openIdb();
  if (db) {
    try {
      const items = await new Promise<OutboxEntry[]>((resolve) => {
        const tx = db.transaction(STORE_OUTBOX, 'readonly');
        const req = tx.objectStore(STORE_OUTBOX).getAll();
        req.onsuccess = () => resolve((req.result as OutboxEntry[]) ?? []);
        req.onerror = () => resolve([]);
      });
      return items.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    } catch {
      // Fallback
    }
  }
  try {
    const raw = window.localStorage.getItem(`${LS_PREFIX}outbox`);
    return raw ? (JSON.parse(raw) as OutboxEntry[]) : [];
  } catch {
    return [];
  }
}

async function saveOutboxList(entries: OutboxEntry[]): Promise<void> {
  if (typeof window === 'undefined') return;
  const db = await openIdb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_OUTBOX, 'readwrite');
        const store = tx.objectStore(STORE_OUTBOX);
        store.clear();
        for (const e of entries) store.put(e);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore
    }
  }
  try {
    window.localStorage.setItem(`${LS_PREFIX}outbox`, JSON.stringify(entries));
  } catch {
    // Ignore
  }
  emitSyncChange({ pendingCount: entries.length });
}

export async function refreshPendingCount(): Promise<number> {
  const list = await listOutbox();
  emitSyncChange({ pendingCount: list.length });
  return list.length;
}

export async function enqueueOutboxItem(
  entry: Omit<OutboxEntry, 'createdAt' | 'retries'>
): Promise<OutboxEntry> {
  const full: OutboxEntry = {
    ...entry,
    createdAt: new Date().toISOString(),
    retries: 0,
  };
  const current = await listOutbox();
  current.push(full);
  await saveOutboxList(current);
  return full;
}

function isOfflineNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  return false;
}

export async function loadMenuOfflineSafe(): Promise<MenuItem[]> {
  try {
    const res = await fetch(`/api/menu?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Menu fetch error');
    const data = (await res.json()) as { items: MenuItem[] };
    emitSyncChange({ online: true });
    await saveCachedSnapshot('menu', data.items);
    return data.items;
  } catch (err) {
    if (isOfflineNetworkError(err)) emitSyncChange({ online: false });
    return getCachedSnapshot<MenuItem[]>('menu', createSeedMenu());
  }
}

export async function loadSettingsOfflineSafe(): Promise<PublicShopSettings> {
  try {
    const res = await fetch(`/api/settings?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Settings fetch error');
    const data = (await res.json()) as { settings: PublicShopSettings };
    emitSyncChange({ online: true });
    await saveCachedSnapshot('settings', data.settings);
    return data.settings;
  } catch (err) {
    if (isOfflineNetworkError(err)) emitSyncChange({ online: false });
    return getCachedSnapshot<PublicShopSettings>('settings', DEFAULT_SETTINGS);
  }
}

export async function loadCombosOfflineSafe(): Promise<ComboBundle[]> {
  try {
    const res = await fetch(`/api/combos?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Combos fetch error');
    const data = (await res.json()) as { combos: ComboBundle[] };
    await saveCachedSnapshot('combos', data.combos);
    return data.combos;
  } catch {
    return getCachedSnapshot<ComboBundle[]>('combos', createSeedCombos());
  }
}

export async function mergeOrdersWithOutbox(serverOrders: Order[]): Promise<Order[]> {
  const outbox = await listOutbox();
  const pendingOfflineOrders = await getCachedSnapshot<Order[]>('offline_orders', []);
  const pendingPatches = outbox.filter((o) => o.kind === 'patch_order');

  const combinedMap = new Map<string, Order>();
  for (const o of pendingOfflineOrders) {
    combinedMap.set(o.id, o);
  }
  for (const o of serverOrders) {
    combinedMap.set(o.id, o);
  }

  for (const p of pendingPatches) {
    const targetId = p.endpoint.split('/').pop() ?? '';
    const existing = combinedMap.get(targetId);
    if (existing) {
      combinedMap.set(targetId, {
        ...existing,
        ...(p.body as Partial<Order>),
        updatedAt: p.createdAt,
      });
    }
  }

  return [...combinedMap.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function loadOrdersOfflineSafe(
  limit = 200,
  scope: 'all' | 'active' = 'all'
): Promise<Order[]> {
  try {
    const res = await fetch(`/api/orders?limit=${limit}&scope=${scope}&_t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Orders fetch error');
    const data = (await res.json()) as { orders: Order[] };
    emitSyncChange({ online: true });
    const merged = await mergeOrdersWithOutbox(data.orders);
    await saveCachedSnapshot('orders', merged);
    return merged;
  } catch (err) {
    if (isOfflineNetworkError(err)) emitSyncChange({ online: false });
    const cached = await getCachedSnapshot<Order[]>('orders', []);
    return mergeOrdersWithOutbox(cached);
  }
}

export async function loadOwnerCollectionOfflineSafe<T>(
  key: 'customers' | 'expenses' | 'suppliers' | 'promos' | 'zreports' | 'feedback',
  fetcher: () => Promise<T[]>,
  fallback: T[] = []
): Promise<T[]> {
  try {
    const data = await fetcher();
    await saveCachedSnapshot(key, data);
    return data;
  } catch {
    return getCachedSnapshot<T[]>(key, fallback);
  }
}

export interface OfflineCreateOrderPayload {
  customerName?: string;
  customerPhone?: string;
  tableLabel?: string;
  orderType?: OrderType;
  source?: OrderSource;
  items: OrderItem[];
  orderNote?: string;
  discount?: number;
  promoCode?: string;
  comboIds?: string[];
  applyLoyaltyReward?: boolean;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paymentSplit?: PaymentSplit;
  cashierName?: string;
  status?: OrderStatus;
  billDate?: string;
}

export async function createOrderOfflineAware(
  payload: OfflineCreateOrderPayload
): Promise<{ order: Order; offline: boolean; customerLoyalty?: CustomerLoyalty | null }> {
  const clientRequestId = generateClientRequestId('ord');
  const fullPayload = { ...payload, clientRequestId };

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new TypeError('Offline');
    }
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fullPayload),
    });
    if (!res.ok) {
      if (res.status >= 502 && res.status <= 504) {
        throw new TypeError('Gateway offline');
      }
      const d = (await res.json()) as { error?: string };
      throw new Error(d.error || 'Could not place order');
    }
    emitSyncChange({ online: true });
    return {
      ...((await res.json()) as { order: Order; customerLoyalty?: CustomerLoyalty | null }),
      offline: false,
    };
  } catch (err) {
    if (!isOfflineNetworkError(err)) {
      throw err;
    }
    emitSyncChange({ online: false });

    const settings = await getCachedSnapshot<PublicShopSettings>('settings', DEFAULT_SETTINGS);
    const cachedOrders = await getCachedSnapshot<Order[]>('orders', []);
    const offlineOrders = await getCachedSnapshot<Order[]>('offline_orders', []);
    const cachedMenu = await getCachedSnapshot<MenuItem[]>('menu', createSeedMenu());
    const cachedPromos = await getCachedSnapshot<PromoCode[]>('promos', []);
    const cachedCombos = await getCachedSnapshot<ComboBundle[]>('combos', createSeedCombos());
    const cachedCustomers = await getCachedSnapshot<CustomerLoyalty[]>('customers', []);

    const counterKey = 'sk_offline_counter';
    let offSeq = 1;
    try {
      offSeq = Number(window.localStorage.getItem(counterKey) ?? '0') + 1;
      window.localStorage.setItem(counterKey, String(offSeq));
    } catch {
      offSeq = offlineOrders.length + 1;
    }

    const subtotal = payload.items.reduce((s, i) => s + i.price * i.qty, 0);
    const parcelCharge =
      settings.parcelChargeEnabled && (payload.orderType ?? 'dine-in') === 'takeaway'
        ? Math.max(0, Number(settings.parcelChargePerOrder ?? 0))
        : 0;
    const manualDiscount = Math.max(0, Math.min(subtotal, Number(payload.discount ?? 0)));

    // Compute cached promo discount offline
    let promoDiscount = 0;
    const cleanPromo = payload.promoCode?.trim().toUpperCase();
    if (cleanPromo) {
      const p = cachedPromos.find((x) => x.code === cleanPromo && x.active);
      if (p && subtotal >= p.minOrder) {
        promoDiscount =
          p.discountType === 'percent'
            ? Math.round((subtotal * p.discountValue) / 100)
            : Math.round(p.discountValue);
      }
    }

    // Compute cached combo discount offline
    let comboDiscount = 0;
    if (Array.isArray(payload.comboIds) && payload.comboIds.length > 0) {
      const remByName = new Map<string, number>();
      for (const it of payload.items) {
        const k = it.name.trim().toLowerCase();
        remByName.set(k, (remByName.get(k) ?? 0) + it.qty);
      }
      for (const cid of payload.comboIds) {
        const cb = cachedCombos.find((c) => c.id === cid && c.active);
        if (!cb || cb.originalPrice <= cb.price) continue;
        if (cb.items.every((req) => (remByName.get(req.name.trim().toLowerCase()) ?? 0) >= req.qty)) {
          for (const req of cb.items) {
            const k = req.name.trim().toLowerCase();
            remByName.set(k, (remByName.get(k) ?? 0) - req.qty);
          }
          comboDiscount += cb.originalPrice - cb.price;
        }
      }
    }

    // Compute cached loyalty free-chai discount offline
    let loyaltyDiscount = 0;
    const digits = (payload.customerPhone ?? '').replace(/\D/g, '').slice(-10);
    if (payload.applyLoyaltyReward && digits.length === 10) {
      const cust = cachedCustomers.find((c) => c.phone === digits);
      if (cust && cust.visits - cust.rewardsRedeemed * 10 >= 10) {
        const teas = payload.items.filter((i) => i.section === 'Tea');
        loyaltyDiscount = teas.length > 0 ? Math.min(...teas.map((t) => t.price)) : Math.min(25, subtotal);
      }
    }

    const discount = Math.min(subtotal, manualDiscount + promoDiscount + comboDiscount + loyaltyDiscount);
    const total = Math.max(0, Math.round((subtotal - discount + parcelCharge) * 100) / 100);
    const now = new Date().toISOString();
    const resolvedBillTs = payload.billDate
      ? resolveOrderTimestampForBillDate(payload.billDate)
      : null;
    const orderCreatedAt = resolvedBillTs ? resolvedBillTs.createdAt : now;
    const localId = `LOCAL-${String(offSeq).padStart(3, '0')}`;

    const localOrder: Order = {
      id: localId,
      tokenNumber: 900 + offSeq,
      clientRequestId,
      createdAt: orderCreatedAt,
      updatedAt: now,
      readyAt: payload.status === 'ready' ? orderCreatedAt : null,
      customerName: payload.customerName?.trim() || 'Counter Guest',
      customerPhone: payload.customerPhone?.trim() || undefined,
      tableLabel: payload.tableLabel?.trim() || undefined,
      orderType: payload.orderType ?? 'dine-in',
      source: payload.source ?? 'kiosk',
      items: payload.items,
      orderNote: payload.orderNote?.trim() || '',
      subtotal,
      parcelCharge,
      discount,
      promoCode: payload.promoCode,
      taxRate: 0,
      taxAmount: 0,
      total,
      cashierName: payload.cashierName,
      status: payload.status ?? 'pending',
      paymentStatus:
        payload.paymentMethod === 'khata' ? 'unpaid' : payload.paymentStatus ?? 'unpaid',
      paymentMethod: payload.paymentMethod ?? null,
      paymentSplit: payload.paymentSplit,
      upiClaimed: false,
      voiceAnnouncedCount: payload.status === 'ready' ? 1 : 0,
    };

    // Update cached batch stock locally too
    const nextMenu = cachedMenu.map((m) => {
      if (!m.dailyStock || m.dailyStock <= 0) return m;
      const ordered = payload.items
        .filter((i) => i.menuItemId === m.id)
        .reduce((s, i) => s + i.qty, 0);
      if (ordered === 0) return m;
      const rem = Math.max(0, (m.remainingStock ?? m.dailyStock) - ordered);
      return { ...m, remainingStock: rem, available: rem > 0 };
    });

    await saveCachedSnapshot('menu', nextMenu);
    await saveCachedSnapshot('offline_orders', [localOrder, ...offlineOrders]);
    await saveCachedSnapshot('orders', [localOrder, ...cachedOrders]);

    await enqueueOutboxItem({
      id: clientRequestId,
      kind: 'create_order',
      endpoint: '/api/orders',
      method: 'POST',
      body: fullPayload,
      localOrderId: localId,
    });

    broadcastSync('orders');
    return { order: localOrder, offline: true, customerLoyalty: null };
  }
}

export async function patchOrderOfflineAware(
  id: string,
  patch: Record<string, unknown>
): Promise<{ order: Order | null; offline: boolean }> {
  if (id.startsWith('LOCAL-')) {
    const outbox = await listOutbox();
    const createEntry = outbox.find(
      (item) => item.kind === 'create_order' && item.localOrderId === id
    );
    if (createEntry) {
      createEntry.body = { ...createEntry.body, ...patch };
      await saveOutboxList(outbox);
    }
    const offlineOrders = await getCachedSnapshot<Order[]>('offline_orders', []);
    let updatedOrder: Order | null = null;
    const nextOffline = offlineOrders.map((o) => {
      if (o.id !== id) return o;
      const patchBillDate =
        typeof patch.billDate === 'string'
          ? resolveOrderTimestampForBillDate(patch.billDate, o.createdAt)?.createdAt
          : undefined;
      updatedOrder = {
        ...o,
        ...(patch as Partial<Order>),
        createdAt: patchBillDate ?? o.createdAt,
        updatedAt: new Date().toISOString(),
      };
      return updatedOrder;
    });
    await saveCachedSnapshot('offline_orders', nextOffline);
    broadcastSync('orders');
    return { order: updatedOrder, offline: true };
  }

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new TypeError('Offline');
    }
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      if (res.status >= 502 && res.status <= 504) {
        throw new TypeError('Gateway offline');
      }
      return { order: null, offline: false };
    }
    emitSyncChange({ online: true });
    const data = (await res.json()) as { order: Order };
    return { order: data.order, offline: false };
  } catch (err) {
    if (!isOfflineNetworkError(err)) return { order: null, offline: false };
    emitSyncChange({ online: false });

    const cachedOrders = await getCachedSnapshot<Order[]>('orders', []);
    let updatedOrder: Order | null = null;
    const nextOrders = cachedOrders.map((o) => {
      if (o.id !== id) return o;
      const patchBillDate =
        typeof patch.billDate === 'string'
          ? resolveOrderTimestampForBillDate(patch.billDate, o.createdAt)?.createdAt
          : undefined;
      updatedOrder = {
        ...o,
        ...(patch as Partial<Order>),
        createdAt: patchBillDate ?? o.createdAt,
        updatedAt: new Date().toISOString(),
      };
      return updatedOrder;
    });
    await saveCachedSnapshot('orders', nextOrders);

    await enqueueOutboxItem({
      id: generateClientRequestId('patch'),
      kind: 'patch_order',
      endpoint: `/api/orders/${encodeURIComponent(id)}`,
      method: 'PATCH',
      body: patch,
    });
    broadcastSync('orders');
    return { order: updatedOrder, offline: true };
  }
}

export async function mutateOfflineAware(opts: {
  kind: OutboxKind;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  body: Record<string, unknown>;
}): Promise<{ ok: boolean; offline: boolean; data?: Record<string, unknown>; error?: string }> {
  const clientRequestId = generateClientRequestId(opts.kind.slice(0, 4));
  const payload = { ...opts.body, clientRequestId };
  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new TypeError('Offline');
    }
    const res = await fetch(opts.endpoint, {
      method: opts.method,
      headers: { 'Content-Type': 'application/json' },
      body: opts.method === 'DELETE' ? undefined : JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      if (res.status >= 502 && res.status <= 504) throw new TypeError('Gateway offline');
      return { ok: false, offline: false, error: String(data.error ?? 'Request failed') };
    }
    emitSyncChange({ online: true });
    return { ok: true, offline: false, data };
  } catch (err) {
    if (!isOfflineNetworkError(err)) {
      return { ok: false, offline: false, error: 'Failed' };
    }
    emitSyncChange({ online: false });
    await enqueueOutboxItem({
      id: clientRequestId,
      kind: opts.kind,
      endpoint: opts.endpoint,
      method: opts.method,
      body: payload,
    });
    return { ok: true, offline: true, data: payload };
  }
}

export async function syncOutboxNow(): Promise<{
  synced: number;
  failed: number;
  remaining: number;
}> {
  if (_syncPromise) return _syncPromise;

  _syncPromise = (async () => {
    const entries = await listOutbox();
    if (entries.length === 0) {
      emitSyncChange({ online: typeof navigator !== 'undefined' ? navigator.onLine : true, pendingCount: 0 });
      return { synced: 0, failed: 0, remaining: 0 };
    }

    emitSyncChange({ syncing: true });
    let synced = 0;
    let failed = 0;
    const remaining: OutboxEntry[] = [];
    const idRewrites = new Map<string, string>();
    let offlineOrders = await getCachedSnapshot<Order[]>('offline_orders', []);
    let abortedOffline = false;

    for (let i = 0; i < entries.length; i++) {
      const item = { ...entries[i] };
      if (abortedOffline) {
        remaining.push(item);
        continue;
      }

      // Rewrite target ID if an earlier offline create_order just received a server SK-* ID
      let endpoint = item.endpoint;
      for (const [localId, serverId] of idRewrites.entries()) {
        if (endpoint.includes(localId)) {
          endpoint = endpoint.replace(localId, encodeURIComponent(serverId));
        }
      }

      try {
        const res = await fetch(endpoint, {
          method: item.method,
          headers: { 'Content-Type': 'application/json' },
          body: item.method === 'DELETE' ? undefined : JSON.stringify(item.body),
        });

        if (res.ok) {
          synced += 1;
          if (item.kind === 'create_order' && item.localOrderId) {
            const d = (await res.json().catch(() => ({}))) as { order?: Order };
            if (d.order?.id) {
              idRewrites.set(item.localOrderId, d.order.id);
              offlineOrders = offlineOrders.filter((o) => o.id !== item.localOrderId);
            }
          }
          continue;
        }

        // Auth or rate-limit: keep in queue for retry after staff unlocks
        if (res.status === 401 || res.status === 403 || res.status === 429 || res.status >= 500) {
          item.retries += 1;
          item.lastError = `HTTP ${res.status}`;
          remaining.push(item);
          failed += 1;
          if (res.status >= 502) abortedOffline = true;
        } else {
          // 400 validation failure — drop or count failed without wedging queue
          failed += 1;
        }
      } catch {
        abortedOffline = true;
        emitSyncChange({ online: false });
        item.retries += 1;
        remaining.push(item);
        failed += 1;
      }
    }

    await saveCachedSnapshot('offline_orders', offlineOrders);
    await saveOutboxList(remaining);

    emitSyncChange({
      syncing: false,
      online: !abortedOffline,
      pendingCount: remaining.length,
      lastSyncedAt: synced > 0 ? new Date().toISOString() : syncSnapshot.lastSyncedAt,
    });

    if (synced > 0) {
      broadcastSync('orders');
      broadcastSync('menu');
      broadcastSync('settings');
    }

    return { synced, failed, remaining: remaining.length };
  })().finally(() => {
    _syncPromise = null;
  });

  return _syncPromise;
}

export async function verifyPromoOfflineSafe(
  code: string,
  subtotal: number
): Promise<{ valid: boolean; discount: number; reason?: string }> {
  try {
    const res = await fetch(
      `/api/promos?validate=${encodeURIComponent(code)}&subtotal=${subtotal}&_t=${Date.now()}`,
      { cache: 'no-store' }
    );
    if (!res.ok) throw new Error('Promo check failed');
    return (await res.json()) as { valid: boolean; discount: number; reason?: string };
  } catch {
    const promos = await getCachedSnapshot<PromoCode[]>('promos', []);
    const p = promos.find((x) => x.code === code.trim().toUpperCase());
    if (!p || !p.active) return { valid: false, discount: 0, reason: 'Invalid code' };
    if (subtotal < p.minOrder) {
      return { valid: false, discount: 0, reason: `Minimum order ₹${p.minOrder} required` };
    }
    const disc =
      p.discountType === 'percent'
        ? Math.round((subtotal * p.discountValue) / 100)
        : Math.round(p.discountValue);
    return { valid: true, discount: Math.min(subtotal, disc) };
  }
}

export async function checkLoyaltyOfflineSafe(phone: string): Promise<{
  found: boolean;
  visits: number;
  rewardsRedeemed: number;
  freeChaiAvailable: boolean;
  stamps: number;
  khataBalance: number;
}> {
  try {
    const res = await fetch(`/api/loyalty?phone=${encodeURIComponent(phone)}&_t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Loyalty check failed');
    return (await res.json()) as {
      found: boolean;
      visits: number;
      rewardsRedeemed: number;
      freeChaiAvailable: boolean;
      stamps: number;
      khataBalance: number;
    };
  } catch {
    const digits = phone.replace(/\D/g, '').slice(-10);
    const customers = await getCachedSnapshot<CustomerLoyalty[]>('customers', []);
    const c = customers.find((x) => x.phone === digits);
    if (!c) {
      return {
        found: false,
        visits: 0,
        rewardsRedeemed: 0,
        freeChaiAvailable: false,
        stamps: 0,
        khataBalance: 0,
      };
    }
    return {
      found: true,
      visits: c.visits,
      rewardsRedeemed: c.rewardsRedeemed,
      freeChaiAvailable: c.visits - c.rewardsRedeemed * 10 >= 10,
      stamps: c.visits % 10,
      khataBalance: c.khataBalance ?? 0,
    };
  }
}

export type { PettyExpense, SupplierEntry, ZReportEntry, CustomerFeedback };

import type {
  ComboBundle,
  CustomerFeedback,
  CustomerLoyalty,
  MenuItem,
  Order,
  PettyExpense,
  PromoCode,
  ShopSettings,
  StoreHealth,
  SupplierEntry,
  ZReportEntry,
} from './types';

export type PublicShopSettings = Omit<ShopSettings, 'staffPin' | 'ownerPin'> & {
  hasStaffPin?: boolean;
  hasOwnerPin?: boolean;
};

const SYNC_CHANNEL = 'spice-kitchen-sync';

export function broadcastSync(reason: 'orders' | 'menu' | 'settings'): void {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
  try {
    const ch = new BroadcastChannel(SYNC_CHANNEL);
    ch.postMessage({ reason, at: Date.now() });
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

export function subscribeSync(
  onSync: (reason: 'orders' | 'menu' | 'settings') => void
): () => void {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) {
    return () => {};
  }
  const ch = new BroadcastChannel(SYNC_CHANNEL);
  ch.onmessage = (event) => {
    const reason = event.data?.reason;
    if (reason === 'orders' || reason === 'menu' || reason === 'settings') {
      onSync(reason);
    }
  };
  return () => ch.close();
}

export function subscribeOrdersStream(
  onOrders: (orders: Order[]) => void
): () => void {
  if (typeof window === 'undefined' || !('EventSource' in window)) {
    return () => {};
  }
  let closed = false;
  let es: EventSource | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    es = new EventSource('/api/orders/stream');
    es.addEventListener('orders', (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data) as { orders?: Order[] };
        if (Array.isArray(parsed.orders)) {
          onOrders(parsed.orders);
        }
      } catch {
        // Ignore parse error
      }
    });
    es.onerror = () => {
      es?.close();
      es = null;
      if (!closed) {
        retryTimer = setTimeout(connect, 3500);
      }
    };
  };

  connect();
  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    es?.close();
  };
}

export function formatINR(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `₹${rounded}` : `₹${rounded.toFixed(2)}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export async function fetchMenu(): Promise<MenuItem[]> {
  const res = await fetch(`/api/menu?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load menu');
  const data = (await res.json()) as { items: MenuItem[] };
  return data.items;
}

export async function fetchOrders(
  limit = 200,
  scope: 'all' | 'active' = 'all'
): Promise<Order[]> {
  const res = await fetch(
    `/api/orders?limit=${limit}&scope=${scope}&_t=${Date.now()}`,
    { cache: 'no-store' }
  );
  if (!res.ok) throw new Error('Failed to load orders');
  const data = (await res.json()) as { orders: Order[] };
  return data.orders;
}

export async function fetchSettings(): Promise<PublicShopSettings> {
  const res = await fetch(`/api/settings?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load settings');
  const data = (await res.json()) as { settings: PublicShopSettings };
  return data.settings;
}

export async function fetchHealth(): Promise<StoreHealth> {
  const res = await fetch(`/api/health?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load health');
  return (await res.json()) as StoreHealth;
}

export async function fetchCustomers(): Promise<CustomerLoyalty[]> {
  const res = await fetch(`/api/customers?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load customers');
  const data = (await res.json()) as { customers: CustomerLoyalty[] };
  return data.customers;
}

export async function fetchExpenses(): Promise<PettyExpense[]> {
  const res = await fetch(`/api/expenses?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load expenses');
  const data = (await res.json()) as { expenses: PettyExpense[] };
  return data.expenses;
}

export async function fetchSuppliers(): Promise<SupplierEntry[]> {
  const res = await fetch(`/api/suppliers?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load suppliers');
  const data = (await res.json()) as { suppliers: SupplierEntry[] };
  return data.suppliers;
}

export async function fetchCombos(): Promise<ComboBundle[]> {
  const res = await fetch(`/api/combos?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load combos');
  const data = (await res.json()) as { combos: ComboBundle[] };
  return data.combos;
}

export async function fetchZReports(): Promise<ZReportEntry[]> {
  const res = await fetch(`/api/zreports?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load Z-Reports');
  const data = (await res.json()) as { zreports: ZReportEntry[] };
  return data.zreports;
}

export async function fetchFeedback(): Promise<CustomerFeedback[]> {
  const res = await fetch(`/api/feedback?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load feedback');
  const data = (await res.json()) as { feedback: CustomerFeedback[] };
  return data.feedback;
}

export async function fetchPromos(): Promise<PromoCode[]> {
  const res = await fetch(`/api/promos?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load promos');
  const data = (await res.json()) as { promos: PromoCode[] };
  return data.promos;
}

export async function validatePromo(
  code: string,
  subtotal: number
): Promise<{ valid: boolean; discount: number; reason?: string }> {
  const res = await fetch(
    `/api/promos?validate=${encodeURIComponent(code)}&subtotal=${subtotal}&_t=${Date.now()}`,
    { cache: 'no-store' }
  );
  if (!res.ok) return { valid: false, discount: 0, reason: 'Could not verify code' };
  return (await res.json()) as { valid: boolean; discount: number; reason?: string };
}

export async function checkLoyaltyByPhone(phone: string): Promise<{
  found: boolean;
  visits: number;
  rewardsRedeemed: number;
  freeChaiAvailable: boolean;
  stamps: number;
}> {
  const res = await fetch(
    `/api/loyalty?phone=${encodeURIComponent(phone)}&_t=${Date.now()}`,
    { cache: 'no-store' }
  );
  if (!res.ok) {
    return { found: false, visits: 0, rewardsRedeemed: 0, freeChaiAvailable: false, stamps: 0 };
  }
  return (await res.json()) as {
    found: boolean;
    visits: number;
    rewardsRedeemed: number;
    freeChaiAvailable: boolean;
    stamps: number;
  };
}

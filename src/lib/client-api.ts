import type {
  CustomerLoyalty,
  MenuItem,
  Order,
  ShopSettings,
  StoreHealth,
} from './types';

export type PublicShopSettings = Omit<ShopSettings, 'staffPin'> & {
  hasStaffPin?: boolean;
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

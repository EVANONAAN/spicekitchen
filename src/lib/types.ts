export type DietaryType = 'veg' | 'non-veg' | 'egg';

export interface MenuItem {
  id: string;
  section: string;
  name: string;
  price: number;
  dietary: DietaryType;
  isAddon: boolean;
  available: boolean;
  featured: boolean;
  verificationNote: string | null;
  verified: boolean;
  sortOrder: number;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  section: string;
  price: number;
  qty: number;
  notes: string[];
  customNote?: string;
}

export type OrderStatus =
  | 'pending'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'paid';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'split' | null;
export type OrderSource = 'kiosk' | 'pos' | 'website';
export type OrderType = 'dine-in' | 'takeaway';
export type VoiceLocale = 'en-IN' | 'ta-IN' | 'hi-IN';

export interface PaymentSplit {
  cash: number;
  upi: number;
  card: number;
}

export interface Order {
  id: string;
  tokenNumber: number;
  createdAt: string;
  updatedAt: string;
  readyAt: string | null;
  customerName: string;
  customerPhone?: string;
  tableLabel?: string;
  orderType: OrderType;
  source: OrderSource;
  items: OrderItem[];
  orderNote: string;
  cancelReason?: string;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentSplit?: PaymentSplit;
  voiceAnnouncedCount: number;
}

export interface CustomerLoyalty {
  phone: string;
  name: string;
  visits: number;
  totalSpent: number;
  lastOrderId: string;
  lastVisitAt: string;
}

export interface ShopSettings {
  shopName: string;
  tagline: string;
  address: string;
  phone: string;
  openHours: string;
  gstRate: number;
  gstin: string;
  upiId: string;
  heroBanner: string;
  voiceEnabled: boolean;
  voiceLocale: VoiceLocale;
  voiceTemplate: string;
  voiceRate: number;
  staffPin: string;
  requirePin: boolean;
}

export interface StoreHealth {
  storageMode: 'neon-postgres' | 'local-json';
  databaseConfigured: boolean;
  menuCount: number;
  unverifiedCount: number;
}

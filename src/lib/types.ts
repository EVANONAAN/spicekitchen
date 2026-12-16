export type DietaryType = 'veg' | 'non-veg' | 'egg';

export interface MenuItem {
  id: string;
  section: string;
  sectionTa?: string;
  name: string;
  nameTa?: string;
  price: number;
  costPrice?: number | null;
  dailyStock?: number | null;
  remainingStock?: number | null;
  dietary: DietaryType;
  isAddon: boolean;
  available: boolean;
  featured: boolean;
  verificationNote: string | null;
  verified: boolean;
  sortOrder: number;
  upsellForSections?: string[];
  addonSections?: string[];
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
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'split' | 'khata' | null;
export type OrderSource = 'kiosk' | 'pos' | 'website' | 'swiggy' | 'zomato';
export type OrderType = 'dine-in' | 'takeaway';
export type VoiceLocale = 'en-IN' | 'ta-IN' | 'hi-IN';
export type StaffRole = 'staff' | 'owner';
export type AppLang = 'en' | 'ta';

export interface PaymentSplit {
  cash: number;
  upi: number;
  card: number;
}

export interface Order {
  id: string;
  tokenNumber: number;
  clientRequestId?: string;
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
  parcelCharge?: number;
  discount: number;
  promoCode?: string;
  promoDiscount?: number;
  loyaltyRewardApplied?: boolean;
  loyaltyDiscount?: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  aggregatorFee?: number;
  cashierName?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  paymentSplit?: PaymentSplit;
  upiClaimed?: boolean;
  voiceAnnouncedCount: number;
}

export interface CustomerLoyalty {
  phone: string;
  name: string;
  visits: number;
  rewardsRedeemed: number;
  totalSpent: number;
  khataBalance: number;
  lastOrderId: string;
  lastVisitAt: string;
}

export interface ZReportEntry {
  id: string;
  clientRequestId?: string;
  createdAt: string;
  periodLabel: string;
  shiftFilter: 'all' | 'morning' | 'evening';
  cashierName?: string;
  openingFloat: number;
  cashSales: number;
  upiSales: number;
  cardSales: number;
  khataSales: number;
  cashExpenses: number;
  expectedCash: number;
  actualCash: number | null;
  variance: number | null;
  morningMilkLitres: number | null;
  cupsSold: number;
  totalOrders: number;
  totalRevenue: number;
}

export interface ComboBundle {
  id: string;
  name: string;
  nameTa?: string;
  description?: string;
  items: Array<{ menuItemId?: string; name: string; qty: number }>;
  price: number;
  originalPrice: number;
  active: boolean;
  featured: boolean;
}

export interface CustomerFeedback {
  id: string;
  orderId: string;
  tokenNumber: number;
  createdAt: string;
  customerName: string;
  customerPhone?: string;
  rating: number;
  comment: string;
}

export interface PettyExpense {
  id: string;
  createdAt: string;
  category: string;
  description: string;
  amount: number;
  paidFromCash: boolean;
}

export interface SupplierEntry {
  id: string;
  createdAt: string;
  vendorName: string;
  category: string;
  quantityDesc: string;
  totalAmount: number;
  paidAmount: number;
  notes?: string;
}

export interface PromoCode {
  code: string;
  discountType: 'flat' | 'percent';
  discountValue: number;
  minOrder: number;
  active: boolean;
  redemptions: number;
  totalDiscountGiven: number;
  totalRevenueGenerated: number;
}

export interface PosPreset {
  id: string;
  label: string;
  items: Array<{ name: string; qty: number; notes: string[] }>;
}

export interface SectionWindow {
  availableFrom?: string;
  availableTo?: string;
}

export interface ShopSettings {
  shopName: string;
  tagline: string;
  address: string;
  landmark: string;
  phone: string;
  whatsappNumber: string;
  googleMapsUrl: string;
  fssaiNumber: string;
  openHours: string;
  gstRate: number;
  gstin: string;
  upiId: string;
  googleReviewUrl: string;
  heroBanner: string;
  voiceEnabled: boolean;
  voiceLocale: VoiceLocale;
  voiceTemplate: string;
  voiceRate: number;
  tamilReceipts: boolean;
  parcelChargeEnabled: boolean;
  parcelChargePerOrder: number;
  sectionSchedules: Record<string, SectionWindow>;
  aggregatorCommissionPct: number;
  paperWidth: '58mm' | '80mm';
  receiptCopies: 1 | 2;
  autoPrintKotOnKioskOrder: boolean;
  printerMode: 'browser' | 'webserial_58mm';
  staffPin: string;
  ownerPin: string;
  requirePin: boolean;
  posPresets: PosPreset[];
}

export interface StoreHealth {
  storageMode: 'neon-postgres' | 'local-json';
  databaseConfigured: boolean;
  menuCount: number;
  unverifiedCount: number;
}

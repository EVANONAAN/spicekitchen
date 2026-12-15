import fs from 'node:fs/promises';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { createSeedMenu, DEFAULT_SETTINGS } from './menu-seed';
import type {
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
  ShopSettings,
  StoreHealth,
  SupplierEntry,
} from './types';

function getDatabaseUrl(): string | null {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || null;
}

type SqlTag = ReturnType<typeof neon<false, false>>;

let _sql: SqlTag | null = null;
let _pgInitPromise: Promise<void> | null = null;

function getSql(): SqlTag {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error('DATABASE_URL is not configured');
  }
  if (!_sql) {
    _sql = neon(url);
  }
  return _sql;
}

function getShopDayKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}${m}${d}`;
}

export function normalizeIndianPhone(raw: string | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return null;
}

async function runDdlSafe(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === '42P07' || code === '23505' || code === '42701') return;
    throw err;
  }
}

async function ensurePgSchema(): Promise<void> {
  if (_pgInitPromise) return _pgInitPromise;

  _pgInitPromise = (async () => {
    const sql = getSql();

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_menu_items (
          id TEXT PRIMARY KEY,
          section TEXT NOT NULL,
          section_ta TEXT,
          name TEXT NOT NULL,
          name_ta TEXT,
          price INTEGER NOT NULL,
          cost_price DOUBLE PRECISION,
          daily_stock INTEGER,
          remaining_stock INTEGER,
          dietary TEXT NOT NULL DEFAULT 'veg',
          is_addon BOOLEAN NOT NULL DEFAULT FALSE,
          available BOOLEAN NOT NULL DEFAULT TRUE,
          featured BOOLEAN NOT NULL DEFAULT FALSE,
          verification_note TEXT,
          verified BOOLEAN NOT NULL DEFAULT TRUE,
          sort_order INTEGER NOT NULL DEFAULT 0,
          upsell_for_sections JSONB,
          addon_sections JSONB
        )
      `
    );

    await runDdlSafe(() => sql`ALTER TABLE sk_menu_items ADD COLUMN IF NOT EXISTS section_ta TEXT`);
    await runDdlSafe(() => sql`ALTER TABLE sk_menu_items ADD COLUMN IF NOT EXISTS name_ta TEXT`);
    await runDdlSafe(() => sql`ALTER TABLE sk_menu_items ADD COLUMN IF NOT EXISTS cost_price DOUBLE PRECISION`);
    await runDdlSafe(() => sql`ALTER TABLE sk_menu_items ADD COLUMN IF NOT EXISTS daily_stock INTEGER`);
    await runDdlSafe(() => sql`ALTER TABLE sk_menu_items ADD COLUMN IF NOT EXISTS remaining_stock INTEGER`);
    await runDdlSafe(
      () => sql`ALTER TABLE sk_menu_items ADD COLUMN IF NOT EXISTS upsell_for_sections JSONB`
    );
    await runDdlSafe(
      () => sql`ALTER TABLE sk_menu_items ADD COLUMN IF NOT EXISTS addon_sections JSONB`
    );

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_orders (
          id TEXT PRIMARY KEY,
          token_number INTEGER NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          ready_at TIMESTAMPTZ,
          customer_name TEXT NOT NULL,
          customer_phone TEXT,
          table_label TEXT,
          order_type TEXT NOT NULL DEFAULT 'dine-in',
          source TEXT NOT NULL DEFAULT 'kiosk',
          items JSONB NOT NULL,
          order_note TEXT NOT NULL DEFAULT '',
          cancel_reason TEXT,
          subtotal INTEGER NOT NULL,
          discount INTEGER NOT NULL DEFAULT 0,
          promo_code TEXT,
          promo_discount DOUBLE PRECISION NOT NULL DEFAULT 0,
          loyalty_reward_applied BOOLEAN NOT NULL DEFAULT FALSE,
          loyalty_discount DOUBLE PRECISION NOT NULL DEFAULT 0,
          tax_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
          tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          total DOUBLE PRECISION NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          payment_status TEXT NOT NULL DEFAULT 'unpaid',
          payment_method TEXT,
          payment_split JSONB,
          upi_claimed BOOLEAN NOT NULL DEFAULT FALSE,
          voice_announced_count INTEGER NOT NULL DEFAULT 0
        )
      `
    );

    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS table_label TEXT`);
    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS cancel_reason TEXT`);
    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS payment_split JSONB`);
    await runDdlSafe(
      () => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS upi_claimed BOOLEAN NOT NULL DEFAULT FALSE`
    );
    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS promo_code TEXT`);
    await runDdlSafe(
      () => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS promo_discount DOUBLE PRECISION NOT NULL DEFAULT 0`
    );
    await runDdlSafe(
      () => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS loyalty_reward_applied BOOLEAN NOT NULL DEFAULT FALSE`
    );
    await runDdlSafe(
      () => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS loyalty_discount DOUBLE PRECISION NOT NULL DEFAULT 0`
    );
    await runDdlSafe(
      () => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS parcel_charge DOUBLE PRECISION NOT NULL DEFAULT 0`
    );
    await runDdlSafe(
      () => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS aggregator_fee DOUBLE PRECISION NOT NULL DEFAULT 0`
    );
    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS cashier_name TEXT`);

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_suppliers (
          id TEXT PRIMARY KEY,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          vendor_name TEXT NOT NULL,
          category TEXT NOT NULL,
          quantity_desc TEXT NOT NULL,
          total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          paid_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          notes TEXT
        )
      `
    );

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_customers (
          phone TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          visits INTEGER NOT NULL DEFAULT 1,
          rewards_redeemed INTEGER NOT NULL DEFAULT 0,
          total_spent DOUBLE PRECISION NOT NULL DEFAULT 0,
          last_order_id TEXT NOT NULL,
          last_visit_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
    );
    await runDdlSafe(
      () => sql`ALTER TABLE sk_customers ADD COLUMN IF NOT EXISTS rewards_redeemed INTEGER NOT NULL DEFAULT 0`
    );

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_expenses (
          id TEXT PRIMARY KEY,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          category TEXT NOT NULL,
          description TEXT NOT NULL,
          amount DOUBLE PRECISION NOT NULL,
          paid_from_cash BOOLEAN NOT NULL DEFAULT TRUE
        )
      `
    );

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_promos (
          code TEXT PRIMARY KEY,
          discount_type TEXT NOT NULL DEFAULT 'flat',
          discount_value DOUBLE PRECISION NOT NULL DEFAULT 10,
          min_order DOUBLE PRECISION NOT NULL DEFAULT 0,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          redemptions INTEGER NOT NULL DEFAULT 0,
          total_discount_given DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_revenue_generated DOUBLE PRECISION NOT NULL DEFAULT 0
        )
      `
    );

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_settings (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL
        )
      `
    );

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_counters (
          id TEXT PRIMARY KEY,
          value INTEGER NOT NULL
        )
      `
    );

    const existingSettings = await sql`
      SELECT id FROM sk_settings WHERE id = 'default' LIMIT 1
    `;
    if (existingSettings.length === 0) {
      await sql`
        INSERT INTO sk_settings (id, data)
        VALUES ('default', ${JSON.stringify(DEFAULT_SETTINGS)}::jsonb)
        ON CONFLICT (id) DO NOTHING
      `;
    }

    const menuCountRows = await sql`SELECT COUNT(*)::int AS count FROM sk_menu_items`;
    const menuCount = Number(menuCountRows[0]?.count ?? 0);
    if (menuCount === 0) {
      const seed = createSeedMenu();
      await sql`
        INSERT INTO sk_menu_items (
          id, section, section_ta, name, name_ta, price, dietary, is_addon,
          available, featured, verification_note, verified, sort_order,
          upsell_for_sections, addon_sections
        )
        SELECT
          id, section, "sectionTa", name, "nameTa", price, dietary, "isAddon",
          available, featured, "verificationNote", verified, "sortOrder",
          "upsellForSections", "addonSections"
        FROM jsonb_to_recordset(${JSON.stringify(seed)}::jsonb) AS x(
          id TEXT,
          section TEXT,
          "sectionTa" TEXT,
          name TEXT,
          "nameTa" TEXT,
          price INTEGER,
          dietary TEXT,
          "isAddon" BOOLEAN,
          available BOOLEAN,
          featured BOOLEAN,
          "verificationNote" TEXT,
          verified BOOLEAN,
          "sortOrder" INTEGER,
          "upsellForSections" JSONB,
          "addonSections" JSONB
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }
  })().catch((err) => {
    _pgInitPromise = null;
    throw err;
  });

  return _pgInitPromise;
}

interface LocalState {
  menu: MenuItem[];
  orders: Order[];
  customers: CustomerLoyalty[];
  expenses: PettyExpense[];
  suppliers: SupplierEntry[];
  promos: PromoCode[];
  settings: ShopSettings;
  dailyCounters: Record<string, number>;
}

let _localPath: string | null = null;
let _localWriteChain: Promise<void> = Promise.resolve();

async function resolveLocalFilePath(): Promise<string> {
  if (_localPath) return _localPath;
  const projectDataDir = path.join(process.cwd(), '.data');
  try {
    await fs.mkdir(projectDataDir, { recursive: true });
    _localPath = path.join(projectDataDir, 'spice-kitchen.json');
    return _localPath;
  } catch {
    const tmpDir = path.join('/tmp', 'spice-kitchen');
    await fs.mkdir(tmpDir, { recursive: true });
    _localPath = path.join(tmpDir, 'spice-kitchen.json');
    return _localPath;
  }
}

async function readLocalState(): Promise<LocalState> {
  const filePath = await resolveLocalFilePath();
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalState>;
    return {
      menu: Array.isArray(parsed.menu) && parsed.menu.length > 0 ? parsed.menu : createSeedMenu(),
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : [],
      promos: Array.isArray(parsed.promos) ? parsed.promos : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      dailyCounters: parsed.dailyCounters ?? {},
    };
  } catch {
    const initial: LocalState = {
      menu: createSeedMenu(),
      orders: [],
      customers: [],
      expenses: [],
      suppliers: [],
      promos: [],
      settings: { ...DEFAULT_SETTINGS },
      dailyCounters: {},
    };
    await fs.writeFile(filePath, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

async function mutateLocalState<T>(mutator: (state: LocalState) => T | Promise<T>): Promise<T> {
  let result!: T;
  const run = async () => {
    const state = await readLocalState();
    result = await mutator(state);
    const filePath = await resolveLocalFilePath();
    await fs.writeFile(filePath, JSON.stringify(state, null, 2), 'utf8');
  };
  _localWriteChain = _localWriteChain.then(run, run);
  await _localWriteChain;
  return result;
}

function parseJsonArray(val: unknown): string[] | undefined {
  if (!val) return undefined;
  const parsed = typeof val === 'string' ? JSON.parse(val) : val;
  return Array.isArray(parsed) ? parsed.map(String) : undefined;
}

function mapPgMenuItem(row: Record<string, unknown>): MenuItem {
  return {
    id: String(row.id),
    section: String(row.section),
    sectionTa: row.section_ta ? String(row.section_ta) : undefined,
    name: String(row.name),
    nameTa: row.name_ta ? String(row.name_ta) : undefined,
    price: Number(row.price),
    costPrice: row.cost_price !== null && row.cost_price !== undefined ? Number(row.cost_price) : null,
    dailyStock: row.daily_stock !== null && row.daily_stock !== undefined ? Number(row.daily_stock) : null,
    remainingStock:
      row.remaining_stock !== null && row.remaining_stock !== undefined
        ? Number(row.remaining_stock)
        : null,
    dietary: (row.dietary as MenuItem['dietary']) || 'veg',
    isAddon: Boolean(row.is_addon),
    available: Boolean(row.available),
    featured: Boolean(row.featured),
    verificationNote: row.verification_note ? String(row.verification_note) : null,
    verified: Boolean(row.verified),
    sortOrder: Number(row.sort_order ?? 0),
    upsellForSections: parseJsonArray(row.upsell_for_sections),
    addonSections: parseJsonArray(row.addon_sections),
  };
}

function mapPgOrder(row: Record<string, unknown>): Order {
  const rawItems = typeof row.items === 'string' ? JSON.parse(row.items) : row.items;
  const rawSplit =
    row.payment_split && typeof row.payment_split === 'string'
      ? JSON.parse(row.payment_split)
      : row.payment_split;
  return {
    id: String(row.id),
    tokenNumber: Number(row.token_number),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    readyAt: row.ready_at ? new Date(String(row.ready_at)).toISOString() : null,
    customerName: String(row.customer_name),
    customerPhone: row.customer_phone ? String(row.customer_phone) : undefined,
    tableLabel: row.table_label ? String(row.table_label) : undefined,
    orderType: (row.order_type as OrderType) || 'dine-in',
    source: (row.source as OrderSource) || 'kiosk',
    items: Array.isArray(rawItems) ? (rawItems as OrderItem[]) : [],
    orderNote: String(row.order_note ?? ''),
    cancelReason: row.cancel_reason ? String(row.cancel_reason) : undefined,
    subtotal: Number(row.subtotal),
    parcelCharge: Number(row.parcel_charge ?? 0),
    discount: Number(row.discount ?? 0),
    promoCode: row.promo_code ? String(row.promo_code) : undefined,
    promoDiscount: Number(row.promo_discount ?? 0),
    loyaltyRewardApplied: Boolean(row.loyalty_reward_applied),
    loyaltyDiscount: Number(row.loyalty_discount ?? 0),
    taxRate: Number(row.tax_rate ?? 0),
    taxAmount: Number(row.tax_amount ?? 0),
    total: Number(row.total),
    aggregatorFee: Number(row.aggregator_fee ?? 0),
    cashierName: row.cashier_name ? String(row.cashier_name) : undefined,
    status: (row.status as OrderStatus) || 'pending',
    paymentStatus: (row.payment_status as PaymentStatus) || 'unpaid',
    paymentMethod: row.payment_method ? (row.payment_method as PaymentMethod) : null,
    paymentSplit: rawSplit ? (rawSplit as PaymentSplit) : undefined,
    upiClaimed: Boolean(row.upi_claimed),
    voiceAnnouncedCount: Number(row.voice_announced_count ?? 0),
  };
}

function mapPgSupplier(row: Record<string, unknown>): SupplierEntry {
  return {
    id: String(row.id),
    createdAt: new Date(String(row.created_at)).toISOString(),
    vendorName: String(row.vendor_name),
    category: String(row.category),
    quantityDesc: String(row.quantity_desc),
    totalAmount: Number(row.total_amount ?? 0),
    paidAmount: Number(row.paid_amount ?? 0),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function mapPgCustomer(row: Record<string, unknown>): CustomerLoyalty {
  return {
    phone: String(row.phone),
    name: String(row.name),
    visits: Number(row.visits ?? 1),
    rewardsRedeemed: Number(row.rewards_redeemed ?? 0),
    totalSpent: Number(row.total_spent ?? 0),
    lastOrderId: String(row.last_order_id),
    lastVisitAt: new Date(String(row.last_visit_at)).toISOString(),
  };
}

function mapPgExpense(row: Record<string, unknown>): PettyExpense {
  return {
    id: String(row.id),
    createdAt: new Date(String(row.created_at)).toISOString(),
    category: String(row.category),
    description: String(row.description),
    amount: Number(row.amount),
    paidFromCash: Boolean(row.paid_from_cash),
  };
}

function mapPgPromo(row: Record<string, unknown>): PromoCode {
  return {
    code: String(row.code),
    discountType: (row.discount_type as 'flat' | 'percent') || 'flat',
    discountValue: Number(row.discount_value ?? 0),
    minOrder: Number(row.min_order ?? 0),
    active: Boolean(row.active),
    redemptions: Number(row.redemptions ?? 0),
    totalDiscountGiven: Number(row.total_discount_given ?? 0),
    totalRevenueGenerated: Number(row.total_revenue_generated ?? 0),
  };
}

export async function getHealth(): Promise<StoreHealth> {
  const menu = await listMenuItems();
  return {
    storageMode: getDatabaseUrl() ? 'neon-postgres' : 'local-json',
    databaseConfigured: Boolean(getDatabaseUrl()),
    menuCount: menu.length,
    unverifiedCount: menu.filter((item) => !item.verified).length,
  };
}

export async function listMenuItems(): Promise<MenuItem[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM sk_menu_items
      ORDER BY sort_order ASC, name ASC
    `;
    return rows.map(mapPgMenuItem);
  }
  const state = await readLocalState();
  return [...state.menu].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

export async function upsertMenuItem(
  input: Partial<MenuItem> & { name: string; section: string; price: number }
): Promise<MenuItem> {
  const id =
    input.id ||
    `item-${Date.now()}-${input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}`;

  const item: MenuItem = {
    id,
    section: input.section.trim(),
    name: input.name.trim(),
    price: Math.max(0, Math.round(Number(input.price))),
    dietary: input.dietary ?? 'veg',
    isAddon: Boolean(input.isAddon),
    available: input.available ?? true,
    featured: input.featured ?? false,
    verificationNote: input.verificationNote ?? null,
    verified: input.verified ?? true,
    sortOrder: Number(input.sortOrder ?? 999),
    upsellForSections: input.upsellForSections,
    addonSections: input.addonSections,
  };

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      INSERT INTO sk_menu_items (
        id, section, name, price, dietary, is_addon,
        available, featured, verification_note, verified, sort_order,
        upsell_for_sections, addon_sections
      ) VALUES (
        ${item.id}, ${item.section}, ${item.name}, ${item.price},
        ${item.dietary}, ${item.isAddon}, ${item.available},
        ${item.featured}, ${item.verificationNote}, ${item.verified}, ${item.sortOrder},
        ${item.upsellForSections ? JSON.stringify(item.upsellForSections) : null}::jsonb,
        ${item.addonSections ? JSON.stringify(item.addonSections) : null}::jsonb
      )
      ON CONFLICT (id) DO UPDATE SET
        section = EXCLUDED.section,
        name = EXCLUDED.name,
        price = EXCLUDED.price,
        dietary = EXCLUDED.dietary,
        is_addon = EXCLUDED.is_addon,
        available = EXCLUDED.available,
        featured = EXCLUDED.featured,
        verification_note = EXCLUDED.verification_note,
        verified = EXCLUDED.verified,
        sort_order = EXCLUDED.sort_order,
        upsell_for_sections = EXCLUDED.upsell_for_sections,
        addon_sections = EXCLUDED.addon_sections
      RETURNING *
    `;
    return mapPgMenuItem(rows[0]);
  }

  return mutateLocalState((state) => {
    const idx = state.menu.findIndex((m) => m.id === item.id);
    if (idx >= 0) {
      state.menu[idx] = { ...state.menu[idx], ...item };
      return state.menu[idx];
    }
    state.menu.push(item);
    return item;
  });
}

export async function updateMenuItem(
  id: string,
  patch: Partial<MenuItem>
): Promise<MenuItem | null> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const existingRows = await sql`SELECT * FROM sk_menu_items WHERE id = ${id} LIMIT 1`;
    if (existingRows.length === 0) return null;
    const current = mapPgMenuItem(existingRows[0]);
    const next: MenuItem = {
      ...current,
      ...patch,
      id: current.id,
      price:
        patch.price !== undefined
          ? Math.max(0, Math.round(Number(patch.price)))
          : current.price,
      costPrice:
        patch.costPrice !== undefined
          ? patch.costPrice === null
            ? null
            : Math.max(0, Math.round(Number(patch.costPrice) * 100) / 100)
          : current.costPrice,
      dailyStock:
        patch.dailyStock !== undefined
          ? patch.dailyStock === null || Number(patch.dailyStock) <= 0
            ? null
            : Math.round(Number(patch.dailyStock))
          : current.dailyStock,
      remainingStock:
        patch.remainingStock !== undefined
          ? patch.remainingStock === null
            ? null
            : Math.max(0, Math.round(Number(patch.remainingStock)))
          : patch.dailyStock !== undefined
          ? patch.dailyStock === null || Number(patch.dailyStock) <= 0
            ? null
            : Math.round(Number(patch.dailyStock))
          : current.remainingStock,
    };
    const rows = await sql`
      UPDATE sk_menu_items SET
        section = ${next.section},
        section_ta = ${next.sectionTa ?? null},
        name = ${next.name},
        name_ta = ${next.nameTa ?? null},
        price = ${next.price},
        cost_price = ${next.costPrice ?? null},
        daily_stock = ${next.dailyStock ?? null},
        remaining_stock = ${next.remainingStock ?? null},
        dietary = ${next.dietary},
        is_addon = ${next.isAddon},
        available = ${next.available},
        featured = ${next.featured},
        verification_note = ${next.verificationNote},
        verified = ${next.verified},
        sort_order = ${next.sortOrder},
        upsell_for_sections = ${next.upsellForSections ? JSON.stringify(next.upsellForSections) : null}::jsonb,
        addon_sections = ${next.addonSections ? JSON.stringify(next.addonSections) : null}::jsonb
      WHERE id = ${id}
      RETURNING *
    `;
    return mapPgMenuItem(rows[0]);
  }

  return mutateLocalState((state) => {
    const idx = state.menu.findIndex((m) => m.id === id);
    if (idx < 0) return null;
    const current = state.menu[idx];
    const next: MenuItem = {
      ...current,
      ...patch,
      id: current.id,
      price:
        patch.price !== undefined
          ? Math.max(0, Math.round(Number(patch.price)))
          : current.price,
      costPrice:
        patch.costPrice !== undefined
          ? patch.costPrice === null
            ? null
            : Math.max(0, Math.round(Number(patch.costPrice) * 100) / 100)
          : current.costPrice,
      dailyStock:
        patch.dailyStock !== undefined
          ? patch.dailyStock === null || Number(patch.dailyStock) <= 0
            ? null
            : Math.round(Number(patch.dailyStock))
          : current.dailyStock,
      remainingStock:
        patch.remainingStock !== undefined
          ? patch.remainingStock === null
            ? null
            : Math.max(0, Math.round(Number(patch.remainingStock)))
          : patch.dailyStock !== undefined
          ? patch.dailyStock === null || Number(patch.dailyStock) <= 0
            ? null
            : Math.round(Number(patch.dailyStock))
          : current.remainingStock,
    };
    state.menu[idx] = next;
    return next;
  });
}

export async function resetDailyBatchStock(): Promise<MenuItem[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    await sql`
      UPDATE sk_menu_items
      SET remaining_stock = daily_stock, available = TRUE
      WHERE daily_stock IS NOT NULL AND daily_stock > 0
    `;
    return listMenuItems();
  }
  return mutateLocalState((state) => {
    state.menu = state.menu.map((m) =>
      m.dailyStock && m.dailyStock > 0
        ? { ...m, remainingStock: m.dailyStock, available: true }
        : m
    );
    return [...state.menu].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );
  });
}

export async function setSectionAvailability(
  section: string,
  available: boolean
): Promise<MenuItem[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    await sql`
      UPDATE sk_menu_items
      SET available = ${available}
      WHERE section = ${section}
    `;
    return listMenuItems();
  }

  return mutateLocalState((state) => {
    state.menu = state.menu.map((m) =>
      m.section === section ? { ...m, available } : m
    );
    return [...state.menu].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );
  });
}

export async function bulkAdjustSectionPrices(
  section: string,
  mode: 'flat' | 'percent',
  value: number
): Promise<MenuItem[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    if (mode === 'flat') {
      await sql`
        UPDATE sk_menu_items
        SET price = GREATEST(5, ROUND(price + ${value})::int)
        WHERE section = ${section}
      `;
    } else {
      await sql`
        UPDATE sk_menu_items
        SET price = GREATEST(5, ROUND(price * (1 + ${value} / 100.0))::int)
        WHERE section = ${section}
      `;
    }
    return listMenuItems();
  }

  return mutateLocalState((state) => {
    state.menu = state.menu.map((m) => {
      if (m.section !== section) return m;
      const nextPrice =
        mode === 'flat' ? m.price + value : m.price * (1 + value / 100);
      return { ...m, price: Math.max(5, Math.round(nextPrice)) };
    });
    return [...state.menu].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );
  });
}

export async function deleteMenuItem(id: string): Promise<boolean> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`DELETE FROM sk_menu_items WHERE id = ${id} RETURNING id`;
    return rows.length > 0;
  }

  return mutateLocalState((state) => {
    const before = state.menu.length;
    state.menu = state.menu.filter((m) => m.id !== id);
    return state.menu.length < before;
  });
}

function migrateLegacySettings(raw: Partial<ShopSettings>): ShopSettings {
  const merged: ShopSettings = { ...DEFAULT_SETTINGS, ...raw, gstRate: 0 };
  if (!raw.address || raw.address === 'Main Market Counter, Near Bus Stand') {
    merged.address = DEFAULT_SETTINGS.address;
  }
  if (!raw.phone || raw.phone === '+91 98765 43210') {
    merged.phone = DEFAULT_SETTINGS.phone;
  }
  if (!raw.whatsappNumber) {
    merged.whatsappNumber = DEFAULT_SETTINGS.whatsappNumber;
  }
  if (!raw.ownerPin) {
    merged.ownerPin = DEFAULT_SETTINGS.ownerPin;
  }
  return merged;
}

export async function getSettings(): Promise<ShopSettings> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`SELECT data FROM sk_settings WHERE id = 'default' LIMIT 1`;
    if (rows.length === 0) return { ...DEFAULT_SETTINGS };
    const raw = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
    return migrateLegacySettings(raw as Partial<ShopSettings>);
  }
  const state = await readLocalState();
  return migrateLegacySettings(state.settings);
}

export async function updateSettings(patch: Partial<ShopSettings>): Promise<ShopSettings> {
  const current = await getSettings();
  const next: ShopSettings = {
    ...current,
    ...patch,
    gstRate: 0,
    parcelChargePerOrder:
      patch.parcelChargePerOrder !== undefined
        ? Math.max(0, Math.round(Number(patch.parcelChargePerOrder)))
        : current.parcelChargePerOrder,
    aggregatorCommissionPct:
      patch.aggregatorCommissionPct !== undefined
        ? Math.min(50, Math.max(0, Number(patch.aggregatorCommissionPct)))
        : current.aggregatorCommissionPct,
    receiptCopies: patch.receiptCopies === 2 ? 2 : patch.receiptCopies === 1 ? 1 : current.receiptCopies,
    paperWidth: patch.paperWidth === '80mm' ? '80mm' : patch.paperWidth === '58mm' ? '58mm' : current.paperWidth,
    voiceRate:
      patch.voiceRate !== undefined
        ? Math.min(1.5, Math.max(0.6, Number(patch.voiceRate)))
        : current.voiceRate,
  };

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    await sql`
      INSERT INTO sk_settings (id, data)
      VALUES ('default', ${JSON.stringify(next)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data
    `;
    return next;
  }

  return mutateLocalState((state) => {
    state.settings = next;
    return next;
  });
}

export async function listOrders(
  limit = 200,
  scope: 'all' | 'active' = 'all'
): Promise<Order[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    if (scope === 'active') {
      const rows = await sql`
        SELECT * FROM sk_orders
        WHERE status IN ('pending', 'preparing', 'ready')
           OR (status = 'completed' AND updated_at > NOW() - INTERVAL '15 minutes')
        ORDER BY created_at DESC
        LIMIT ${limit}
      `;
      return rows.map(mapPgOrder);
    }
    const rows = await sql`
      SELECT * FROM sk_orders
      ORDER BY created_at DESC
      LIMIT ${limit}
    `;
    return rows.map(mapPgOrder);
  }

  const state = await readLocalState();
  const sorted = [...state.orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  if (scope === 'active') {
    const cutoff = Date.now() - 15 * 60 * 1000;
    return sorted
      .filter(
        (o) =>
          o.status === 'pending' ||
          o.status === 'preparing' ||
          o.status === 'ready' ||
          (o.status === 'completed' && new Date(o.updatedAt).getTime() > cutoff)
      )
      .slice(0, limit);
  }
  return sorted.slice(0, limit);
}

export async function getOrderById(id: string): Promise<Order | null> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`SELECT * FROM sk_orders WHERE id = ${id} LIMIT 1`;
    return rows[0] ? mapPgOrder(rows[0]) : null;
  }
  const state = await readLocalState();
  return state.orders.find((o) => o.id === id) ?? null;
}

export async function markOrderUpiClaimed(id: string): Promise<Order | null> {
  const now = new Date().toISOString();
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      UPDATE sk_orders
      SET upi_claimed = TRUE, updated_at = ${now}
      WHERE id = ${id}
      RETURNING *
    `;
    return rows[0] ? mapPgOrder(rows[0]) : null;
  }
  return mutateLocalState((state) => {
    const idx = state.orders.findIndex((o) => o.id === id);
    if (idx < 0) return null;
    state.orders[idx] = { ...state.orders[idx], upiClaimed: true, updatedAt: now };
    return state.orders[idx];
  });
}

export async function getCustomerByPhone(rawPhone: string): Promise<CustomerLoyalty | null> {
  const phone = normalizeIndianPhone(rawPhone);
  if (!phone) return null;
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`SELECT * FROM sk_customers WHERE phone = ${phone} LIMIT 1`;
    return rows[0] ? mapPgCustomer(rows[0]) : null;
  }
  const state = await readLocalState();
  return state.customers.find((c) => c.phone === phone) ?? null;
}

function computePromoDiscount(promo: PromoCode | null, subtotal: number): number {
  if (!promo || !promo.active || subtotal < promo.minOrder) return 0;
  const raw =
    promo.discountType === 'percent'
      ? Math.round((subtotal * promo.discountValue) / 100)
      : Math.round(promo.discountValue);
  return Math.max(0, Math.min(subtotal, raw));
}

function computeLoyaltyTeaDiscount(items: OrderItem[]): number {
  // Free Masala/Spl. Tea (or cheapest Tea item up to ₹30)
  const teaItems = items.filter((i) => i.section === 'Tea');
  if (teaItems.length > 0) {
    return Math.min(...teaItems.map((t) => t.price));
  }
  return Math.min(25, items.reduce((s, i) => s + i.price * i.qty, 0));
}

export interface CreateOrderInput {
  customerName?: string;
  customerPhone?: string;
  tableLabel?: string;
  orderType?: OrderType;
  source?: OrderSource;
  items: OrderItem[];
  orderNote?: string;
  discount?: number;
  promoCode?: string;
  applyLoyaltyReward?: boolean;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paymentSplit?: PaymentSplit;
  cashierName?: string;
  status?: OrderStatus;
}

export async function createOrder(
  input: CreateOrderInput
): Promise<{ order: Order; customerLoyalty?: CustomerLoyalty | null }> {
  const settings = await getSettings();
  const subtotal = input.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const manualDiscount = Math.max(0, Math.min(subtotal, Math.round(Number(input.discount ?? 0))));
  const now = new Date().toISOString();
  const status: OrderStatus = input.status ?? 'pending';
  const orderType: OrderType = input.orderType ?? 'dine-in';
  const source: OrderSource = input.source ?? 'kiosk';
  const dayKey = getShopDayKey();
  const counterKey = `daily_token_${dayKey}`;
  const normalizedPhone = normalizeIndianPhone(input.customerPhone);
  const cleanName = (input.customerName || 'Counter Guest').trim();
  const cleanPromoCode = input.promoCode?.trim().toUpperCase() || undefined;
  const parcelCharge =
    settings.parcelChargeEnabled && orderType === 'takeaway'
      ? Math.max(0, Number(settings.parcelChargePerOrder ?? 0))
      : 0;
  const cashierName = input.cashierName?.trim().slice(0, 40) || undefined;

  // Compute item qty counts for batch stock decrement
  const qtyByItemId = new Map<string, number>();
  for (const line of input.items) {
    if (line.menuItemId) {
      qtyByItemId.set(line.menuItemId, (qtyByItemId.get(line.menuItemId) ?? 0) + line.qty);
    }
  }

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();

    let promoObj: PromoCode | null = null;
    if (cleanPromoCode) {
      const pRows = await sql`SELECT * FROM sk_promos WHERE code = ${cleanPromoCode} LIMIT 1`;
      if (pRows[0]) promoObj = mapPgPromo(pRows[0]);
    }
    const promoDiscount = computePromoDiscount(promoObj, subtotal);
    const appliedPromoCode = promoDiscount > 0 ? promoObj?.code : undefined;

    let loyaltyEligible = false;
    if (normalizedPhone && input.applyLoyaltyReward) {
      const cRows = await sql`SELECT * FROM sk_customers WHERE phone = ${normalizedPhone} LIMIT 1`;
      if (cRows[0]) {
        const c = mapPgCustomer(cRows[0]);
        if (c.visits - c.rewardsRedeemed * 10 >= 10) {
          loyaltyEligible = true;
        }
      }
    }
    const loyaltyDiscount = loyaltyEligible ? computeLoyaltyTeaDiscount(input.items) : 0;

    const totalDiscount = Math.min(
      subtotal,
      manualDiscount + promoDiscount + loyaltyDiscount
    );
    const netAmount = Math.max(0, subtotal - totalDiscount) + parcelCharge;
    const taxRate = 0;
    const taxAmount = 0;
    const total = Math.round(netAmount * 100) / 100;
    const aggregatorFee =
      source === 'swiggy' || source === 'zomato'
        ? Math.round(total * ((settings.aggregatorCommissionPct || 0) / 100) * 100) / 100
        : 0;

    const counterRows = await sql`
      INSERT INTO sk_counters (id, value)
      VALUES (${counterKey}, 1)
      ON CONFLICT (id) DO UPDATE SET value = sk_counters.value + 1
      RETURNING value
    `;
    const tokenNumber = Number(counterRows[0]?.value ?? 1);
    const id = `SK-${dayKey}-${String(tokenNumber).padStart(3, '0')}`;
    const readyAt = status === 'ready' ? now : null;
    const voiceAnnouncedCount = status === 'ready' ? 1 : 0;

    const rows = await sql`
      INSERT INTO sk_orders (
        id, token_number, created_at, updated_at, ready_at,
        customer_name, customer_phone, table_label, order_type, source,
        items, order_note, subtotal, parcel_charge, discount,
        promo_code, promo_discount, loyalty_reward_applied, loyalty_discount,
        tax_rate, tax_amount, total, aggregator_fee, cashier_name,
        status, payment_status, payment_method, payment_split, upi_claimed, voice_announced_count
      ) VALUES (
        ${id}, ${tokenNumber}, ${now}, ${now}, ${readyAt},
        ${cleanName},
        ${normalizedPhone},
        ${input.tableLabel?.trim() || null},
        ${orderType},
        ${source},
        ${JSON.stringify(input.items)}::jsonb,
        ${(input.orderNote || '').trim()},
        ${subtotal}, ${parcelCharge}, ${totalDiscount},
        ${appliedPromoCode ?? null}, ${promoDiscount}, ${loyaltyEligible}, ${loyaltyDiscount},
        ${taxRate}, ${taxAmount}, ${total}, ${aggregatorFee}, ${cashierName ?? null},
        ${status},
        ${input.paymentStatus ?? 'unpaid'},
        ${input.paymentMethod ?? null},
        ${input.paymentSplit ? JSON.stringify(input.paymentSplit) : null}::jsonb,
        ${false},
        ${voiceAnnouncedCount}
      )
      RETURNING *
    `;

    // Decrement batch stock for finite items & auto-disable when 0
    for (const [menuItemId, orderedQty] of qtyByItemId.entries()) {
      await sql`
        UPDATE sk_menu_items
        SET
          remaining_stock = GREATEST(0, COALESCE(remaining_stock, daily_stock) - ${orderedQty}),
          available = CASE
            WHEN GREATEST(0, COALESCE(remaining_stock, daily_stock) - ${orderedQty}) <= 0 THEN FALSE
            ELSE available
          END
        WHERE id = ${menuItemId}
          AND daily_stock IS NOT NULL
          AND daily_stock > 0
      `;
    }

    if (appliedPromoCode && promoDiscount > 0) {
      await sql`
        UPDATE sk_promos
        SET
          redemptions = redemptions + 1,
          total_discount_given = total_discount_given + ${promoDiscount},
          total_revenue_generated = total_revenue_generated + ${total}
        WHERE code = ${appliedPromoCode}
      `;
    }

    let loyalty: CustomerLoyalty | null = null;
    if (normalizedPhone) {
      const redeemInc = loyaltyEligible ? 1 : 0;
      const custRows = await sql`
        INSERT INTO sk_customers (phone, name, visits, rewards_redeemed, total_spent, last_order_id, last_visit_at)
        VALUES (${normalizedPhone}, ${cleanName}, 1, ${redeemInc}, ${total}, ${id}, ${now})
        ON CONFLICT (phone) DO UPDATE SET
          name = CASE WHEN EXCLUDED.name <> 'Counter Guest' THEN EXCLUDED.name ELSE sk_customers.name END,
          visits = sk_customers.visits + 1,
          rewards_redeemed = sk_customers.rewards_redeemed + ${redeemInc},
          total_spent = sk_customers.total_spent + EXCLUDED.total_spent,
          last_order_id = EXCLUDED.last_order_id,
          last_visit_at = EXCLUDED.last_visit_at
        RETURNING *
      `;
      loyalty = custRows[0] ? mapPgCustomer(custRows[0]) : null;
    }

    return { order: mapPgOrder(rows[0]), customerLoyalty: loyalty };
  }

  return mutateLocalState((state) => {
    const promoObj = cleanPromoCode
      ? state.promos.find((p) => p.code === cleanPromoCode) ?? null
      : null;
    const promoDiscount = computePromoDiscount(promoObj, subtotal);
    const appliedPromoCode = promoDiscount > 0 ? promoObj?.code : undefined;

    const existingCust = normalizedPhone
      ? state.customers.find((c) => c.phone === normalizedPhone)
      : undefined;
    const loyaltyEligible = Boolean(
      existingCust &&
        input.applyLoyaltyReward &&
        existingCust.visits - existingCust.rewardsRedeemed * 10 >= 10
    );
    const loyaltyDiscount = loyaltyEligible ? computeLoyaltyTeaDiscount(input.items) : 0;

    const totalDiscount = Math.min(
      subtotal,
      manualDiscount + promoDiscount + loyaltyDiscount
    );
    const netAmount = Math.max(0, subtotal - totalDiscount) + parcelCharge;
    const taxRate = 0;
    const taxAmount = 0;
    const total = Math.round(netAmount * 100) / 100;
    const aggregatorFee =
      source === 'swiggy' || source === 'zomato'
        ? Math.round(total * ((settings.aggregatorCommissionPct || 0) / 100) * 100) / 100
        : 0;

    const tokenNumber = (state.dailyCounters[counterKey] ?? 0) + 1;
    state.dailyCounters[counterKey] = tokenNumber;
    const id = `SK-${dayKey}-${String(tokenNumber).padStart(3, '0')}`;

    const order: Order = {
      id,
      tokenNumber,
      createdAt: now,
      updatedAt: now,
      readyAt: status === 'ready' ? now : null,
      customerName: cleanName,
      customerPhone: normalizedPhone ?? undefined,
      tableLabel: input.tableLabel?.trim() || undefined,
      orderType,
      source,
      items: input.items,
      orderNote: (input.orderNote || '').trim(),
      subtotal,
      parcelCharge,
      discount: totalDiscount,
      promoCode: appliedPromoCode,
      promoDiscount,
      loyaltyRewardApplied: loyaltyEligible,
      loyaltyDiscount,
      taxRate,
      taxAmount,
      total,
      aggregatorFee,
      cashierName,
      status,
      paymentStatus: input.paymentStatus ?? 'unpaid',
      paymentMethod: input.paymentMethod ?? null,
      paymentSplit: input.paymentSplit,
      upiClaimed: false,
      voiceAnnouncedCount: status === 'ready' ? 1 : 0,
    };
    state.orders.unshift(order);

    // Decrement finite daily batch stock & auto-mark Sold Out at 0
    for (const item of state.menu) {
      if (item.dailyStock && item.dailyStock > 0) {
        const orderedQty = qtyByItemId.get(item.id) ?? 0;
        if (orderedQty > 0) {
          const currentRem = item.remainingStock ?? item.dailyStock;
          const nextRem = Math.max(0, currentRem - orderedQty);
          item.remainingStock = nextRem;
          if (nextRem <= 0) {
            item.available = false;
          }
        }
      }
    }

    if (promoObj && promoDiscount > 0) {
      promoObj.redemptions += 1;
      promoObj.totalDiscountGiven += promoDiscount;
      promoObj.totalRevenueGenerated += total;
    }

    let loyalty: CustomerLoyalty | null = null;
    if (normalizedPhone) {
      if (existingCust) {
        if (cleanName !== 'Counter Guest') existingCust.name = cleanName;
        existingCust.visits += 1;
        if (loyaltyEligible) existingCust.rewardsRedeemed += 1;
        existingCust.totalSpent += total;
        existingCust.lastOrderId = id;
        existingCust.lastVisitAt = now;
        loyalty = { ...existingCust };
      } else {
        loyalty = {
          phone: normalizedPhone,
          name: cleanName,
          visits: 1,
          rewardsRedeemed: 0,
          totalSpent: total,
          lastOrderId: id,
          lastVisitAt: now,
        };
        state.customers.unshift(loyalty);
      }
    }

    return { order, customerLoyalty: loyalty };
  });
}

export interface UpdateOrderPatch {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paymentSplit?: PaymentSplit;
  discount?: number;
  items?: OrderItem[];
  cancelReason?: string;
  reannounce?: boolean;
}

export async function updateOrder(id: string, patch: UpdateOrderPatch): Promise<Order | null> {
  const now = new Date().toISOString();

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const existingRows = await sql`SELECT * FROM sk_orders WHERE id = ${id} LIMIT 1`;
    if (existingRows.length === 0) return null;
    const current = mapPgOrder(existingRows[0]);

    const nextItems =
      Array.isArray(patch.items) && patch.items.length > 0 ? patch.items : current.items;
    const nextSubtotal = nextItems.reduce((s, item) => s + item.price * item.qty, 0);

    const nextStatus = patch.status ?? current.status;
    const becomesReady = nextStatus === 'ready' && current.status !== 'ready';
    const nextReadyAt = becomesReady ? now : current.readyAt;
    const nextVoiceCount =
      becomesReady || (patch.reannounce && nextStatus === 'ready')
        ? current.voiceAnnouncedCount + 1
        : current.voiceAnnouncedCount;

    const nextDiscount =
      patch.discount !== undefined
        ? Math.max(0, Math.min(nextSubtotal, Math.round(Number(patch.discount))))
        : Math.min(nextSubtotal, current.discount);
    const parcelCharge = current.parcelCharge ?? 0;
    const netAmount = Math.max(0, nextSubtotal - nextDiscount) + parcelCharge;
    const nextTaxAmount = 0;
    const nextTotal = Math.round(netAmount * 100) / 100;

    const nextCancelReason =
      patch.cancelReason !== undefined ? patch.cancelReason.trim() || null : current.cancelReason ?? null;
    const nextSplit =
      patch.paymentSplit !== undefined ? patch.paymentSplit : current.paymentSplit ?? null;

    const rows = await sql`
      UPDATE sk_orders SET
        items = ${JSON.stringify(nextItems)}::jsonb,
        subtotal = ${nextSubtotal},
        status = ${nextStatus},
        cancel_reason = ${nextCancelReason},
        payment_status = ${patch.paymentStatus ?? current.paymentStatus},
        payment_method = ${patch.paymentMethod !== undefined ? patch.paymentMethod : current.paymentMethod},
        payment_split = ${nextSplit ? JSON.stringify(nextSplit) : null}::jsonb,
        discount = ${nextDiscount},
        tax_amount = ${nextTaxAmount},
        total = ${nextTotal},
        ready_at = ${nextReadyAt},
        voice_announced_count = ${nextVoiceCount},
        updated_at = ${now}
      WHERE id = ${id}
      RETURNING *
    `;
    return mapPgOrder(rows[0]);
  }

  return mutateLocalState((state) => {
    const idx = state.orders.findIndex((o) => o.id === id);
    if (idx < 0) return null;
    const current = state.orders[idx];
    const nextItems =
      Array.isArray(patch.items) && patch.items.length > 0 ? patch.items : current.items;
    const nextSubtotal = nextItems.reduce((s, item) => s + item.price * item.qty, 0);

    const nextStatus = patch.status ?? current.status;
    const becomesReady = nextStatus === 'ready' && current.status !== 'ready';
    const nextReadyAt = becomesReady ? now : current.readyAt;
    const nextVoiceCount =
      becomesReady || (patch.reannounce && nextStatus === 'ready')
        ? current.voiceAnnouncedCount + 1
        : current.voiceAnnouncedCount;

    const nextDiscount =
      patch.discount !== undefined
        ? Math.max(0, Math.min(nextSubtotal, Math.round(Number(patch.discount))))
        : Math.min(nextSubtotal, current.discount);
    const parcelCharge = current.parcelCharge ?? 0;
    const netAmount = Math.max(0, nextSubtotal - nextDiscount) + parcelCharge;
    const nextTaxAmount = 0;
    const nextTotal = Math.round(netAmount * 100) / 100;

    const updated: Order = {
      ...current,
      items: nextItems,
      subtotal: nextSubtotal,
      status: nextStatus,
      cancelReason:
        patch.cancelReason !== undefined ? patch.cancelReason.trim() || undefined : current.cancelReason,
      paymentStatus: patch.paymentStatus ?? current.paymentStatus,
      paymentMethod:
        patch.paymentMethod !== undefined ? patch.paymentMethod : current.paymentMethod,
      paymentSplit: patch.paymentSplit !== undefined ? patch.paymentSplit : current.paymentSplit,
      discount: nextDiscount,
      taxAmount: nextTaxAmount,
      total: nextTotal,
      readyAt: nextReadyAt,
      voiceAnnouncedCount: nextVoiceCount,
      updatedAt: now,
    };
    state.orders[idx] = updated;
    return updated;
  });
}

export async function listCustomers(): Promise<CustomerLoyalty[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM sk_customers
      ORDER BY last_visit_at DESC
      LIMIT 500
    `;
    return rows.map(mapPgCustomer);
  }
  const state = await readLocalState();
  return [...state.customers].sort(
    (a, b) => new Date(b.lastVisitAt).getTime() - new Date(a.lastVisitAt).getTime()
  );
}

export async function listExpenses(): Promise<PettyExpense[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM sk_expenses
      ORDER BY created_at DESC
      LIMIT 300
    `;
    return rows.map(mapPgExpense);
  }
  const state = await readLocalState();
  return [...state.expenses].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function addExpense(input: {
  category: string;
  description: string;
  amount: number;
  paidFromCash?: boolean;
}): Promise<PettyExpense> {
  const expense: PettyExpense = {
    id: `exp-${Date.now()}`,
    createdAt: new Date().toISOString(),
    category: input.category.trim() || 'Supplies',
    description: input.description.trim(),
    amount: Math.max(0, Math.round(Number(input.amount) * 100) / 100),
    paidFromCash: input.paidFromCash ?? true,
  };

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      INSERT INTO sk_expenses (id, created_at, category, description, amount, paid_from_cash)
      VALUES (${expense.id}, ${expense.createdAt}, ${expense.category}, ${expense.description}, ${expense.amount}, ${expense.paidFromCash})
      RETURNING *
    `;
    return mapPgExpense(rows[0]);
  }

  return mutateLocalState((state) => {
    state.expenses.unshift(expense);
    return expense;
  });
}

export async function deleteExpense(id: string): Promise<boolean> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`DELETE FROM sk_expenses WHERE id = ${id} RETURNING id`;
    return rows.length > 0;
  }
  return mutateLocalState((state) => {
    const before = state.expenses.length;
    state.expenses = state.expenses.filter((e) => e.id !== id);
    return state.expenses.length < before;
  });
}

export async function listPromos(): Promise<PromoCode[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`SELECT * FROM sk_promos ORDER BY code ASC`;
    return rows.map(mapPgPromo);
  }
  const state = await readLocalState();
  return [...state.promos].sort((a, b) => a.code.localeCompare(b.code));
}

export async function upsertPromo(input: {
  code: string;
  discountType?: 'flat' | 'percent';
  discountValue?: number;
  minOrder?: number;
  active?: boolean;
}): Promise<PromoCode> {
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) throw new Error('Valid promo code required');

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      INSERT INTO sk_promos (code, discount_type, discount_value, min_order, active)
      VALUES (
        ${code},
        ${input.discountType ?? 'flat'},
        ${Math.max(1, Number(input.discountValue ?? 10))},
        ${Math.max(0, Number(input.minOrder ?? 0))},
        ${input.active ?? true}
      )
      ON CONFLICT (code) DO UPDATE SET
        discount_type = EXCLUDED.discount_type,
        discount_value = EXCLUDED.discount_value,
        min_order = EXCLUDED.min_order,
        active = EXCLUDED.active
      RETURNING *
    `;
    return mapPgPromo(rows[0]);
  }

  return mutateLocalState((state) => {
    const idx = state.promos.findIndex((p) => p.code === code);
    if (idx >= 0) {
      state.promos[idx] = {
        ...state.promos[idx],
        discountType: input.discountType ?? state.promos[idx].discountType,
        discountValue:
          input.discountValue !== undefined
            ? Math.max(1, Number(input.discountValue))
            : state.promos[idx].discountValue,
        minOrder:
          input.minOrder !== undefined
            ? Math.max(0, Number(input.minOrder))
            : state.promos[idx].minOrder,
        active: input.active ?? state.promos[idx].active,
      };
      return state.promos[idx];
    }
    const created: PromoCode = {
      code,
      discountType: input.discountType ?? 'flat',
      discountValue: Math.max(1, Number(input.discountValue ?? 10)),
      minOrder: Math.max(0, Number(input.minOrder ?? 0)),
      active: input.active ?? true,
      redemptions: 0,
      totalDiscountGiven: 0,
      totalRevenueGenerated: 0,
    };
    state.promos.push(created);
    return created;
  });
}

export async function deletePromo(code: string): Promise<boolean> {
  const clean = code.trim().toUpperCase();
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`DELETE FROM sk_promos WHERE code = ${clean} RETURNING code`;
    return rows.length > 0;
  }
  return mutateLocalState((state) => {
    const before = state.promos.length;
    state.promos = state.promos.filter((p) => p.code !== clean);
    return state.promos.length < before;
  });
}

export async function validatePromoPreview(
  rawCode: string,
  subtotal: number
): Promise<{ valid: boolean; discount: number; promo?: PromoCode; reason?: string }> {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) return { valid: false, discount: 0, reason: 'Enter a promo code' };
  const promos = await listPromos();
  const promo = promos.find((p) => p.code === clean);
  if (!promo || !promo.active) {
    return { valid: false, discount: 0, reason: 'Promo code is invalid or inactive' };
  }
  if (subtotal < promo.minOrder) {
    return {
      valid: false,
      discount: 0,
      reason: `Minimum order ₹${promo.minOrder} required`,
    };
  }
  return {
    valid: true,
    discount: computePromoDiscount(promo, subtotal),
    promo,
  };
}

export async function resetDemoMenu(): Promise<MenuItem[]> {
  const seed = createSeedMenu();
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    await sql`
      INSERT INTO sk_menu_items (
        id, section, section_ta, name, name_ta, price, dietary, is_addon,
        available, featured, verification_note, verified, sort_order,
        upsell_for_sections, addon_sections
      )
      SELECT
        id, section, "sectionTa", name, "nameTa", price, dietary, "isAddon",
        available, featured, "verificationNote", verified, "sortOrder",
        "upsellForSections", "addonSections"
      FROM jsonb_to_recordset(${JSON.stringify(seed)}::jsonb) AS x(
        id TEXT,
        section TEXT,
        "sectionTa" TEXT,
        name TEXT,
        "nameTa" TEXT,
        price INTEGER,
        dietary TEXT,
        "isAddon" BOOLEAN,
        available BOOLEAN,
        featured BOOLEAN,
        "verificationNote" TEXT,
        verified BOOLEAN,
        "sortOrder" INTEGER,
        "upsellForSections" JSONB,
        "addonSections" JSONB
      )
      ON CONFLICT (id) DO NOTHING
    `;
    return listMenuItems();
  }

  return mutateLocalState((state) => {
    const existingIds = new Set(state.menu.map((m) => m.id));
    for (const item of seed) {
      if (!existingIds.has(item.id)) {
        state.menu.push(item);
      }
    }
    return state.menu;
  });
}

export async function listSuppliers(): Promise<SupplierEntry[]> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM sk_suppliers
      ORDER BY created_at DESC
      LIMIT 300
    `;
    return rows.map(mapPgSupplier);
  }
  const state = await readLocalState();
  return [...state.suppliers].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function addSupplierEntry(input: {
  vendorName: string;
  category: string;
  quantityDesc: string;
  totalAmount: number;
  paidAmount: number;
  notes?: string;
}): Promise<SupplierEntry> {
  const totalAmount = Math.max(0, Math.round(Number(input.totalAmount) * 100) / 100);
  const paidAmount = Math.min(
    totalAmount,
    Math.max(0, Math.round(Number(input.paidAmount) * 100) / 100)
  );
  const entry: SupplierEntry = {
    id: `sup-${Date.now()}`,
    createdAt: new Date().toISOString(),
    vendorName: input.vendorName.trim(),
    category: input.category.trim() || 'Milk & Dairy',
    quantityDesc: input.quantityDesc.trim() || '-',
    totalAmount,
    paidAmount,
    notes: input.notes?.trim() || undefined,
  };

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      INSERT INTO sk_suppliers (id, created_at, vendor_name, category, quantity_desc, total_amount, paid_amount, notes)
      VALUES (${entry.id}, ${entry.createdAt}, ${entry.vendorName}, ${entry.category}, ${entry.quantityDesc}, ${entry.totalAmount}, ${entry.paidAmount}, ${entry.notes ?? null})
      RETURNING *
    `;
    return mapPgSupplier(rows[0]);
  }

  return mutateLocalState((state) => {
    state.suppliers.unshift(entry);
    return entry;
  });
}

export async function paySupplierBalance(id: string, addPaidAmount: number): Promise<SupplierEntry | null> {
  const delta = Math.max(0, Math.round(Number(addPaidAmount) * 100) / 100);
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      UPDATE sk_suppliers
      SET paid_amount = LEAST(total_amount, paid_amount + ${delta})
      WHERE id = ${id}
      RETURNING *
    `;
    return rows[0] ? mapPgSupplier(rows[0]) : null;
  }
  return mutateLocalState((state) => {
    const idx = state.suppliers.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const nextPaid = Math.min(state.suppliers[idx].totalAmount, state.suppliers[idx].paidAmount + delta);
    state.suppliers[idx] = { ...state.suppliers[idx], paidAmount: nextPaid };
    return state.suppliers[idx];
  });
}

export async function deleteSupplierEntry(id: string): Promise<boolean> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`DELETE FROM sk_suppliers WHERE id = ${id} RETURNING id`;
    return rows.length > 0;
  }
  return mutateLocalState((state) => {
    const before = state.suppliers.length;
    state.suppliers = state.suppliers.filter((s) => s.id !== id);
    return state.suppliers.length < before;
  });
}

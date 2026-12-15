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
  ShopSettings,
  StoreHealth,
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
  // Format YYYYMMDD in Asia/Kolkata so daily tokens reset at midnight IST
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
    // Ignore concurrent DDL duplicate-object race codes in serverless cold starts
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
          name TEXT NOT NULL,
          price INTEGER NOT NULL,
          dietary TEXT NOT NULL DEFAULT 'veg',
          is_addon BOOLEAN NOT NULL DEFAULT FALSE,
          available BOOLEAN NOT NULL DEFAULT TRUE,
          featured BOOLEAN NOT NULL DEFAULT FALSE,
          verification_note TEXT,
          verified BOOLEAN NOT NULL DEFAULT TRUE,
          sort_order INTEGER NOT NULL DEFAULT 0
        )
      `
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
          tax_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
          tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          total DOUBLE PRECISION NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          payment_status TEXT NOT NULL DEFAULT 'unpaid',
          payment_method TEXT,
          payment_split JSONB,
          voice_announced_count INTEGER NOT NULL DEFAULT 0
        )
      `
    );

    // Ensure new columns exist on already-created tables
    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS table_label TEXT`);
    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS cancel_reason TEXT`);
    await runDdlSafe(() => sql`ALTER TABLE sk_orders ADD COLUMN IF NOT EXISTS payment_split JSONB`);

    await runDdlSafe(
      () => sql`
        CREATE TABLE IF NOT EXISTS sk_customers (
          phone TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          visits INTEGER NOT NULL DEFAULT 1,
          total_spent DOUBLE PRECISION NOT NULL DEFAULT 0,
          last_order_id TEXT NOT NULL,
          last_visit_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
          id, section, name, price, dietary, is_addon,
          available, featured, verification_note, verified, sort_order
        )
        SELECT
          id, section, name, price, dietary, "isAddon",
          available, featured, "verificationNote", verified, "sortOrder"
        FROM jsonb_to_recordset(${JSON.stringify(seed)}::jsonb) AS x(
          id TEXT,
          section TEXT,
          name TEXT,
          price INTEGER,
          dietary TEXT,
          "isAddon" BOOLEAN,
          available BOOLEAN,
          featured BOOLEAN,
          "verificationNote" TEXT,
          verified BOOLEAN,
          "sortOrder" INTEGER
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

// Local JSON fallback for zero-config local testing before linking Neon Postgres
interface LocalState {
  menu: MenuItem[];
  orders: Order[];
  customers: CustomerLoyalty[];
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
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      dailyCounters: parsed.dailyCounters ?? {},
    };
  } catch {
    const initial: LocalState = {
      menu: createSeedMenu(),
      orders: [],
      customers: [],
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

function mapPgMenuItem(row: Record<string, unknown>): MenuItem {
  return {
    id: String(row.id),
    section: String(row.section),
    name: String(row.name),
    price: Number(row.price),
    dietary: (row.dietary as MenuItem['dietary']) || 'veg',
    isAddon: Boolean(row.is_addon),
    available: Boolean(row.available),
    featured: Boolean(row.featured),
    verificationNote: row.verification_note ? String(row.verification_note) : null,
    verified: Boolean(row.verified),
    sortOrder: Number(row.sort_order ?? 0),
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
    discount: Number(row.discount ?? 0),
    taxRate: Number(row.tax_rate ?? 0),
    taxAmount: Number(row.tax_amount ?? 0),
    total: Number(row.total),
    status: (row.status as OrderStatus) || 'pending',
    paymentStatus: (row.payment_status as PaymentStatus) || 'unpaid',
    paymentMethod: row.payment_method ? (row.payment_method as PaymentMethod) : null,
    paymentSplit: rawSplit ? (rawSplit as PaymentSplit) : undefined,
    voiceAnnouncedCount: Number(row.voice_announced_count ?? 0),
  };
}

function mapPgCustomer(row: Record<string, unknown>): CustomerLoyalty {
  return {
    phone: String(row.phone),
    name: String(row.name),
    visits: Number(row.visits ?? 1),
    totalSpent: Number(row.total_spent ?? 0),
    lastOrderId: String(row.last_order_id),
    lastVisitAt: new Date(String(row.last_visit_at)).toISOString(),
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
  };

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`
      INSERT INTO sk_menu_items (
        id, section, name, price, dietary, is_addon,
        available, featured, verification_note, verified, sort_order
      ) VALUES (
        ${item.id}, ${item.section}, ${item.name}, ${item.price},
        ${item.dietary}, ${item.isAddon}, ${item.available},
        ${item.featured}, ${item.verificationNote}, ${item.verified}, ${item.sortOrder}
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
        sort_order = EXCLUDED.sort_order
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
    };
    const rows = await sql`
      UPDATE sk_menu_items SET
        section = ${next.section},
        name = ${next.name},
        price = ${next.price},
        dietary = ${next.dietary},
        is_addon = ${next.isAddon},
        available = ${next.available},
        featured = ${next.featured},
        verification_note = ${next.verificationNote},
        verified = ${next.verified},
        sort_order = ${next.sortOrder}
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
    };
    state.menu[idx] = next;
    return next;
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

export async function getSettings(): Promise<ShopSettings> {
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    const rows = await sql`SELECT data FROM sk_settings WHERE id = 'default' LIMIT 1`;
    if (rows.length === 0) return { ...DEFAULT_SETTINGS };
    const raw = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
    return { ...DEFAULT_SETTINGS, ...(raw as Partial<ShopSettings>) };
  }
  const state = await readLocalState();
  return state.settings;
}

export async function updateSettings(patch: Partial<ShopSettings>): Promise<ShopSettings> {
  const current = await getSettings();
  const next: ShopSettings = {
    ...current,
    ...patch,
    gstRate: patch.gstRate !== undefined ? Math.max(0, Number(patch.gstRate)) : current.gstRate,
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

export interface CreateOrderInput {
  customerName?: string;
  customerPhone?: string;
  tableLabel?: string;
  orderType?: OrderType;
  source?: OrderSource;
  items: OrderItem[];
  orderNote?: string;
  discount?: number;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paymentSplit?: PaymentSplit;
  status?: OrderStatus;
}

export async function createOrder(
  input: CreateOrderInput
): Promise<{ order: Order; customerLoyalty?: CustomerLoyalty | null }> {
  const settings = await getSettings();
  const subtotal = input.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = Math.max(0, Math.min(subtotal, Math.round(Number(input.discount ?? 0))));
  const taxable = Math.max(0, subtotal - discount);
  const taxRate = settings.gstRate;
  const taxAmount = Math.round(((taxable * taxRate) / 100) * 100) / 100;
  const total = Math.round((taxable + taxAmount) * 100) / 100;
  const now = new Date().toISOString();
  const status: OrderStatus = input.status ?? 'pending';
  const dayKey = getShopDayKey();
  const counterKey = `daily_token_${dayKey}`;
  const normalizedPhone = normalizeIndianPhone(input.customerPhone);
  const cleanName = (input.customerName || 'Counter Guest').trim();

  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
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
        items, order_note, subtotal, discount, tax_rate, tax_amount, total,
        status, payment_status, payment_method, payment_split, voice_announced_count
      ) VALUES (
        ${id}, ${tokenNumber}, ${now}, ${now}, ${readyAt},
        ${cleanName},
        ${normalizedPhone},
        ${input.tableLabel?.trim() || null},
        ${input.orderType ?? 'dine-in'},
        ${input.source ?? 'kiosk'},
        ${JSON.stringify(input.items)}::jsonb,
        ${(input.orderNote || '').trim()},
        ${subtotal}, ${discount}, ${taxRate}, ${taxAmount}, ${total},
        ${status},
        ${input.paymentStatus ?? 'unpaid'},
        ${input.paymentMethod ?? null},
        ${input.paymentSplit ? JSON.stringify(input.paymentSplit) : null}::jsonb,
        ${voiceAnnouncedCount}
      )
      RETURNING *
    `;

    let loyalty: CustomerLoyalty | null = null;
    if (normalizedPhone) {
      const custRows = await sql`
        INSERT INTO sk_customers (phone, name, visits, total_spent, last_order_id, last_visit_at)
        VALUES (${normalizedPhone}, ${cleanName}, 1, ${total}, ${id}, ${now})
        ON CONFLICT (phone) DO UPDATE SET
          name = CASE WHEN EXCLUDED.name <> 'Counter Guest' THEN EXCLUDED.name ELSE sk_customers.name END,
          visits = sk_customers.visits + 1,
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
      orderType: input.orderType ?? 'dine-in',
      source: input.source ?? 'kiosk',
      items: input.items,
      orderNote: (input.orderNote || '').trim(),
      subtotal,
      discount,
      taxRate,
      taxAmount,
      total,
      status,
      paymentStatus: input.paymentStatus ?? 'unpaid',
      paymentMethod: input.paymentMethod ?? null,
      paymentSplit: input.paymentSplit,
      voiceAnnouncedCount: status === 'ready' ? 1 : 0,
    };
    state.orders.unshift(order);

    let loyalty: CustomerLoyalty | null = null;
    if (normalizedPhone) {
      const existing = state.customers.find((c) => c.phone === normalizedPhone);
      if (existing) {
        if (cleanName !== 'Counter Guest') existing.name = cleanName;
        existing.visits += 1;
        existing.totalSpent += total;
        existing.lastOrderId = id;
        existing.lastVisitAt = now;
        loyalty = { ...existing };
      } else {
        loyalty = {
          phone: normalizedPhone,
          name: cleanName,
          visits: 1,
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
    const taxable = Math.max(0, nextSubtotal - nextDiscount);
    const nextTaxAmount = Math.round(((taxable * current.taxRate) / 100) * 100) / 100;
    const nextTotal = Math.round((taxable + nextTaxAmount) * 100) / 100;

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
    const taxable = Math.max(0, nextSubtotal - nextDiscount);
    const nextTaxAmount = Math.round(((taxable * current.taxRate) / 100) * 100) / 100;
    const nextTotal = Math.round((taxable + nextTaxAmount) * 100) / 100;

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

export async function resetDemoMenu(): Promise<MenuItem[]> {
  const seed = createSeedMenu();
  if (getDatabaseUrl()) {
    await ensurePgSchema();
    const sql = getSql();
    await sql`
      INSERT INTO sk_menu_items (
        id, section, name, price, dietary, is_addon,
        available, featured, verification_note, verified, sort_order
      )
      SELECT
        id, section, name, price, dietary, "isAddon",
        available, featured, "verificationNote", verified, "sortOrder"
      FROM jsonb_to_recordset(${JSON.stringify(seed)}::jsonb) AS x(
        id TEXT,
        section TEXT,
        name TEXT,
        price INTEGER,
        dietary TEXT,
        "isAddon" BOOLEAN,
        available BOOLEAN,
        featured BOOLEAN,
        "verificationNote" TEXT,
        verified BOOLEAN,
        "sortOrder" INTEGER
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

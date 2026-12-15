import { NextResponse } from 'next/server';
import { metric } from '@vercel/functions';
import { isStaffAuthorized } from '@/lib/auth';
import { createOrder, getSettings, listMenuItems, listOrders } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import type {
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentSplit,
  PaymentStatus,
} from '@/lib/types';

function redactOrderForPublic(order: Order): Order {
  return {
    ...order,
    customerPhone: undefined,
    paymentSplit: undefined,
    cancelReason: undefined,
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get('limit') ?? '200');
    const limit = Number.isFinite(limitParam) ? Math.min(500, Math.max(1, limitParam)) : 200;
    const scope = searchParams.get('scope') === 'active' ? 'active' : 'all';

    const [orders, settings] = await Promise.all([
      listOrders(limit, scope),
      getSettings(),
    ]);
    const isStaff = isStaffAuthorized(req, settings.staffPin, settings.requirePin);
    const safeOrders = isStaff ? orders : orders.map(redactOrderForPublic);

    return NextResponse.json(
      { orders: safeOrders, serverTime: new Date().toISOString() },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          'CDN-Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('GET /api/orders error:', error);
    return NextResponse.json({ error: 'Failed to load orders' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const startedAt = performance.now();
  try {
    const body = (await req.json()) as {
      customerName?: string;
      customerPhone?: string;
      tableLabel?: string;
      orderType?: OrderType;
      source?: OrderSource;
      items?: Array<{
        menuItemId?: string;
        name?: string;
        section?: string;
        price?: number;
        qty?: number;
        notes?: string[];
        customNote?: string;
      }>;
      orderNote?: string;
      discount?: number;
      promoCode?: string;
      applyLoyaltyReward?: boolean;
      paymentStatus?: PaymentStatus;
      paymentMethod?: PaymentMethod;
      paymentSplit?: PaymentSplit;
      status?: OrderStatus;
    };

    const source: OrderSource = body.source ?? 'kiosk';
    const staffPrivileged =
      source === 'pos' ||
      body.paymentStatus === 'paid' ||
      Number(body.discount ?? 0) > 0 ||
      (body.status !== undefined && body.status !== 'pending');

    if (staffPrivileged) {
      const settings = await getSettings();
      if (!isStaffAuthorized(req, settings.staffPin, settings.requirePin)) {
        return NextResponse.json({ error: 'Staff authentication required' }, { status: 401 });
      }
    } else {
      const ip = getClientIp(req);
      const rl = checkRateLimit(`create-order:${ip}`, 25, 60_000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many orders from this device. Please wait a moment.' },
          { status: 429 }
        );
      }
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'At least one item is required' },
        { status: 400 }
      );
    }

    if (body.items.length > 40) {
      return NextResponse.json(
        { error: 'Maximum 40 line items allowed per order' },
        { status: 400 }
      );
    }

    const menuItems = await listMenuItems();
    const menuById = new Map(menuItems.map((m) => [m.id, m]));

    const normalizedItems: OrderItem[] = [];
    for (const raw of body.items) {
      const qty = Math.min(50, Math.max(1, Math.round(Number(raw.qty ?? 1))));
      const cleanCustomNote = raw.customNote?.trim().slice(0, 120) || undefined;
      const matched = raw.menuItemId ? menuById.get(raw.menuItemId) : undefined;
      if (matched) {
        normalizedItems.push({
          menuItemId: matched.id,
          name: matched.name,
          section: matched.section,
          price: matched.price,
          qty,
          notes: Array.isArray(raw.notes) ? raw.notes.slice(0, 10).map(String) : [],
          customNote: cleanCustomNote,
        });
      } else if (raw.name?.trim() && raw.price !== undefined) {
        normalizedItems.push({
          menuItemId: raw.menuItemId || `custom-${Date.now()}`,
          name: raw.name.trim().slice(0, 80),
          section: raw.section?.trim().slice(0, 50) || 'Counter Custom',
          price: Math.max(0, Math.min(5000, Math.round(Number(raw.price)))),
          qty,
          notes: Array.isArray(raw.notes) ? raw.notes.slice(0, 10).map(String) : [],
          customNote: cleanCustomNote,
        });
      }
    }

    if (normalizedItems.length === 0) {
      return NextResponse.json(
        { error: 'No valid menu items provided' },
        { status: 400 }
      );
    }

    const result = await createOrder({
      customerName: body.customerName?.slice(0, 60),
      customerPhone: body.customerPhone,
      tableLabel: body.tableLabel?.slice(0, 30),
      orderType: body.orderType ?? 'dine-in',
      source,
      items: normalizedItems,
      orderNote: body.orderNote?.slice(0, 200),
      discount: staffPrivileged ? body.discount : 0,
      promoCode: body.promoCode,
      applyLoyaltyReward: Boolean(body.applyLoyaltyReward),
      paymentStatus: staffPrivileged ? body.paymentStatus : 'unpaid',
      paymentMethod: staffPrivileged ? body.paymentMethod : null,
      paymentSplit: staffPrivileged ? body.paymentSplit : undefined,
      status: staffPrivileged ? body.status : 'pending',
    });

    metric('orders.created', 1, { outcome: 'success', source });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    metric('orders.created', 1, { outcome: 'error', source: 'unknown' });
    console.error('POST /api/orders error:', error);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  } finally {
    metric('orders.create_ms', Math.round(performance.now() - startedAt));
  }
}

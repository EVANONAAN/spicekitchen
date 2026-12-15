import { NextResponse } from 'next/server';
import { metric } from '@vercel/functions';
import { isStaffAuthorized } from '@/lib/auth';
import { createOrder, getSettings, listMenuItems, listOrders } from '@/lib/db';
import type {
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentSplit,
  PaymentStatus,
} from '@/lib/types';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get('limit') ?? '200');
    const limit = Number.isFinite(limitParam) ? Math.min(500, Math.max(1, limitParam)) : 200;
    const scope = searchParams.get('scope') === 'active' ? 'active' : 'all';
    const orders = await listOrders(limit, scope);
    return NextResponse.json(
      { orders, serverTime: new Date().toISOString() },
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
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'At least one item is required' },
        { status: 400 }
      );
    }

    const menuItems = await listMenuItems();
    const menuById = new Map(menuItems.map((m) => [m.id, m]));

    const normalizedItems: OrderItem[] = [];
    for (const raw of body.items) {
      const qty = Math.max(1, Math.round(Number(raw.qty ?? 1)));
      const matched = raw.menuItemId ? menuById.get(raw.menuItemId) : undefined;
      if (matched) {
        normalizedItems.push({
          menuItemId: matched.id,
          name: matched.name,
          section: matched.section,
          price: matched.price,
          qty,
          notes: Array.isArray(raw.notes) ? raw.notes.map(String) : [],
          customNote: raw.customNote?.trim() || undefined,
        });
      } else if (raw.name?.trim() && raw.price !== undefined) {
        normalizedItems.push({
          menuItemId: raw.menuItemId || `custom-${Date.now()}`,
          name: raw.name.trim(),
          section: raw.section?.trim() || 'Counter Custom',
          price: Math.max(0, Math.round(Number(raw.price))),
          qty,
          notes: Array.isArray(raw.notes) ? raw.notes.map(String) : [],
          customNote: raw.customNote?.trim() || undefined,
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
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      tableLabel: body.tableLabel,
      orderType: body.orderType ?? 'dine-in',
      source,
      items: normalizedItems,
      orderNote: body.orderNote,
      discount: staffPrivileged ? body.discount : 0,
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

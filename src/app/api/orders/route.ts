import { NextResponse } from 'next/server';
import { metric } from '@vercel/functions';
import { getAuthorizedRole, isStaffAuthorized, requireRoleResponse } from '@/lib/auth';
import {
  createOrder,
  getSettings,
  listMenuItems,
  listOrders,
  OutOfStockError,
} from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isSectionOpenNow } from '@/lib/translations';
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
    const limit = Number.isFinite(limitParam) ? Math.min(2000, Math.max(1, limitParam)) : 200;
    const scope = searchParams.get('scope') === 'active' ? 'active' : 'all';
    const from = searchParams.get('from') || undefined;
    const to = searchParams.get('to') || undefined;

    const [orders, settings] = await Promise.all([
      listOrders(limit, scope, from, to),
      getSettings(),
    ]);
    const isStaff = isStaffAuthorized(
      req,
      settings.staffPin,
      settings.requirePin,
      settings.ownerPin
    );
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
      clientRequestId?: string;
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
      comboIds?: string[];
      applyLoyaltyReward?: boolean;
      paymentStatus?: PaymentStatus;
      paymentMethod?: PaymentMethod;
      paymentSplit?: PaymentSplit;
      cashierName?: string;
      status?: OrderStatus;
      billDate?: string;
    };

    const settings = await getSettings();
    const source: OrderSource = body.source ?? 'kiosk';
    const staffPrivileged =
      source === 'pos' ||
      source === 'swiggy' ||
      source === 'zomato' ||
      body.paymentMethod === 'khata' ||
      body.paymentStatus === 'paid' ||
      Number(body.discount ?? 0) > 0 ||
      (body.status !== undefined && body.status !== 'pending');

    const role = getAuthorizedRole(
      req,
      settings.staffPin,
      settings.ownerPin,
      settings.requirePin
    );

    if (staffPrivileged) {
      const denied = requireRoleResponse(req, settings, 'staff');
      if (denied) return denied;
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

    if (body.paymentMethod === 'khata') {
      const digits = (body.customerPhone ?? '').replace(/\D/g, '');
      if (digits.length < 10) {
        return NextResponse.json(
          { error: '10-digit mobile number is required for Monthly Khata Tab orders' },
          { status: 400 }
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
    const requestedTotals = new Map<string, number>();
    for (const raw of body.items) {
      const qty = Math.min(100, Math.max(1, Math.round(Number(raw.qty ?? 1))));
      const cleanCustomNote = raw.customNote?.trim().slice(0, 120) || undefined;
      const matched = raw.menuItemId ? menuById.get(raw.menuItemId) : undefined;
      if (matched) {
        if (!staffPrivileged && !isSectionOpenNow(settings.sectionSchedules?.[matched.section])) {
          return NextResponse.json(
            { error: `${matched.section} is currently outside service hours` },
            { status: 400 }
          );
        }
        const totalForItem = (requestedTotals.get(matched.id) ?? 0) + qty;
        requestedTotals.set(matched.id, totalForItem);
        if (!matched.available) {
          return NextResponse.json(
            { error: `${matched.name} is currently Sold Out` },
            { status: 400 }
          );
        }
        if (
          matched.dailyStock !== null &&
          matched.dailyStock !== undefined &&
          matched.dailyStock > 0
        ) {
          const rem = matched.remainingStock ?? matched.dailyStock;
          if (totalForItem > rem) {
            return NextResponse.json(
              { error: `Only ${rem} left for ${matched.name} today` },
              { status: 400 }
            );
          }
        }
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
        if (!staffPrivileged) {
          return NextResponse.json(
            { error: 'Invalid menu item: custom uncatalogued items are not allowed.' },
            { status: 400 }
          );
        }
        const customPrice = Math.max(0, Math.min(5000, Math.round(Number(raw.price))));
        if (customPrice <= 0 && role !== 'owner') {
          return NextResponse.json(
            { error: 'Owner PIN required for zero-rupee custom items.' },
            { status: 403 }
          );
        }
        normalizedItems.push({
          menuItemId: raw.menuItemId || `custom-${Date.now()}`,
          name: raw.name.trim().slice(0, 80),
          section: raw.section?.trim().slice(0, 50) || 'Counter Custom',
          price: customPrice,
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
      clientRequestId: body.clientRequestId,
      customerName: body.customerName?.slice(0, 60),
      customerPhone: body.customerPhone,
      tableLabel: body.tableLabel?.slice(0, 30),
      orderType: body.orderType ?? 'dine-in',
      source,
      items: normalizedItems,
      orderNote: body.orderNote?.slice(0, 200),
      discount: staffPrivileged ? body.discount : 0,
      promoCode: body.promoCode,
      comboIds: Array.isArray(body.comboIds) ? body.comboIds.slice(0, 10).map(String) : undefined,
      applyLoyaltyReward: Boolean(body.applyLoyaltyReward),
      paymentStatus: staffPrivileged ? body.paymentStatus : 'unpaid',
      paymentMethod: staffPrivileged ? body.paymentMethod : null,
      paymentSplit: staffPrivileged ? body.paymentSplit : undefined,
      cashierName: staffPrivileged ? body.cashierName : undefined,
      status: staffPrivileged ? body.status : 'pending',
      billDate: staffPrivileged ? body.billDate : undefined,
    });

    metric('orders.created', 1, { outcome: 'success', source });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof OutOfStockError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    metric('orders.created', 1, { outcome: 'error', source: 'unknown' });
    console.error('POST /api/orders error:', error);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  } finally {
    metric('orders.create_ms', Math.round(performance.now() - startedAt));
  }
}

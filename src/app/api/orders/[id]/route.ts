import { NextResponse, type NextRequest } from 'next/server';
import { metric } from '@vercel/functions';
import { getAuthorizedRole, requireRoleResponse } from '@/lib/auth';
import { getSettings, listMenuItems, updateOrder } from '@/lib/db';
import type {
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentSplit,
  PaymentStatus,
} from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'staff');
    if (denied) return denied;

    const { id } = await context.params;
    const body = (await req.json()) as {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      paymentMethod?: PaymentMethod;
      paymentSplit?: PaymentSplit;
      discount?: number;
      cancelReason?: string;
      customerPhone?: string;
      reannounce?: boolean;
      billDate?: string;
      items?: Array<{
        menuItemId?: string;
        name?: string;
        section?: string;
        price?: number;
        qty?: number;
        notes?: string[];
        customNote?: string;
      }>;
    };

    if (body.status === 'cancelled' && !body.cancelReason?.trim()) {
      return NextResponse.json(
        { error: 'Cancellation reason is required' },
        { status: 400 }
      );
    }

    let normalizedItems: OrderItem[] | undefined;
    if (Array.isArray(body.items) && body.items.length > 0) {
      const role = getAuthorizedRole(
        req,
        settings.staffPin,
        settings.ownerPin,
        settings.requirePin
      );
      const menu = await listMenuItems();
      const menuById = new Map(menu.map((m) => [m.id, m]));
      normalizedItems = [];
      for (const raw of body.items) {
        const qty = Math.min(100, Math.max(1, Math.round(Number(raw.qty ?? 1))));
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
          if (role !== 'owner') {
            return NextResponse.json(
              { error: 'Only catalog menu items can be edited by staff (Owner PIN required for custom prices).' },
              { status: 403 }
            );
          }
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
        return NextResponse.json({ error: 'At least one valid item is required' }, { status: 400 });
      }
    }

    const order = await updateOrder(id, {
      status: body.status,
      paymentStatus: body.paymentStatus,
      paymentMethod: body.paymentMethod,
      paymentSplit: body.paymentSplit,
      discount: body.discount,
      cancelReason: body.cancelReason,
      customerPhone: body.customerPhone,
      reannounce: body.reannounce,
      billDate: body.billDate,
      items: normalizedItems,
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (body.status === 'ready' || body.reannounce) {
      metric('orders.ready_notified', 1, { outcome: 'success' });
    }
    if (body.paymentStatus === 'paid') {
      metric('orders.paid', 1, {
        outcome: 'success',
        method: body.paymentMethod ?? 'unknown',
      });
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error('PATCH /api/orders/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}

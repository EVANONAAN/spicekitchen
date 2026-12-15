import { NextResponse, type NextRequest } from 'next/server';
import { metric } from '@vercel/functions';
import { updateOrder } from '@/lib/db';
import type { OrderStatus, PaymentMethod, PaymentStatus } from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      paymentMethod?: PaymentMethod;
      discount?: number;
      reannounce?: boolean;
    };

    const order = await updateOrder(id, body);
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

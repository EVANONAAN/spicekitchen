import { NextResponse, type NextRequest } from 'next/server';
import { getOrderById, markOrderUpiClaimed } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const order = await getOrderById(id);
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    return NextResponse.json(
      {
        order: {
          ...order,
          customerPhone: undefined,
          paymentSplit: undefined,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          'CDN-Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('GET /api/track/[id] error:', error);
    return NextResponse.json({ error: 'Failed to load order' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`upi-claim:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }
    const { id } = await context.params;
    const order = await markOrderUpiClaimed(id);
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    return NextResponse.json({
      order: {
        ...order,
        customerPhone: undefined,
        paymentSplit: undefined,
      },
    });
  } catch (error) {
    console.error('POST /api/track/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update UPI claim' }, { status: 500 });
  }
}

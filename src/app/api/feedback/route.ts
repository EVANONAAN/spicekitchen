import { NextResponse } from 'next/server';
import { requireRoleResponse } from '@/lib/auth';
import { addFeedback, getOrderById, getSettings, listFeedback } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const feedback = await listFeedback();
    return NextResponse.json({ feedback }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GET /api/feedback error:', error);
    return NextResponse.json({ error: 'Failed to load feedback' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`feedback:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many feedback submissions' }, { status: 429 });
    }

    const body = (await req.json()) as {
      orderId?: string;
      rating?: number;
      comment?: string;
    };
    if (!body.orderId?.trim() || !body.rating) {
      return NextResponse.json({ error: 'orderId and rating required' }, { status: 400 });
    }
    const order = await getOrderById(body.orderId.trim());
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const feedback = await addFeedback({
      orderId: order.id,
      tokenNumber: order.tokenNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      rating: Number(body.rating),
      comment: body.comment ?? '',
    });
    return NextResponse.json({ feedback }, { status: 201 });
  } catch (error) {
    console.error('POST /api/feedback error:', error);
    return NextResponse.json({ error: 'Failed to submit feedback' }, { status: 500 });
  }
}

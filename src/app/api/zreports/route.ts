import { NextResponse } from 'next/server';
import { requireRoleResponse } from '@/lib/auth';
import { addZReport, deleteZReport, getSettings, listZReports } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const zreports = await listZReports();
    return NextResponse.json({ zreports }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GET /api/zreports error:', error);
    return NextResponse.json({ error: 'Failed to load Z-Reports' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const body = (await req.json()) as {
      clientRequestId?: string;
      periodLabel?: string;
      shiftFilter?: 'all' | 'morning' | 'evening';
      cashierName?: string;
      openingFloat?: number;
      cashSales?: number;
      upiSales?: number;
      cardSales?: number;
      khataSales?: number;
      cashExpenses?: number;
      expectedCash?: number;
      actualCash?: number | null;
      variance?: number | null;
      morningMilkLitres?: number | null;
      cupsSold?: number;
      totalOrders?: number;
      totalRevenue?: number;
    };

    const report = await addZReport({
      clientRequestId: body.clientRequestId,
      periodLabel: body.periodLabel || 'TODAY',
      shiftFilter: body.shiftFilter ?? 'all',
      cashierName: body.cashierName?.trim() || undefined,
      openingFloat: Number(body.openingFloat ?? 0),
      cashSales: Number(body.cashSales ?? 0),
      upiSales: Number(body.upiSales ?? 0),
      cardSales: Number(body.cardSales ?? 0),
      khataSales: Number(body.khataSales ?? 0),
      cashExpenses: Number(body.cashExpenses ?? 0),
      expectedCash: Number(body.expectedCash ?? 0),
      actualCash: body.actualCash !== undefined && body.actualCash !== null ? Number(body.actualCash) : null,
      variance: body.variance !== undefined && body.variance !== null ? Number(body.variance) : null,
      morningMilkLitres:
        body.morningMilkLitres !== undefined && body.morningMilkLitres !== null
          ? Number(body.morningMilkLitres)
          : null,
      cupsSold: Number(body.cupsSold ?? 0),
      totalOrders: Number(body.totalOrders ?? 0),
      totalRevenue: Number(body.totalRevenue ?? 0),
    });

    return NextResponse.json({ zreport: report }, { status: 201 });
  } catch (error) {
    console.error('POST /api/zreports error:', error);
    return NextResponse.json({ error: 'Failed to save Z-Report' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });
    const ok = await deleteZReport(id);
    return NextResponse.json({ ok });
  } catch (error) {
    console.error('DELETE /api/zreports error:', error);
    return NextResponse.json({ error: 'Failed to delete Z-Report' }, { status: 500 });
  }
}

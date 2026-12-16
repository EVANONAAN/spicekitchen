import { NextResponse } from 'next/server';
import { requireRoleResponse } from '@/lib/auth';
import { addExpense, deleteExpense, getSettings, listExpenses } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;
    const expenses = await listExpenses();
    return NextResponse.json(
      { expenses },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/expenses error:', error);
    return NextResponse.json({ error: 'Failed to load expenses' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;
    const body = (await req.json()) as {
      clientRequestId?: string;
      category?: string;
      description?: string;
      amount?: number;
      paidFromCash?: boolean;
    };
    if (!body.description?.trim() || body.amount === undefined || Number(body.amount) <= 0) {
      return NextResponse.json(
        { error: 'description and positive amount are required' },
        { status: 400 }
      );
    }
    const expense = await addExpense({
      id: body.clientRequestId,
      category: body.category || 'Supplies',
      description: body.description,
      amount: Number(body.amount),
      paidFromCash: body.paidFromCash ?? true,
    });
    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    console.error('POST /api/expenses error:', error);
    return NextResponse.json({ error: 'Failed to add expense' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }
    const ok = await deleteExpense(id);
    return NextResponse.json({ ok });
  } catch (error) {
    console.error('DELETE /api/expenses error:', error);
    return NextResponse.json({ error: 'Failed to delete expense' }, { status: 500 });
  }
}

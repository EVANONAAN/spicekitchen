import { NextResponse } from 'next/server';
import { requireRoleResponse } from '@/lib/auth';
import {
  addSupplierEntry,
  deleteSupplierEntry,
  getSettings,
  listSuppliers,
  paySupplierBalance,
} from '@/lib/db';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const suppliers = await listSuppliers();
    return NextResponse.json(
      { suppliers },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/suppliers error:', error);
    return NextResponse.json({ error: 'Failed to load suppliers' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const body = (await req.json()) as {
      clientRequestId?: string;
      vendorName?: string;
      category?: string;
      quantityDesc?: string;
      totalAmount?: number;
      paidAmount?: number;
      notes?: string;
    };
    if (!body.vendorName?.trim() || Number(body.totalAmount ?? 0) <= 0) {
      return NextResponse.json(
        { error: 'vendorName and positive totalAmount are required' },
        { status: 400 }
      );
    }

    const entry = await addSupplierEntry({
      id: body.clientRequestId,
      vendorName: body.vendorName,
      category: body.category || 'Milk & Dairy',
      quantityDesc: body.quantityDesc || '-',
      totalAmount: Number(body.totalAmount),
      paidAmount: Number(body.paidAmount ?? 0),
      notes: body.notes,
    });
    return NextResponse.json({ supplier: entry }, { status: 201 });
  } catch (error) {
    console.error('POST /api/suppliers error:', error);
    return NextResponse.json({ error: 'Failed to save supplier entry' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const body = (await req.json()) as { id?: string; addPaidAmount?: number };
    if (!body.id || Number(body.addPaidAmount ?? 0) <= 0) {
      return NextResponse.json(
        { error: 'id and positive addPaidAmount are required' },
        { status: 400 }
      );
    }
    const updated = await paySupplierBalance(body.id, Number(body.addPaidAmount));
    if (!updated) {
      return NextResponse.json({ error: 'Supplier entry not found' }, { status: 404 });
    }
    return NextResponse.json({ supplier: updated });
  } catch (error) {
    console.error('PATCH /api/suppliers error:', error);
    return NextResponse.json({ error: 'Failed to update supplier payment' }, { status: 500 });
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
    const ok = await deleteSupplierEntry(id);
    return NextResponse.json({ ok });
  } catch (error) {
    console.error('DELETE /api/suppliers error:', error);
    return NextResponse.json({ error: 'Failed to delete supplier entry' }, { status: 500 });
  }
}

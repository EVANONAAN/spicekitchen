import { NextResponse } from 'next/server';
import { requireRoleResponse } from '@/lib/auth';
import { deleteCombo, getSettings, listCombos, upsertCombo } from '@/lib/db';
import type { ComboBundle } from '@/lib/types';

export async function GET() {
  try {
    const combos = await listCombos();
    return NextResponse.json(
      { combos },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/combos error:', error);
    return NextResponse.json({ error: 'Failed to load combos' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const body = (await req.json()) as Partial<ComboBundle>;
    if (!body.name?.trim() || body.price === undefined || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'name, price, and at least one item are required' },
        { status: 400 }
      );
    }
    const combo = await upsertCombo({
      id: body.id,
      name: body.name,
      nameTa: body.nameTa,
      description: body.description,
      items: body.items,
      price: Number(body.price),
      originalPrice: Number(body.originalPrice ?? body.price),
      active: body.active,
      featured: body.featured,
    });
    return NextResponse.json({ combo }, { status: 201 });
  } catch (error) {
    console.error('POST /api/combos error:', error);
    return NextResponse.json({ error: 'Failed to save combo' }, { status: 500 });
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
    const ok = await deleteCombo(id);
    return NextResponse.json({ ok });
  } catch (error) {
    console.error('DELETE /api/combos error:', error);
    return NextResponse.json({ error: 'Failed to delete combo' }, { status: 500 });
  }
}

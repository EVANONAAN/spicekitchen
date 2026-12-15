import { NextResponse, type NextRequest } from 'next/server';
import { metric } from '@vercel/functions';
import { isStaffAuthorized } from '@/lib/auth';
import { deleteMenuItem, getSettings, updateMenuItem } from '@/lib/db';
import type { MenuItem } from '@/lib/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const settings = await getSettings();
    if (!isStaffAuthorized(req, settings.staffPin, settings.requirePin)) {
      return NextResponse.json({ error: 'Staff authentication required' }, { status: 401 });
    }

    const { id } = await context.params;
    const patch = (await req.json()) as Partial<MenuItem>;
    const item = await updateMenuItem(id, patch);

    if (!item) {
      return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
    }

    metric('menu.updated', 1, { outcome: 'success', action: 'patch' });
    return NextResponse.json({ item });
  } catch (error) {
    metric('menu.updated', 1, { outcome: 'error', action: 'patch' });
    console.error('PATCH /api/menu/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update item' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const settings = await getSettings();
    if (!isStaffAuthorized(req, settings.staffPin, settings.requirePin)) {
      return NextResponse.json({ error: 'Staff authentication required' }, { status: 401 });
    }

    const { id } = await context.params;
    const deleted = await deleteMenuItem(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
    }
    metric('menu.updated', 1, { outcome: 'success', action: 'delete' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    metric('menu.updated', 1, { outcome: 'error', action: 'delete' });
    console.error('DELETE /api/menu/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete item' }, { status: 500 });
  }
}

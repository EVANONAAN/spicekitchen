import { NextResponse } from 'next/server';
import { metric } from '@vercel/functions';
import { requireRoleResponse } from '@/lib/auth';
import {
  bulkAdjustSectionPrices,
  getSettings,
  listMenuItems,
  resetDailyBatchStock,
  resetDemoMenu,
  setSectionAvailability,
  upsertMenuItem,
} from '@/lib/db';
import type { DietaryType } from '@/lib/types';

export async function GET() {
  try {
    const items = await listMenuItems();
    return NextResponse.json(
      { items },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          'CDN-Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('GET /api/menu error:', error);
    return NextResponse.json({ error: 'Failed to load menu' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const startedAt = performance.now();
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const body = (await req.json()) as {
      action?: string;
      id?: string;
      section?: string;
      sectionTa?: string;
      name?: string;
      nameTa?: string;
      price?: number;
      costPrice?: number | null;
      dailyStock?: number | null;
      remainingStock?: number | null;
      dietary?: DietaryType;
      isAddon?: boolean;
      available?: boolean;
      featured?: boolean;
      verificationNote?: string | null;
      verified?: boolean;
      sortOrder?: number;
      upsellForSections?: string[];
      addonSections?: string[];
      mode?: 'flat' | 'percent';
      value?: number;
    };

    if (body.action === 'restore_seed') {
      const items = await resetDemoMenu();
      metric('menu.updated', 1, { outcome: 'success', action: 'restore_seed' });
      return NextResponse.json({ items });
    }

    if (body.action === 'reset_daily_stock') {
      const items = await resetDailyBatchStock();
      metric('menu.updated', 1, { outcome: 'success', action: 'reset_daily_stock' });
      return NextResponse.json({ items });
    }

    if (body.action === 'set_section_availability' && body.section?.trim()) {
      const items = await setSectionAvailability(
        body.section.trim(),
        Boolean(body.available)
      );
      metric('menu.updated', 1, { outcome: 'success', action: 'section_toggle' });
      return NextResponse.json({ items });
    }

    if (body.action === 'bulk_price_adjust' && body.section?.trim() && body.value !== undefined) {
      const items = await bulkAdjustSectionPrices(
        body.section.trim(),
        body.mode === 'percent' ? 'percent' : 'flat',
        Number(body.value)
      );
      metric('menu.updated', 1, { outcome: 'success', action: 'bulk_price_adjust' });
      return NextResponse.json({ items });
    }

    if (!body.name?.trim() || !body.section?.trim() || body.price === undefined) {
      return NextResponse.json(
        { error: 'name, section, and price are required' },
        { status: 400 }
      );
    }

    const item = await upsertMenuItem({
      id: body.id,
      name: body.name,
      nameTa: body.nameTa,
      section: body.section,
      sectionTa: body.sectionTa,
      price: Number(body.price),
      costPrice: body.costPrice,
      dailyStock: body.dailyStock,
      remainingStock: body.remainingStock,
      dietary: body.dietary,
      isAddon: body.isAddon,
      available: body.available,
      featured: body.featured,
      verificationNote: body.verificationNote,
      verified: body.verified,
      sortOrder: body.sortOrder,
      upsellForSections: body.upsellForSections,
      addonSections: body.addonSections,
    });

    metric('menu.updated', 1, { outcome: 'success', action: 'upsert' });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    metric('menu.updated', 1, { outcome: 'error', action: 'upsert' });
    console.error('POST /api/menu error:', error);
    return NextResponse.json({ error: 'Failed to save menu item' }, { status: 500 });
  } finally {
    metric('menu.write_ms', Math.round(performance.now() - startedAt));
  }
}

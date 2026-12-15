import { NextResponse } from 'next/server';
import { requireRoleResponse } from '@/lib/auth';
import { getSettings, listCustomers } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    const denied = requireRoleResponse(req, settings, 'owner');
    if (denied) return denied;

    const customers = await listCustomers();
    return NextResponse.json(
      { customers },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          'CDN-Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('GET /api/customers error:', error);
    return NextResponse.json({ error: 'Failed to load customers' }, { status: 500 });
  }
}

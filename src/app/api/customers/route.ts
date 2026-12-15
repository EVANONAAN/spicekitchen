import { NextResponse } from 'next/server';
import { isStaffAuthorized } from '@/lib/auth';
import { getSettings, listCustomers } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const settings = await getSettings();
    if (!isStaffAuthorized(req, settings.staffPin, settings.requirePin)) {
      return NextResponse.json({ error: 'Staff authentication required' }, { status: 401 });
    }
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

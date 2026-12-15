import { NextResponse } from 'next/server';
import { getHealth } from '@/lib/db';

export async function GET() {
  try {
    const health = await getHealth();
    return NextResponse.json(health, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Health check failed:', error);
    return NextResponse.json(
      { error: 'Failed to read store health' },
      { status: 500 }
    );
  }
}

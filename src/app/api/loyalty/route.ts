import { connection, NextResponse } from 'next/server';
import { getCustomerByPhone } from '@/lib/db';

export async function GET(req: Request) {
  await connection();
  try {
    const { searchParams } = new URL(req.url);
    const phone = searchParams.get('phone') ?? '';
    const customer = await getCustomerByPhone(phone);
    if (!customer) {
      return NextResponse.json(
        { found: false, visits: 0, rewardsRedeemed: 0, freeChaiAvailable: false, stamps: 0, khataBalance: 0 },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const unclaimed = customer.visits - customer.rewardsRedeemed * 10;
    return NextResponse.json(
      {
        found: true,
        visits: customer.visits,
        rewardsRedeemed: customer.rewardsRedeemed,
        freeChaiAvailable: unclaimed >= 10,
        stamps: customer.visits % 10,
        khataBalance: customer.khataBalance ?? 0,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('GET /api/loyalty error:', error);
    return NextResponse.json({ error: 'Failed to check loyalty' }, { status: 500 });
  }
}

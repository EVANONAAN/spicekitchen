'use client';

import { Suspense, use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  Star,
  Volume2,
} from 'lucide-react';
import { buildUpiUri, QrCodeBox } from '@/components/QrCodeBox';
import {
  fetchSettings,
  formatDateTime,
  formatINR,
  type PublicShopSettings,
} from '@/lib/client-api';
import { DEFAULT_SETTINGS } from '@/lib/menu-seed';
import type { Order } from '@/lib/types';

function TrackOrderContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);

  const loadOrder = useCallback(async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(id)}?_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { order: Order };
        setOrder(data.order);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadOrder();
      void fetchSettings().then(setSettings).catch(() => {});
    }, 0);
    const timer = setInterval(() => {
      void loadOrder();
    }, 3000);
    const onVis = () => {
      if (document.visibilityState === 'visible') void loadOrder();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(t);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [loadOrder]);

  async function markUpiClaimed() {
    if (!order) return;
    setClaiming(true);
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(order.id)}`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = (await res.json()) as { order: Order };
        setOrder(data.order);
      }
    } finally {
      setClaiming(false);
    }
  }

  const steps = ['pending', 'preparing', 'ready', 'completed'] as const;
  const activeStepIdx = order ? steps.indexOf(order.status as (typeof steps)[number]) : 0;

  const upiUri =
    order && settings.upiId && order.paymentStatus !== 'paid'
      ? buildUpiUri({
          upiId: settings.upiId,
          shopName: settings.shopName,
          amount: order.total,
          orderId: order.id,
        })
      : '';

  return (
    <div className="min-h-screen bg-[#FFF8F6] px-4 py-8">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C30B12] text-[#FAC50F]">
              <Coffee className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-bold text-[#C30B12]">
              {settings.shopName}
            </span>
          </Link>
          <Link
            href="/kiosk"
            className="rounded-xl border border-[#ECCACA] bg-white px-3 py-1.5 text-xs font-bold text-[#C30B12]"
          >
            New Order
          </Link>
        </div>

        {loading ? (
          <div className="h-64 animate-pulse rounded-3xl border border-[#F1D8D6] bg-white" />
        ) : !order ? (
          <div className="rounded-3xl border border-[#F1D8D6] bg-white p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#1B1112]">Order Not Found</h1>
            <p className="mt-2 text-xs text-[#6B4C4E]">
              Check your order ID or place a fresh order at the counter.
            </p>
          </div>
        ) : (
          <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6 shadow-lg">
            <div className="text-center">
              <div className="inline-block rounded-full bg-[#FFEBD2] px-3 py-1 font-mono text-xs font-bold text-[#8F2800]">
                {order.id}
              </div>
              <h1 className="mt-2 font-display text-4xl font-bold text-[#C30B12]">
                Token #{order.tokenNumber}
              </h1>
              <p className="mt-1 text-xs text-[#6B4C4E]">
                {order.customerName}
                {order.tableLabel ? ` • ${order.tableLabel}` : ''} &bull;{' '}
                {formatDateTime(order.createdAt)}
              </p>
            </div>

            {order.status === 'ready' ? (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-emerald-950">
                <Volume2 className="h-6 w-6 shrink-0 text-emerald-700" />
                <div>
                  <div className="text-sm font-bold">Your Order is READY!</div>
                  <div className="text-xs">Please collect it at the SPICE KITCHEN counter.</div>
                </div>
              </div>
            ) : order.status === 'cancelled' ? (
              <div className="mt-5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-center text-xs font-bold text-rose-800">
                Order Cancelled: {order.cancelReason || 'Cancelled by staff'}
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-4 gap-2 text-center text-[11px] font-bold">
                {[
                  { key: 'pending', label: 'Received', Icon: Clock },
                  { key: 'preparing', label: 'Preparing', Icon: ChefHat },
                  { key: 'ready', label: 'Ready', Icon: Volume2 },
                  { key: 'completed', label: 'Served', Icon: CheckCircle2 },
                ].map(({ key, label, Icon }, idx) => {
                  const active = activeStepIdx >= idx;
                  return (
                    <div key={key} className="flex flex-col items-center gap-1">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full ${
                          active
                            ? 'bg-[#C30B12] text-[#FAC50F]'
                            : 'bg-[#FFF1EE] text-[#916E71]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className={active ? 'text-[#1B1112]' : 'text-[#916E71]'}>
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 space-y-2 rounded-2xl bg-[#FFF8F6] p-4 text-xs">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <div>
                    <span className="font-bold">
                      {item.qty} &times; {item.name}
                    </span>
                    {item.notes.length > 0 || item.customNote ? (
                      <div className="text-[10px] font-semibold text-[#C30B12]">
                        {[...item.notes, item.customNote].filter(Boolean).join(', ')}
                      </div>
                    ) : null}
                  </div>
                  <span className="font-mono font-bold">{formatINR(item.price * item.qty)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-[#F1D8D6] pt-2 text-sm font-bold text-[#1B1112]">
                <span>Total</span>
                <span className="font-mono text-[#C30B12]">{formatINR(order.total)}</span>
              </div>
            </div>

            {upiUri ? (
              <div className="mt-5 flex flex-col items-center rounded-2xl border border-[#F1D8D6] p-4">
                <div className="mb-2 text-xs font-bold text-[#C30B12]">
                  Pay {formatINR(order.total)} via UPI
                </div>
                <QrCodeBox value={upiUri} size={140} alt="Scan to pay UPI" />
                {order.upiClaimed ? (
                  <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                    UPI Payment Claimed — Staff will verify
                  </div>
                ) : (
                  <button
                    onClick={() => void markUpiClaimed()}
                    disabled={claiming}
                    className="mt-3 w-full rounded-xl bg-[#C30B12] py-2.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                  >
                    {claiming ? 'Notifying Counter...' : "I've Completed UPI Payment"}
                  </button>
                )}
              </div>
            ) : null}

            {settings.googleReviewUrl ? (
              <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#F7941D]/45 bg-[#FFF7E8] p-3.5">
                <div>
                  <div className="flex items-center gap-1 text-xs font-bold text-[#8F2800]">
                    <Star className="h-3.5 w-3.5 fill-[#FAC50F] text-[#F7941D]" />
                    Loved your chai?
                  </div>
                  <a
                    href={settings.googleReviewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs font-bold text-[#C30B12] underline"
                  >
                    Leave a 5-Star Google Review &rarr;
                  </a>
                </div>
                <QrCodeBox value={settings.googleReviewUrl} size={64} alt="Google Review QR" />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TrackOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFF8F6] px-4 py-12 text-center text-sm font-semibold text-[#7A595A]">
          Loading live order tracker...
        </div>
      }
    >
      <TrackOrderContent params={params} />
    </Suspense>
  );
}

'use client';

import { Suspense, use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  MapPin,
  MessageCircle,
  Star,
  Volume2,
} from 'lucide-react';
import { LanguageToggle } from '@/components/LanguageToggle';
import { buildUpiUri, QrCodeBox } from '@/components/QrCodeBox';
import {
  fetchSettings,
  formatDateTime,
  formatINR,
  type PublicShopSettings,
} from '@/lib/client-api';
import { mutateOfflineAware } from '@/lib/offline-store';
import {
  getNoteLabel,
  getStatusLabel,
  normalizeWhatsappDigits,
  useAppLanguage,
} from '@/lib/i18n';
import { DEFAULT_SETTINGS } from '@/lib/menu-seed';
import type { Order } from '@/lib/types';

function TrackOrderContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [lang] = useAppLanguage();
  const [order, setOrder] = useState<Order | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [lookupInput, setLookupInput] = useState('');
  const [settings, setSettings] = useState<PublicShopSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [selectedStars, setSelectedStars] = useState<number>(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  async function submitPrivateFeedback() {
    if (!order || selectedStars < 1) return;
    setFeedbackSubmitting(true);
    try {
      await mutateOfflineAware({
        kind: 'submit_feedback',
        endpoint: '/api/feedback',
        method: 'POST',
        body: {
          orderId: order.id,
          tokenNumber: order.tokenNumber,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          rating: selectedStars,
          comment: feedbackComment.trim(),
        },
      });
      setFeedbackSubmitted(true);
    } finally {
      setFeedbackSubmitting(false);
    }
  }

  const loadOrder = useCallback(async () => {
    if (notFound) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(id)}?_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.status === 404) {
        setNotFound(true);
        setOrder(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { order: Order };
        setOrder(data.order);
      }
    } finally {
      setLoading(false);
    }
  }, [id, notFound]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadOrder();
      void fetchSettings().then(setSettings).catch(() => {});
    }, 0);
    if (notFound) return () => clearTimeout(t);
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
  }, [loadOrder, notFound]);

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

  const shopWaDigits = normalizeWhatsappDigits(settings.whatsappNumber) || '919958824308';
  const shopWaLink = order
    ? `https://wa.me/${shopWaDigits}?text=${encodeURIComponent(
        `Hi ${settings.shopName}, checking on my Token #${order.tokenNumber} (Order ID: ${order.id}).`
      )}`
    : `https://wa.me/${shopWaDigits}`;

  return (
    <div className="min-h-screen bg-[#FFF8F6] px-4 py-6">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C30B12] text-[#FAC50F]">
              <Coffee className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-bold text-[#C30B12]">
              {settings.shopName}
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/kiosk"
              className="rounded-xl border border-[#ECCACA] bg-white px-3 py-1.5 text-xs font-bold text-[#C30B12]"
            >
              {lang === 'ta' ? 'புதிய ஆர்டர்' : 'New Order'}
            </Link>
            <LanguageToggle />
          </div>
        </div>

        {loading ? (
          <div className="h-64 animate-pulse rounded-3xl border border-[#F1D8D6] bg-white" />
        ) : !order ? (
          <div className="rounded-3xl border border-[#F1D8D6] bg-white p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#1B1112]">
              {lang === 'ta' ? 'ஆர்டர் கிடைக்கவில்லை' : 'Order Not Found'}
            </h1>
            <p className="mt-2 text-xs text-[#6B4C4E]">
              {lang === 'ta'
                ? 'உங்கள் ஆர்டர் எண்ணை சரிபார்க்கவும் அல்லது கவுண்டரில் புதிய ஆர்டர் செய்யவும்.'
                : 'Check your order ID or place a fresh order at the counter.'}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const nextId = lookupInput.trim();
                if (nextId) router.push(`/track/${encodeURIComponent(nextId)}`);
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="SK-20261216-001"
                className="flex-1 rounded-xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2 text-xs font-mono uppercase outline-none focus:border-[#C30B12]"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#C30B12] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#9B080E]"
              >
                {lang === 'ta' ? 'தேடுக' : 'Track'}
              </button>
            </form>
            <div className="mt-4 flex justify-center gap-2">
              <Link
                href="/kiosk"
                className="rounded-xl bg-[#FAC50F] px-4 py-2 text-xs font-bold text-[#1B1112]"
              >
                {lang === 'ta' ? 'புதிய ஆர்டர் செய்க' : 'Place Fresh Order'}
              </Link>
              <Link
                href="/"
                className="rounded-xl border border-[#ECCACA] bg-white px-4 py-2 text-xs font-bold text-[#C30B12]"
              >
                {lang === 'ta' ? 'மெனு பார்க்க' : 'Back to Menu'}
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-[#F1D8D6] bg-white p-6 shadow-lg">
            <div className="text-center">
              <div className="inline-block rounded-full bg-[#FFEBD2] px-3 py-1 font-mono text-xs font-bold text-[#8F2800]">
                {order.id} &bull; {getStatusLabel(order.status, lang)}
              </div>
              <h1 className="mt-2 font-display text-4xl font-bold text-[#C30B12]">
                {lang === 'ta' ? `டோக்கன் #${order.tokenNumber}` : `Token #${order.tokenNumber}`}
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
                  <div className="text-sm font-bold">
                    {lang === 'ta' ? 'உங்கள் ஆர்டர் ரெடி!' : 'Your Order is READY!'}
                  </div>
                  <div className="text-xs">
                    {lang === 'ta'
                      ? 'தயவுசெய்து கவுண்டரில் வந்து பெற்றுக்கொள்ளவும்.'
                      : `Please collect it at the ${settings.shopName} counter.`}
                  </div>
                </div>
              </div>
            ) : order.status === 'cancelled' ? (
              <div className="mt-5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-center text-xs font-bold text-rose-800">
                {lang === 'ta' ? 'ஆர்டர் ரத்து:' : 'Order Cancelled:'}{' '}
                {order.cancelReason || 'Cancelled by staff'}
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-4 gap-2 text-center text-[11px] font-bold">
                {[
                  {
                    key: 'pending',
                    label: lang === 'ta' ? 'பெறப்பட்டது' : 'Received',
                    Icon: Clock,
                  },
                  {
                    key: 'preparing',
                    label: lang === 'ta' ? 'தயாராகிறது' : 'Preparing',
                    Icon: ChefHat,
                  },
                  {
                    key: 'ready',
                    label: lang === 'ta' ? 'ரெடி' : 'Ready',
                    Icon: Volume2,
                  },
                  {
                    key: 'completed',
                    label: lang === 'ta' ? 'வழங்கப்பட்டது' : 'Served',
                    Icon: CheckCircle2,
                  },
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
                        {[
                          ...item.notes.map((n) => getNoteLabel(n, lang)),
                          item.customNote,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                    ) : null}
                  </div>
                  <span className="font-mono font-bold">{formatINR(item.price * item.qty)}</span>
                </div>
              ))}
              {(order.parcelCharge ?? 0) > 0 ? (
                <div className="flex justify-between text-[#6B4C4E]">
                  <span>{lang === 'ta' ? 'பார்சல் கட்டணம்' : 'Parcel Packing'}</span>
                  <span className="font-mono">{formatINR(order.parcelCharge ?? 0)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-[#F1D8D6] pt-2 text-sm font-bold text-[#1B1112]">
                <span>{lang === 'ta' ? 'மொத்தம்' : 'Total'}</span>
                <span className="font-mono text-[#C30B12]">{formatINR(order.total)}</span>
              </div>
            </div>

            {upiUri ? (
              <div className="mt-5 flex flex-col items-center rounded-2xl border border-[#F1D8D6] p-4">
                <div className="mb-2 text-xs font-bold text-[#C30B12]">
                  {lang === 'ta'
                    ? `UPI மூலம் ${formatINR(order.total)} செலுத்தவும்`
                    : `Pay ${formatINR(order.total)} via UPI`}
                </div>
                <QrCodeBox value={upiUri} size={140} alt="Scan to pay UPI" />
                {order.upiClaimed ? (
                  <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                    {lang === 'ta'
                      ? 'UPI பணம் செலுத்தப்பட்டது — கவுண்டரில் சரிபார்க்கப்படும்'
                      : 'UPI Payment Claimed — Staff will verify'}
                  </div>
                ) : (
                  <button
                    onClick={() => void markUpiClaimed()}
                    disabled={claiming}
                    className="mt-3 w-full rounded-xl bg-[#C30B12] py-2.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                  >
                    {claiming
                      ? 'Notifying Counter...'
                      : lang === 'ta'
                      ? 'UPI பணம் செலுத்திவிட்டேன்'
                      : "I've Completed UPI Payment"}
                  </button>
                )}
              </div>
            ) : null}

            <a
              href={shopWaLink}
              target="_blank"
              rel="noreferrer"
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              {lang === 'ta'
                ? 'வாட்ஸ்அப்பில் கடைக்கு செய்தி அனுப்பவும்'
                : `Message ${settings.shopName} on WhatsApp (${settings.whatsappNumber || settings.phone})`}
            </a>

            {/* Smart 1-5 Star Review Gate */}
            <div className="mt-4 rounded-2xl border border-[#F7941D]/45 bg-[#FFF7E8] p-4">
              <div className="text-xs font-bold text-[#8F2800]">
                {lang === 'ta'
                  ? 'உங்கள் டீ & சேவை அனுபவத்தை மதிப்பிடவும்'
                  : 'Rate your experience today'}
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      setSelectedStars(star);
                      setFeedbackSubmitted(false);
                    }}
                    aria-label={`Rate ${star} stars`}
                    className="rounded-lg p-1 transition hover:scale-110"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        star <= selectedStars
                          ? 'fill-[#FAC50F] text-[#F7941D]'
                          : 'text-[#D6B9B6]'
                      }`}
                    />
                  </button>
                ))}
              </div>

              {selectedStars >= 4 ? (
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#F7941D]/30 pt-3">
                  <div>
                    <div className="text-xs font-bold text-emerald-800">
                      {lang === 'ta'
                        ? 'மகிழ்ச்சி! எங்கள் Google பக்கத்தில் 5★ கருத்து பகிருங்கள்:'
                        : 'So glad you loved it! Share a quick Google Review:'}
                    </div>
                    {settings.googleReviewUrl ? (
                      <a
                        href={settings.googleReviewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block rounded-xl bg-[#C30B12] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#9B080E]"
                      >
                        {lang === 'ta' ? 'Google Review தரவும் →' : 'Post Google Review →'}
                      </a>
                    ) : null}
                  </div>
                  {settings.googleReviewUrl ? (
                    <QrCodeBox value={settings.googleReviewUrl} size={64} alt="Google Review QR" />
                  ) : null}
                </div>
              ) : null}

              {selectedStars >= 1 && selectedStars <= 3 ? (
                <div className="mt-3 border-t border-[#F7941D]/30 pt-3">
                  {feedbackSubmitted ? (
                    <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                      {lang === 'ta'
                        ? 'நன்றி! உங்கள் கருத்து உரிமையாளருக்கு தனிப்பட்ட முறையில் அனுப்பப்பட்டது.'
                        : 'Thank you! Your private note has been sent directly to the shop owner.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#5C1A00]">
                        {lang === 'ta'
                          ? 'நாம் எதை மேம்படுத்தலாம்? (உரிமையாளருக்கு மட்டும் தெரியும்)'
                          : 'Tell the shop owner directly what we can fix:'}
                      </p>
                      <textarea
                        rows={2}
                        value={feedbackComment}
                        onChange={(e) => setFeedbackComment(e.target.value)}
                        placeholder={
                          lang === 'ta'
                            ? 'சர்க்கரை அளவு, சுவை, அல்லது நேரம் பற்றி எழுதுங்கள்...'
                            : 'Share sugar, taste, or wait-time feedback...'
                        }
                        className="w-full rounded-xl border border-[#EED2D0] bg-white px-3 py-2 text-xs text-[#1B1112]"
                      />
                      <button
                        type="button"
                        onClick={() => void submitPrivateFeedback()}
                        disabled={feedbackSubmitting}
                        className="rounded-xl bg-[#C30B12] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#9B080E] disabled:opacity-50"
                      >
                        {feedbackSubmitting
                          ? 'Sending...'
                          : lang === 'ta'
                          ? 'உரிமையாளருக்கு அனுப்பு'
                          : 'Send Private Feedback'}
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#FFF8F6] p-3 text-[11px] text-[#6B4C4E]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#C30B12]" />
              <div>
                <div>{settings.address}</div>
                {settings.googleMapsUrl ? (
                  <a
                    href={settings.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block font-bold text-[#C30B12] underline"
                  >
                    {lang === 'ta' ? 'Google Maps வழி பார்க்க →' : 'Open Directions →'}
                  </a>
                ) : null}
              </div>
            </div>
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

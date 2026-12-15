'use client';

import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { formatDateTime, formatINR, type PublicShopSettings } from '@/lib/client-api';
import type { Order } from '@/lib/types';
import { buildUpiUri, QrCodeBox } from './QrCodeBox';

export function ThermalReceiptModal({
  order,
  settings,
  initialMode = 'bill',
  onClose,
}: {
  order: Order;
  settings: PublicShopSettings;
  initialMode?: 'bill' | 'kot';
  onClose: () => void;
}) {
  const [mode, setMode] = useState<'bill' | 'kot'>(initialMode);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="no-print flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div>
            <h3 className="font-bold text-stone-900">
              {mode === 'kot' ? 'Kitchen Order Ticket (KOT)' : 'Tax Invoice / Customer Bill'}
            </h3>
            <p className="text-xs text-stone-500">
              Token #{order.tokenNumber} ({order.id}) &bull; 58mm/80mm Print
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
            aria-label="Close receipt preview"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toggle Bill vs KOT */}
        <div className="flex gap-1.5 border-b border-stone-200 bg-stone-50 px-5 py-2.5">
          <button
            onClick={() => setMode('bill')}
            className={`flex-1 rounded-xl py-1.5 text-xs font-bold transition ${
              mode === 'bill'
                ? 'bg-[#C30B12] text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200'
            }`}
          >
            Customer Bill
          </button>
          <button
            onClick={() => setMode('kot')}
            className={`flex-1 rounded-xl py-1.5 text-xs font-bold transition ${
              mode === 'kot'
                ? 'bg-[#C30B12] text-white'
                : 'bg-white text-stone-600 ring-1 ring-stone-200'
            }`}
          >
            Kitchen KOT Slip
          </button>
        </div>

        <div className="overflow-y-auto bg-stone-100 p-5">
          <div className="mx-auto w-[300px] rounded-xl border border-stone-200 bg-white p-5 font-mono text-xs text-stone-900 shadow-sm">
            {mode === 'kot' ? (
              <KotContent order={order} settings={settings} />
            ) : (
              <ReceiptContent order={order} settings={settings} />
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
          >
            Close
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-xl bg-[#C30B12] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9B080E]"
          >
            <Printer className="h-4 w-4 text-[#FAC50F]" />
            Print {mode === 'kot' ? 'KOT' : 'Receipt'}
          </button>
        </div>
      </div>

      {/* Hidden on screen, visible only when window.print() runs */}
      <div className="print-only-receipt hidden">
        {mode === 'kot' ? (
          <KotContent order={order} settings={settings} />
        ) : (
          <ReceiptContent order={order} settings={settings} />
        )}
      </div>
    </div>
  );
}

function KotContent({
  order,
  settings,
}: {
  order: Order;
  settings: PublicShopSettings;
}) {
  return (
    <div className="space-y-2.5 text-[12px] leading-relaxed">
      <div className="text-center">
        <div className="text-xs font-bold uppercase tracking-widest">
          *** KITCHEN KOT ***
        </div>
        <div className="text-sm font-bold">{settings.shopName}</div>
        <div className="mt-1 text-xl font-bold">TOKEN #{order.tokenNumber}</div>
      </div>

      <div className="border-t border-dashed border-stone-400 pt-2 text-[11px]">
        <div className="flex justify-between">
          <span>Order:</span>
          <span>{order.id}</span>
        </div>
        <div className="flex justify-between">
          <span>Time:</span>
          <span>{formatDateTime(order.createdAt)}</span>
        </div>
        <div className="flex justify-between">
          <span>Type:</span>
          <span className="font-bold uppercase">
            {order.orderType === 'takeaway' ? 'PARCEL' : 'DINE-IN'}
            {order.tableLabel ? ` (${order.tableLabel})` : ''}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Guest:</span>
          <span>{order.customerName}</span>
        </div>
      </div>

      <div className="border-t border-b border-dashed border-stone-400 py-2">
        {order.items.map((item, idx) => (
          <div key={`${item.menuItemId}-${idx}`} className="mb-2">
            <div className="text-sm font-bold">
              {item.qty} x {item.name}
            </div>
            {item.notes.length > 0 || item.customNote ? (
              <div className="pl-3 text-[11px] font-bold uppercase">
                &gt; {[...item.notes, item.customNote].filter(Boolean).join(' | ')}
              </div>
            ) : null}
          </div>
        ))}
        {order.orderNote ? (
          <div className="mt-1 border-t border-dotted border-stone-400 pt-1 text-[11px] font-bold">
            ORDER NOTE: {order.orderNote}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ReceiptContent({
  order,
  settings,
}: {
  order: Order;
  settings: PublicShopSettings;
}) {
  const upiUri = settings.upiId
    ? buildUpiUri({
        upiId: settings.upiId,
        shopName: settings.shopName,
        amount: order.total,
        orderId: order.id,
      })
    : '';

  return (
    <div className="space-y-2.5 text-[11px] leading-relaxed">
      <div className="text-center">
        <div className="text-base font-bold tracking-wide">{settings.shopName}</div>
        <div className="text-[10px] text-stone-600">{settings.address}</div>
        <div className="text-[10px] text-stone-600">Ph: {settings.phone}</div>
        {settings.gstin ? (
          <div className="text-[10px] text-stone-600">GSTIN: {settings.gstin}</div>
        ) : null}
      </div>

      <div className="border-t border-dashed border-stone-400 pt-2">
        <div className="flex justify-between">
          <span>Token:</span>
          <span className="text-sm font-bold">#{order.tokenNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>Order ID:</span>
          <span>{order.id}</span>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{formatDateTime(order.createdAt)}</span>
        </div>
        <div className="flex justify-between">
          <span>Guest:</span>
          <span>
            {order.customerName} ({order.orderType === 'takeaway' ? 'Parcel' : 'Dine-in'})
          </span>
        </div>
        {order.tableLabel ? (
          <div className="flex justify-between">
            <span>Location:</span>
            <span>{order.tableLabel}</span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span>Payment:</span>
          <span className="uppercase">
            {order.paymentStatus === 'paid'
              ? `PAID (${order.paymentMethod || 'CASH'})`
              : order.upiClaimed
              ? 'UPI CLAIMED'
              : 'UNPAID'}
          </span>
        </div>
        {order.paymentMethod === 'split' && order.paymentSplit ? (
          <div className="flex justify-between text-[10px] text-stone-600">
            <span>Split:</span>
            <span>
              {[
                order.paymentSplit.cash > 0 ? `Cash ${formatINR(order.paymentSplit.cash)}` : null,
                order.paymentSplit.upi > 0 ? `UPI ${formatINR(order.paymentSplit.upi)}` : null,
                order.paymentSplit.card > 0 ? `Card ${formatINR(order.paymentSplit.card)}` : null,
              ]
                .filter(Boolean)
                .join(' + ')}
            </span>
          </div>
        ) : null}
      </div>

      <div className="border-t border-b border-dashed border-stone-400 py-2">
        <div className="mb-1 flex justify-between font-bold">
          <span>ITEM</span>
          <span>AMT</span>
        </div>
        {order.items.map((item, idx) => (
          <div key={`${item.menuItemId}-${idx}`} className="mb-1.5">
            <div className="flex justify-between gap-2">
              <span>
                {item.qty} x {item.name}
              </span>
              <span className="shrink-0 font-semibold">
                {formatINR(item.price * item.qty)}
              </span>
            </div>
            {item.notes.length > 0 || item.customNote ? (
              <div className="pl-3 text-[10px] text-stone-600">
                Note: {[...item.notes, item.customNote].filter(Boolean).join(', ')}
              </div>
            ) : null}
          </div>
        ))}
        {order.orderNote ? (
          <div className="mt-1 border-t border-dotted border-stone-300 pt-1 text-[10px]">
            Order Note: {order.orderNote}
          </div>
        ) : null}
        {order.status === 'cancelled' && order.cancelReason ? (
          <div className="mt-1 border-t border-dotted border-stone-300 pt-1 text-[10px] font-bold">
            CANCELLED: {order.cancelReason}
          </div>
        ) : null}
      </div>

      <div className="space-y-0.5">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{formatINR(order.subtotal)}</span>
        </div>
        {order.promoCode && (order.promoDiscount ?? 0) > 0 ? (
          <div className="flex justify-between">
            <span>Promo ({order.promoCode})</span>
            <span>-{formatINR(order.promoDiscount ?? 0)}</span>
          </div>
        ) : null}
        {order.loyaltyRewardApplied && (order.loyaltyDiscount ?? 0) > 0 ? (
          <div className="flex justify-between">
            <span>10th Chai Reward</span>
            <span>-{formatINR(order.loyaltyDiscount ?? 0)}</span>
          </div>
        ) : null}
        {order.discount > 0 ? (
          <div className="flex justify-between">
            <span>Total Discount</span>
            <span>-{formatINR(order.discount)}</span>
          </div>
        ) : null}
        {order.taxRate > 0 ? (
          <div className="flex justify-between">
            <span>GST ({order.taxRate}%)</span>
            <span>{formatINR(order.taxAmount)}</span>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-dashed border-stone-400 pt-1 text-sm font-bold">
          <span>TOTAL</span>
          <span>{formatINR(order.total)}</span>
        </div>
      </div>

      {upiUri && order.paymentStatus !== 'paid' ? (
        <div className="flex flex-col items-center gap-1 border-t border-dashed border-stone-400 pt-2 text-center text-[10px]">
          <QrCodeBox value={upiUri} size={96} alt="UPI Payment QR" />
          <div>Scan &amp; Pay: {settings.upiId}</div>
        </div>
      ) : null}

      {settings.googleReviewUrl ? (
        <div className="flex flex-col items-center gap-1 border-t border-dashed border-stone-400 pt-2 text-center text-[10px]">
          <QrCodeBox value={settings.googleReviewUrl} size={76} alt="Google Review QR" />
          <div>Loved our chai? Scan to review {settings.shopName}!</div>
        </div>
      ) : null}

      <div className="pt-1 text-center text-[10px] text-stone-600">
        Thank you for visiting {settings.shopName}!
      </div>
    </div>
  );
}

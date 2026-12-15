'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function buildUpiUri({
  upiId,
  shopName,
  amount,
  orderId,
}: {
  upiId: string;
  shopName: string;
  amount: number;
  orderId: string;
}): string {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: shopName.trim() || 'SPICE KITCHEN',
    am: amount.toFixed(2),
    cu: 'INR',
    tn: `Order ${orderId}`,
  });
  return `upi://pay?${params.toString()}`;
}

export function QrCodeBox({
  value,
  size = 160,
  alt = 'QR Code',
  className = '',
}: {
  value: string;
  size?: number;
  alt?: string;
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#1B1112', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center rounded-xl border border-[#F1D8D6] bg-white text-[10px] text-[#6B4C4E] ${className}`}
      >
        Generating QR...
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      className={`rounded-xl border border-[#F1D8D6] bg-white p-1 ${className}`}
    />
  );
}

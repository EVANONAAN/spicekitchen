'use client';

import type { PublicShopSettings } from './client-api';
import type { Order } from './types';

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
}

interface NavigatorSerialLike {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(options?: unknown): Promise<SerialPortLike>;
}

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function encodeAscii(str: string): number[] {
  const clean = str.replace(/₹/g, 'Rs.');
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      bytes.push(code);
    } else if (code === 10) {
      bytes.push(LF);
    } else if (code > 126) {
      // Skip unsupported non-ASCII glyphs on thermal codepage instead of printing '?'
      bytes.push(32);
    }
  }
  return bytes;
}

function line(text = ''): number[] {
  return [...encodeAscii(text), LF];
}

function padLine(left: string, right: string, width = 32): number[] {
  const l = left.replace(/₹/g, 'Rs.');
  const r = right.replace(/₹/g, 'Rs.');
  const spaces = Math.max(1, width - l.length - r.length);
  return line(`${l.slice(0, Math.max(0, width - r.length - 1))}${' '.repeat(spaces)}${r}`);
}

/** Standard ESC/POS GS ( k Model 2 QR Code commands */
function encodeEscPosQr(data: string): number[] {
  const raw = encodeAscii(data);
  if (raw.length === 0) return [];
  const storeLen = raw.length + 3;
  const pL = storeLen & 0xff;
  const pH = (storeLen >> 8) & 0xff;
  return [
    // Select QR model 2
    GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00,
    // Module size 5
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x05,
    // Error correction level M (49)
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31,
    // Store data in symbol storage
    GS, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30,
    ...raw,
    // Print stored QR symbol
    GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30,
    LF,
  ];
}

function formatSingleTicket(
  order: Order,
  settings: PublicShopSettings,
  mode: 'bill' | 'kot',
  copyLabel?: string
): number[] {
  const width = settings.paperWidth === '80mm' ? 42 : 32;
  const sep = '-'.repeat(width);
  const bytes: number[] = [];

  bytes.push(ESC, 0x40);
  bytes.push(ESC, 0x61, 0x01);

  if (copyLabel) {
    bytes.push(...line(copyLabel));
  }

  bytes.push(ESC, 0x45, 0x01);
  bytes.push(GS, 0x21, 0x11);
  bytes.push(...line(mode === 'kot' ? 'KITCHEN KOT' : settings.shopName || 'SPICE KITCHEN'));
  bytes.push(GS, 0x21, 0x00);
  bytes.push(ESC, 0x45, 0x00);

  if (mode === 'bill') {
    if (settings.address) {
      bytes.push(...line(settings.address.slice(0, width)));
    }
    if (settings.whatsappNumber) {
      bytes.push(...line(`WhatsApp: ${settings.whatsappNumber}`));
    }
  }

  bytes.push(ESC, 0x45, 0x01);
  bytes.push(GS, 0x21, 0x01);
  bytes.push(...line(`TOKEN #${order.tokenNumber || order.id.slice(-3)}`));
  bytes.push(GS, 0x21, 0x00);
  bytes.push(ESC, 0x45, 0x00);

  bytes.push(ESC, 0x61, 0x00);
  bytes.push(...line(sep));
  bytes.push(...line(`Order: ${order.id}`));
  bytes.push(...line(`Guest: ${order.customerName.trim() || 'Guest'}`));
  bytes.push(
    ...line(
      `Type : ${order.orderType.toUpperCase()}${order.tableLabel ? ` (${order.tableLabel})` : ''}`
    )
  );
  bytes.push(
    ...line(
      `Time : ${new Date(order.createdAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    )
  );
  bytes.push(...line(sep));

  for (const item of order.items) {
    if (mode === 'kot') {
      bytes.push(ESC, 0x45, 0x01);
      bytes.push(...line(`${item.qty} x ${item.name}`));
      bytes.push(ESC, 0x45, 0x00);
    } else {
      bytes.push(...padLine(`${item.qty}x ${item.name}`, `Rs.${(item.price * item.qty).toFixed(0)}`, width));
    }
    const mods = [...(item.notes ?? []), item.customNote].filter(Boolean).join(', ');
    if (mods) {
      bytes.push(...line(`  >> ${mods}`));
    }
  }

  if (order.orderNote) {
    bytes.push(...line(sep));
    bytes.push(ESC, 0x45, 0x01);
    bytes.push(...line(`NOTE: ${order.orderNote}`));
    bytes.push(ESC, 0x45, 0x00);
  }

  if (mode === 'bill') {
    bytes.push(...line(sep));
    bytes.push(...padLine('Subtotal', `Rs.${order.subtotal.toFixed(0)}`, width));
    if (order.parcelCharge && order.parcelCharge > 0) {
      bytes.push(...padLine('Parcel Charge', `Rs.${order.parcelCharge.toFixed(0)}`, width));
    }
    if (order.discount > 0) {
      bytes.push(...padLine('Discount', `-Rs.${order.discount.toFixed(0)}`, width));
    }
    bytes.push(ESC, 0x45, 0x01);
    bytes.push(GS, 0x21, 0x01);
    bytes.push(...padLine('TOTAL', `Rs.${order.total.toFixed(0)}`, width));
    bytes.push(GS, 0x21, 0x00);
    bytes.push(ESC, 0x45, 0x00);
    bytes.push(
      ...line(
        `Payment: ${order.paymentStatus.toUpperCase()} (${(order.paymentMethod || 'cash').toUpperCase()})`
      )
    );
    if (order.paymentMethod === 'split' && order.paymentSplit) {
      const s = order.paymentSplit;
      const parts = [
        s.cash > 0 ? `Cash Rs.${s.cash}` : null,
        s.upi > 0 ? `UPI Rs.${s.upi}` : null,
        s.card > 0 ? `Card Rs.${s.card}` : null,
      ]
        .filter(Boolean)
        .join(' + ');
      if (parts) bytes.push(...line(`Split: ${parts}`));
    }

    if (settings.upiId && order.total > 0 && order.paymentStatus !== 'paid') {
      const upiUri = `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(
        settings.shopName
      )}&am=${order.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(order.id)}`;
      bytes.push(...line(sep));
      bytes.push(ESC, 0x61, 0x01);
      bytes.push(...line(`Scan UPI: ${settings.upiId}`));
      bytes.push(...encodeEscPosQr(upiUri));
      bytes.push(ESC, 0x61, 0x00);
    }
  }

  bytes.push(...line(sep));
  bytes.push(ESC, 0x61, 0x01);
  bytes.push(...line('Thank you! Visit again!'));
  bytes.push(LF, LF, LF);
  bytes.push(GS, 0x56, 0x42, 0x00);
  return bytes;
}

function formatEscPosTicket(
  order: Order,
  settings: PublicShopSettings,
  mode: 'bill' | 'kot'
): Uint8Array {
  const copies = mode === 'bill' && settings.receiptCopies === 2 ? 2 : 1;
  const allBytes: number[] = [];
  allBytes.push(...formatSingleTicket(order, settings, mode));
  if (copies === 2) {
    allBytes.push(...formatSingleTicket(order, settings, mode, '--- COUNTER COPY ---'));
  }
  return new Uint8Array(allBytes);
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export async function printThermalEscPos(
  order: Order,
  settings: PublicShopSettings,
  mode: 'bill' | 'kot'
): Promise<void> {
  if (!isWebSerialSupported()) {
    throw new Error('WebSerial is not supported in this browser. Using standard print dialog.');
  }
  const navSerial = (navigator as unknown as { serial: NavigatorSerialLike }).serial;
  const ports = await navSerial.getPorts();
  const port = ports[0] ?? (await navSerial.requestPort());
  const payload = formatEscPosTicket(order, settings, mode);

  await port.open({ baudRate: 9600 });
  try {
    if (!port.writable) {
      throw new Error('Serial printer port is not writable.');
    }
    const writer = port.writable.getWriter();
    try {
      await writer.write(payload);
    } finally {
      writer.releaseLock();
    }
  } finally {
    await port.close().catch(() => {});
  }
}

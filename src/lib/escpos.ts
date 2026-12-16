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
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      bytes.push(code);
    } else if (code === 0x20b9) {
      // ₹ -> Rs.
      bytes.push(82, 115, 46);
    } else if (code === 10) {
      bytes.push(LF);
    } else {
      bytes.push(63);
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

function formatEscPosTicket(
  order: Order,
  settings: PublicShopSettings,
  mode: 'bill' | 'kot'
): Uint8Array {
  const width = settings.paperWidth === '80mm' ? 42 : 32;
  const sep = '-'.repeat(width);
  const bytes: number[] = [];

  // Initialize printer
  bytes.push(ESC, 0x40);
  // Center align
  bytes.push(ESC, 0x61, 0x01);
  // Double height + width bold for header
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

  // Left align details
  bytes.push(ESC, 0x61, 0x00);
  bytes.push(...line(sep));
  bytes.push(...line(`Order: ${order.id}`));
  bytes.push(...line(`Type : ${order.orderType.toUpperCase()}${order.tableLabel ? ` (${order.tableLabel})` : ''}`));
  bytes.push(...line(`Time : ${new Date(order.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`));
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
    bytes.push(...line(`Payment: ${order.paymentStatus.toUpperCase()} (${(order.paymentMethod || 'cash').toUpperCase()})`));
  }

  bytes.push(...line(sep));
  bytes.push(ESC, 0x61, 0x01);
  bytes.push(...line('Thank you! Visit again!'));
  bytes.push(LF, LF, LF);
  // Partial paper cut
  bytes.push(GS, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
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

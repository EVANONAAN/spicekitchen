'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface QuantityControlProps {
  value: number;
  min?: number;
  max?: number;
  itemLabel: string;
  size?: 'sm' | 'md';
  allowDecrementBelowMin?: boolean;
  onChange: (nextQty: number) => void;
  onDecrement?: () => void;
  onIncrement?: () => void;
}

/**
 * Stepper control with `-` / `+` buttons and a directly editable numeric input
 * so users can place an insertion point and type quantities manually up to `max`.
 */
export function QuantityControl({
  value,
  min = 1,
  max = 100,
  itemLabel,
  size = 'sm',
  allowDecrementBelowMin = false,
  onChange,
  onDecrement,
  onIncrement,
}: QuantityControlProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue = draft !== null ? draft : String(value);

  const btnPadding = size === 'md' ? 'h-9 w-9 rounded-xl' : 'h-7 w-7 rounded-lg';
  const iconSize = size === 'md' ? 'h-4 w-4' : 'h-3 w-3';
  const inputSize =
    size === 'md'
      ? 'h-9 w-16 rounded-xl text-base'
      : 'h-7 w-12 rounded-lg text-xs';

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => {
          setDraft(null);
          if (onDecrement) onDecrement();
          else onChange(Math.max(min, value - 1));
        }}
        disabled={!allowDecrementBelowMin && value <= min}
        aria-label={`Decrease quantity for ${itemLabel}`}
        className={`flex items-center justify-center border border-[#ECCACA] bg-white text-[#1B1112] transition hover:bg-[#FFF1EE] disabled:opacity-40 ${btnPadding}`}
      >
        <Minus className={iconSize} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={`Quantity for ${itemLabel}`}
        value={displayValue}
        onFocus={() => setDraft(String(value))}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D+/g, '');
          if (digits === '') {
            setDraft('');
            return;
          }
          const parsed = Number(digits);
          if (!Number.isFinite(parsed) || parsed <= 0) {
            setDraft(digits);
            return;
          }
          const clamped = Math.min(max, Math.max(min, Math.round(parsed)));
          setDraft(parsed > max ? String(clamped) : digits);
          onChange(clamped);
        }}
        onBlur={() => {
          if (draft === null) return;
          const parsed = Number(draft);
          const finalQty =
            draft.trim() !== '' && Number.isFinite(parsed) && parsed >= min
              ? Math.min(max, Math.round(parsed))
              : value;
          if (finalQty !== value) {
            onChange(finalQty);
          }
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
        className={`border border-[#ECCACA] bg-white text-center font-mono font-bold text-[#1B1112] outline-none focus:border-[#C30B12] focus:ring-2 focus:ring-[#C30B12]/15 ${inputSize}`}
      />
      <button
        type="button"
        onClick={() => {
          setDraft(null);
          if (onIncrement) onIncrement();
          else onChange(Math.min(max, value + 1));
        }}
        disabled={value >= max}
        aria-label={`Increase quantity for ${itemLabel}`}
        className={`flex items-center justify-center border border-[#ECCACA] bg-white text-[#1B1112] transition hover:bg-[#FFF1EE] disabled:opacity-40 ${btnPadding}`}
      >
        <Plus className={iconSize} />
      </button>
    </div>
  );
}

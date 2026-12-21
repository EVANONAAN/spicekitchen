'use client';

import { Calendar, Edit3, Lock, RotateCcw } from 'lucide-react';
import { getShopDateString } from '@/lib/bill-date';

interface BillDateBoxProps {
  value: string;
  locked: boolean;
  label?: string;
  onChange: (nextDate: string) => void;
  onToggleLock: () => void;
  onResetToday?: () => void;
}

/**
 * Locked-by-default billing date input with explicit Edit / Lock controls so staff
 * cannot accidentally alter the bill date while still allowing controlled date edits.
 */
export function BillDateBox({
  value,
  locked,
  label = 'Bill Date',
  onChange,
  onToggleLock,
  onResetToday,
}: BillDateBoxProps) {
  const today = getShopDateString();
  const isCustomDate = Boolean(value && value !== today);

  return (
    <div className="rounded-2xl border border-[#ECCACA] bg-[#FFF8F6] px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B4C4E]">
          <Calendar className="h-3.5 w-3.5 text-[#C30B12]" />
          <span>{label}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              locked
                ? 'bg-stone-200 text-stone-700'
                : 'bg-[#FAC50F]/35 text-[#8F2800]'
            }`}
          >
            {locked ? 'Locked' : 'Editing'}
          </span>
          {isCustomDate ? (
            <span className="rounded-full bg-[#C30B12]/10 px-2 py-0.5 text-[10px] font-bold text-[#C30B12]">
              Custom
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {!locked && isCustomDate && onResetToday ? (
            <button
              type="button"
              onClick={onResetToday}
              className="inline-flex items-center gap-1 rounded-lg border border-[#ECCACA] bg-white px-2 py-1 text-[11px] font-bold text-[#5C3A3D] transition hover:bg-[#FFF1EE]"
              title="Reset to today's date"
            >
              <RotateCcw className="h-3 w-3" />
              Today
            </button>
          ) : null}
          <button
            type="button"
            onClick={onToggleLock}
            aria-label={locked ? `Edit ${label}` : `Lock ${label}`}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
              locked
                ? 'border border-[#ECCACA] bg-white text-[#1B1112] hover:bg-[#FFF1EE]'
                : 'bg-[#C30B12] text-white hover:bg-[#9B080E]'
            }`}
          >
            {locked ? (
              <>
                <Edit3 className="h-3 w-3 text-[#C30B12]" />
                <span>Edit</span>
              </>
            ) : (
              <>
                <Lock className="h-3 w-3 text-[#FAC50F]" />
                <span>Lock</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="date"
          aria-label={label}
          value={value}
          disabled={locked}
          min="2020-01-01"
          max="2099-12-31"
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
          className={`w-full rounded-xl border px-2.5 py-1.5 font-mono text-xs font-bold outline-none transition ${
            locked
              ? 'cursor-not-allowed border-stone-200 bg-stone-100 text-stone-600'
              : 'border-[#C30B12] bg-white text-[#1B1112] ring-2 ring-[#C30B12]/15'
          }`}
        />
      </div>
    </div>
  );
}

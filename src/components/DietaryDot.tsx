'use client';

import type { DietaryType } from '@/lib/types';

export function DietaryDot({ dietary }: { dietary: DietaryType }) {
  const config =
    dietary === 'non-veg'
      ? { border: 'border-rose-700', fill: 'bg-rose-700', label: 'Non-Veg' }
      : dietary === 'egg'
      ? { border: 'border-amber-600', fill: 'bg-amber-500', label: 'Egg' }
      : { border: 'border-emerald-700', fill: 'bg-emerald-700', label: 'Veg' };

  return (
    <span
      title={config.label}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] ${config.border}`}
    >
      <span className={`h-2 w-2 rounded-full ${config.fill}`} />
    </span>
  );
}

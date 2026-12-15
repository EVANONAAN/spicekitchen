'use client';

import type { CSSProperties } from 'react';

type MotifKind = 'chai' | 'kettle' | 'bean' | 'star-anise' | 'leaf' | 'steam';

interface FloatingItem {
  id: number;
  kind: MotifKind;
  top: string;
  size: number;
  dur: string;
  delay: string;
  direction: 'right' | 'left';
  colorClass: string;
  opacityClass: string;
}

const FLOATING_MOTIFS: FloatingItem[] = [
  {
    id: 1,
    kind: 'chai',
    top: '12%',
    size: 56,
    dur: '28s',
    delay: '-4s',
    direction: 'right',
    colorClass: 'text-[#C30B12]',
    opacityClass: 'opacity-[0.13]',
  },
  {
    id: 2,
    kind: 'star-anise',
    top: '24%',
    size: 40,
    dur: '34s',
    delay: '-14s',
    direction: 'left',
    colorClass: 'text-[#F7941D]',
    opacityClass: 'opacity-[0.18]',
  },
  {
    id: 3,
    kind: 'kettle',
    top: '38%',
    size: 64,
    dur: '38s',
    delay: '-20s',
    direction: 'right',
    colorClass: 'text-[#C30B12]',
    opacityClass: 'opacity-[0.11]',
  },
  {
    id: 4,
    kind: 'bean',
    top: '52%',
    size: 34,
    dur: '26s',
    delay: '-8s',
    direction: 'left',
    colorClass: 'text-[#5C3A3D]',
    opacityClass: 'opacity-[0.16]',
  },
  {
    id: 5,
    kind: 'leaf',
    top: '65%',
    size: 42,
    dur: '30s',
    delay: '-22s',
    direction: 'right',
    colorClass: 'text-[#F7941D]',
    opacityClass: 'opacity-[0.17]',
  },
  {
    id: 6,
    kind: 'chai',
    top: '78%',
    size: 52,
    dur: '35s',
    delay: '-11s',
    direction: 'left',
    colorClass: 'text-[#C30B12]',
    opacityClass: 'opacity-[0.12]',
  },
  {
    id: 7,
    kind: 'steam',
    top: '18%',
    size: 48,
    dur: '24s',
    delay: '-18s',
    direction: 'right',
    colorClass: 'text-[#FAC50F]',
    opacityClass: 'opacity-[0.22]',
  },
  {
    id: 8,
    kind: 'star-anise',
    top: '86%',
    size: 38,
    dur: '29s',
    delay: '-5s',
    direction: 'right',
    colorClass: 'text-[#F7941D]',
    opacityClass: 'opacity-[0.16]',
  },
  {
    id: 9,
    kind: 'bean',
    top: '44%',
    size: 30,
    dur: '23s',
    delay: '-16s',
    direction: 'right',
    colorClass: 'text-[#C30B12]',
    opacityClass: 'opacity-[0.14]',
  },
];

function MotifSvg({ kind, size }: { kind: MotifKind; size: number }) {
  if (kind === 'chai') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {/* Cutting chai glass / cup with rising steam */}
        <path
          d="M22 14c-2-3 2-6 0-9M32 13c-2-3 2-6 0-9M42 14c-2-3 2-6 0-9"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M16 22h32l-4 28a4 4 0 0 1-4 3.5H24a4 4 0 0 1-4-3.5L16 22Z"
          stroke="currentColor"
          strokeWidth="2.6"
          fill="currentColor"
          fillOpacity="0.12"
        />
        <path d="M18 31h28" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
        <path d="M14 57h36" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'kettle') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <path
          d="M20 26h24a6 6 0 0 1 6 6v14a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8V32a6 6 0 0 1 6-6Z"
          stroke="currentColor"
          strokeWidth="2.6"
          fill="currentColor"
          fillOpacity="0.1"
        />
        <path
          d="M20 26c0-8 24-8 24 0"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M14 34L6 28M50 31c5 0 7 4 7 8s-2 7-7 7"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="32" cy="18" r="2.5" fill="currentColor" />
      </svg>
    );
  }

  if (kind === 'bean') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <ellipse
          cx="24"
          cy="24"
          rx="14"
          ry="10"
          transform="rotate(-25 24 24)"
          stroke="currentColor"
          strokeWidth="2.5"
          fill="currentColor"
          fillOpacity="0.15"
        />
        <path
          d="M14 29c6-2 10-8 20-10"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === 'star-anise') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <path
          d="M24 6l4 11 11-3-6 10 9 7-11 2 1 11-8-8-8 8 1-11-11-2 9-7-6-10 11 3 4-11Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <circle cx="24" cy="24" r="3" fill="currentColor" />
      </svg>
    );
  }

  if (kind === 'leaf') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <path
          d="M10 36C10 20 22 10 38 10c0 16-10 26-26 26h-2Z"
          stroke="currentColor"
          strokeWidth="2.4"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path d="M12 34L32 16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path
        d="M16 40c-4-7 5-12 1-19-3-5 3-10 3-13M28 40c-4-7 5-12 1-19-3-5 3-10 3-13"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CafeBackground() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle warm radial glow */}
      <div className="absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#F7941D]/10 blur-3xl" />
      <div className="absolute top-1/3 -right-24 h-96 w-96 rounded-full bg-[#C30B12]/8 blur-3xl" />
      <div className="absolute bottom-0 left-1/4 h-80 w-80 rounded-full bg-[#FAC50F]/12 blur-3xl" />

      {/* Live drifting café motifs across the viewport */}
      {FLOATING_MOTIFS.map((item) => {
        const style = {
          top: item.top,
          '--dur': item.dur,
          '--delay': item.delay,
        } as CSSProperties;

        return (
          <div
            key={item.id}
            style={style}
            className={`absolute left-0 will-change-transform ${item.colorClass} ${item.opacityClass} ${
              item.direction === 'right'
                ? 'animate-cafe-drift-right'
                : 'animate-cafe-drift-left'
            }`}
          >
            <MotifSvg kind={item.kind} size={item.size} />
          </div>
        );
      })}
    </div>
  );
}

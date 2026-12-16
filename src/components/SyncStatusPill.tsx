'use client';

import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useAppLanguage } from '@/lib/i18n';
import { useSyncStatus } from '@/lib/offline-store';

export function SyncStatusPill({ compact = false }: { compact?: boolean }) {
  const { online, pendingCount, syncing, triggerSync } = useSyncStatus();
  const [lang] = useAppLanguage();

  const onlineText = lang === 'ta' ? 'ஆன்லைன்' : 'Online';
  const offlineText = lang === 'ta' ? 'ஆஃப்லைன்' : 'Offline';

  return (
    <div className="inline-flex items-center gap-1.5">
      <div
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
          online
            ? pendingCount > 0
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            : 'border-rose-300 bg-rose-50 text-rose-800'
        }`}
        title={
          online
            ? pendingCount > 0
              ? `${pendingCount} offline change(s) ready to sync`
              : 'Connected to Spice Kitchen Cloud'
            : 'Offline mode — orders & bills are saved locally on this device'
        }
      >
        {online ? (
          <Wifi className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 text-rose-600" />
        )}
        <span>{online ? onlineText : offlineText}</span>
        {pendingCount > 0 ? (
          <span className="rounded-full bg-[#C30B12] px-1.5 py-0.5 text-[10px] font-black text-white">
            {compact ? pendingCount : `${pendingCount} queued`}
          </span>
        ) : null}
      </div>

      {pendingCount > 0 && online ? (
        <button
          type="button"
          onClick={() => void triggerSync()}
          disabled={syncing}
          className="inline-flex items-center gap-1 rounded-full border border-[#F7941D]/40 bg-[#FFF8F6] px-2.5 py-1 text-[11px] font-bold text-[#9B080E] hover:bg-[#FAC50F]/25 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Syncing…' : lang === 'ta' ? 'இப்போது ஒத்திசை' : 'Sync Now'}</span>
        </button>
      ) : null}
    </div>
  );
}

'use client';

import { useEffect } from 'react';
import { syncOutboxNow } from '@/lib/offline-store';

export function PwaInit() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore if unsupported in embedded preview
      });
    }

    const runSync = () => {
      if (navigator.onLine) {
        void syncOutboxNow();
      }
    };

    const onOnline = () => runSync();
    const onVis = () => {
      if (document.visibilityState === 'visible') runSync();
    };

    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVis);

    const timer = setInterval(runSync, 12_000);
    const initTimer = setTimeout(runSync, 1500);

    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(timer);
      clearTimeout(initTimer);
    };
  }, []);

  return null;
}

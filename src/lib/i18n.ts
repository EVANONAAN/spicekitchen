'use client';

import { useSyncExternalStore } from 'react';
import type { AppLang } from './types';

export * from './translations';

const LANG_STORAGE_KEY = 'sk_lang';
const LANG_EVENT = 'sk-lang-change';

function getSnapshotLang(): AppLang {
  if (typeof window === 'undefined') return 'en';
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY) === 'ta' ? 'ta' : 'en';
  } catch {
    return 'en';
  }
}

function getServerSnapshotLang(): AppLang {
  return 'en';
}

function subscribeLang(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener(LANG_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(LANG_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function setAppLanguage(lang: AppLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new Event(LANG_EVENT));
}

export function useAppLanguage(): [AppLang, (lang: AppLang) => void] {
  const lang = useSyncExternalStore(subscribeLang, getSnapshotLang, getServerSnapshotLang);
  return [lang, setAppLanguage];
}

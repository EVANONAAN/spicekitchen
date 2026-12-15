'use client';

import { useState, useSyncExternalStore } from 'react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';

const SESSION_KEY = 'spice-kitchen-staff-unlocked';
const AUTH_EVENT = 'spice-kitchen-auth-change';

function subscribeAuth(callback: () => void) {
  window.addEventListener(AUTH_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(AUTH_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function getAuthSnapshot(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

export function PinGate({
  title,
  requirePin,
  children,
}: {
  title: string;
  requirePin: boolean;
  children: React.ReactNode;
}) {
  const storedUnlocked = useSyncExternalStore(
    subscribeAuth,
    getAuthSnapshot,
    getServerSnapshot
  );
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const unlocked = !requirePin || storedUnlocked;

  async function verifyPin(candidate: string) {
    setChecking(true);
    setError('');
    try {
      const res = await fetch('/api/auth/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: candidate }),
      });
      if (res.ok) {
        try {
          sessionStorage.setItem(SESSION_KEY, 'true');
          window.dispatchEvent(new Event(AUTH_EVENT));
        } catch {
          // Ignore
        }
      } else {
        setError('Incorrect staff PIN. Try 1234 if using default setup.');
      }
    } catch {
      setError('Could not verify PIN right now.');
    } finally {
      setChecking(false);
    }
  }

  if (unlocked) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center justify-center px-4">
      <div className="w-full rounded-3xl border border-[#F1D8D6] bg-white p-7 shadow-xl shadow-red-950/5">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C30B12] text-[#FAC50F] shadow-sm">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-center font-display text-2xl font-bold text-[#1B1112]">
          {title}
        </h1>
        <p className="mt-1 text-center text-sm text-[#6B4C4E]">
          Enter your staff PIN to access SPICE KITCHEN operations.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void verifyPin(pin);
          }}
          className="mt-6 space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#6B4C4E]">
              Staff PIN
            </label>
            <div className="relative">
              <KeyRound className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C30B12]" />
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Enter 4-digit PIN"
                className="w-full rounded-2xl border border-[#ECCACA] bg-[#FFF8F6] py-3 pr-4 pl-10 text-base font-semibold tracking-widest text-[#1B1112] outline-none focus:border-[#C30B12] focus:bg-white"
                autoFocus
              />
            </div>
          </div>

          {error ? (
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={checking || !pin.trim()}
            className="w-full rounded-2xl bg-[#C30B12] py-3 text-sm font-bold text-white transition hover:bg-[#9B080E] disabled:opacity-50"
          >
            {checking ? 'Verifying...' : 'Unlock Panel'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between rounded-2xl border border-[#F7941D]/40 bg-[#FFF7E6] px-3.5 py-2.5 text-xs text-[#7A3E00]">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-4 w-4 text-[#F7941D]" />
            Default PIN: <code className="font-mono font-bold">1234</code>
          </span>
          <button
            type="button"
            onClick={() => void verifyPin('1234')}
            className="font-bold text-[#C30B12] underline hover:text-[#9B080E]"
          >
            Quick Unlock
          </button>
        </div>
      </div>
    </div>
  );
}

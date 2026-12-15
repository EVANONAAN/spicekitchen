import type { Order } from './types';

let sharedAudioCtx: AudioContext | null = null;

export function unlockAudio(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume();
      }
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    return true;
  } catch {
    return false;
  }
}

export function playAttentionChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const notes = [587.33, 880, 1174.66]; // D5 -> A5 -> D6 warm café chime

    notes.forEach((freq, idx) => {
      if (!sharedAudioCtx) return;
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);

      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

function formatSpokenOrderId(orderId: string): string {
  // Turns "SK-104" into "S K 1 0 4" so speech synthesis pronounces it clearly
  return orderId.replace(/-/g, ' ').split('').join(' ');
}

export function buildAnnouncementText(
  order: Pick<Order, 'id' | 'tokenNumber' | 'customerName'>,
  template: string
): string {
  const spokenId = formatSpokenOrderId(order.id);
  const name = order.customerName || 'Guest';
  return template
    .replaceAll('{orderId}', spokenId)
    .replaceAll('{token}', String(order.tokenNumber))
    .replaceAll('{customerName}', name);
}

export function speakText(text: string, rate = 0.95): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.pitch = 1.02;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang === 'en-IN') ||
      voices.find((v) => v.lang.startsWith('en-')) ||
      voices[0];
    if (preferred) {
      utterance.voice = preferred;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function announceOrderReady(
  order: Pick<Order, 'id' | 'tokenNumber' | 'customerName'>,
  template: string,
  rate = 0.95
): string {
  playAttentionChime();
  const text = buildAnnouncementText(order, template);
  setTimeout(() => {
    speakText(text, rate);
  }, 380);
  return text;
}

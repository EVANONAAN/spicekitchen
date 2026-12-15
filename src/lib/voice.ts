import type { Order, VoiceLocale } from './types';

let sharedAudioCtx: AudioContext | null = null;

interface QueuedAnnouncement {
  text: string;
  rate: number;
  locale: VoiceLocale;
}

const announcementQueue: QueuedAnnouncement[] = [];
let isSpeaking = false;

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
    const notes = [587.33, 880, 1174.66]; // D5 -> A5 -> D6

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

function pickVoice(voices: SpeechSynthesisVoice[], locale: VoiceLocale): SpeechSynthesisVoice | undefined {
  const langPrefix = locale.split('-')[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix.toLowerCase())) ||
    voices.find((v) => v.lang === 'en-IN') ||
    voices.find((v) => v.lang.startsWith('en-')) ||
    voices[0]
  );
}

function processQueue(): void {
  if (isSpeaking || announcementQueue.length === 0) return;
  if (typeof window === 'undefined') {
    announcementQueue.length = 0;
    return;
  }

  const next = announcementQueue.shift();
  if (!next) return;

  isSpeaking = true;
  playAttentionChime();

  setTimeout(() => {
    if (!('speechSynthesis' in window)) {
      isSpeaking = false;
      processQueue();
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(next.text);
      utterance.lang = next.locale;
      utterance.rate = next.rate;
      utterance.pitch = 1.02;
      utterance.volume = 1;

      const voices = window.speechSynthesis.getVoices();
      const preferred = pickVoice(voices, next.locale);
      if (preferred) {
        utterance.voice = preferred;
      }

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(watchdog);
        isSpeaking = false;
        setTimeout(processQueue, 250);
      };

      // Safety watchdog in case a mobile browser fails to fire onend
      const watchdog = setTimeout(finish, 12000);
      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.speak(utterance);
    } catch {
      isSpeaking = false;
      setTimeout(processQueue, 250);
    }
  }, 380);
}

export function announceOrderReady(
  order: Pick<Order, 'id' | 'tokenNumber' | 'customerName'>,
  template: string,
  rate = 0.95,
  locale: VoiceLocale = 'en-IN'
): string {
  const text = buildAnnouncementText(order, template);
  announcementQueue.push({ text, rate, locale });
  processQueue();
  return text;
}

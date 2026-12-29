import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { api } from './api';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(iso);
  }
}

export function humanize(value: string | null | undefined): string {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
}

export const CATEGORY_META: Record<string, { en: string; te: string; color: string; bg: string }> = {
  water: { en: 'Drinking Water', te: 'త్రాగునీరు', color: '#0284c7', bg: 'bg-sky-50 text-sky-800 border-sky-200' },
  roads: { en: 'Roads & Access', te: 'రోడ్లు & మార్గాలు', color: '#d97706', bg: 'bg-amber-50 text-amber-800 border-amber-200' },
  drainage: { en: 'Drainage', te: 'డ్రైనేజీ', color: '#0d7a7b', bg: 'bg-teal-50 text-teal-800 border-teal-200' },
  streetlight: { en: 'Streetlights', te: 'వీధి దీపాలు', color: '#7c3aed', bg: 'bg-violet-50 text-violet-800 border-violet-200' },
  sanitation: { en: 'Sanitation', te: 'పారిశుధ్యం', color: '#16a34a', bg: 'bg-green-50 text-green-800 border-green-200' },
  land: { en: 'Land & Survey', te: 'భూమి & సర్వే', color: '#b45309', bg: 'bg-orange-50 text-orange-800 border-orange-200' },
  pension_welfare: { en: 'Schemes & Welfare', te: 'పథకాలు & సంక్షేమం', color: '#db2777', bg: 'bg-pink-50 text-pink-800 border-pink-200' },
  other: { en: 'General Issue', te: 'సాధారణ సమస్య', color: '#475569', bg: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const STATUS_BADGE: Record<string, { en: string; te: string; cls: string }> = {
  registered: { en: 'Registered', te: 'నమోదైంది', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  assigned: { en: 'Assigned', te: 'కేటాయించబడింది', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  in_progress: { en: 'In Progress', te: 'పురోగతిలో ఉంది', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  resolved_pending_verification: { en: 'Awaiting Citizen Verification', te: 'పౌర ధృవీకరణ పెండింగ్', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  citizen_confirmed: { en: 'Citizen Confirmed', te: 'పౌరుడు నిర్ధారించారు', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  disputed: { en: 'Disputed Closure', te: 'వివాదాస్పదం / పరిష్కారం కాలేదు', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
  reopened: { en: 'Reopened', te: 'మళ్ళీ తెరవబడింది', cls: 'bg-red-50 text-red-800 border-red-200' },
};

export const OBJECTION_GROUP_LABELS: Record<string, { en: string; te: string }> = {
  compensation_concerns: { en: 'Compensation Concerns', te: 'పరిహార సమస్యలు' },
  valuation_dispute: { en: 'Valuation Disputes', te: 'మదింపు వివాదాలు' },
  livelihood_impact: { en: 'Livelihood Impact', te: 'జీవనోపాధి ప్రభావం' },
  access_road: { en: 'Access-Road Issues', te: 'దారి / యాక్సెస్ రోడ్డు సమస్యలు' },
  missing_notification: { en: 'Missing Notifications', te: 'నోటీసు అందకపోవడం' },
  survey_discrepancy: { en: 'Survey Discrepancies', te: 'సర్వే తేడాలు' },
};

let sharedAudio: HTMLAudioElement | null = null;

/** Call inside a user click/tap handler to unlock audio playback for async voice replies. */
export function unlockAudioPlayback(): void {
  if (typeof window === 'undefined') return;
  if (!sharedAudio) {
    sharedAudio = new Audio();
  }
  try {
    // Silent 1-sample wav data URI to unlock browser autoplay policy on user gesture
    sharedAudio.src =
      'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    sharedAudio.play().catch(() => {});
  } catch {
    // Ignore
  }
}

export function stopSpeaking(): void {
  if (sharedAudio) {
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakBrowserTTS(
  text: string,
  lang: 'te' | 'en' = 'te',
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): Promise<void> {
  if (typeof window === 'undefined' || !text.trim()) {
    callbacks?.onEnd?.();
    return;
  }
  stopSpeaking();

  try {
    if (localStorage.getItem('gramsetu_token')) {
      const resp = await api.post(
        '/voice-agent/tts',
        { text, language: lang },
        { responseType: 'blob' }
      );
      const url = URL.createObjectURL(resp.data);
      const audio = sharedAudio || new Audio();
      sharedAudio = audio;
      audio.src = url;
      callbacks?.onStart?.();
      await new Promise<void>((resolve) => {
        audio.onended = () => {
          URL.revokeObjectURL(url);
          callbacks?.onEnd?.();
          resolve();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          callbacks?.onEnd?.();
          resolve();
        };
        audio.play().catch(() => {
          URL.revokeObjectURL(url);
          callbacks?.onEnd?.();
          resolve();
        });
      });
      return;
    }
  } catch {
    // Fall back to browser SpeechSynthesis below
  }

  if (!('speechSynthesis' in window)) {
    callbacks?.onEnd?.();
    return;
  }
  try {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    utter.rate = 0.95;
    callbacks?.onStart?.();
    await new Promise<void>((resolve) => {
      utter.onend = () => {
        callbacks?.onEnd?.();
        resolve();
      };
      utter.onerror = () => {
        callbacks?.onEnd?.();
        resolve();
      };
      window.speechSynthesis.speak(utter);
    });
  } catch {
    callbacks?.onEnd?.();
  }
}

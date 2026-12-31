export interface NovaVoicePrefs {
  enabled: boolean;
  autoGreet: boolean;
  lang: 'en-IN' | 'hi-IN';
  voiceURI: string;
  rate: number;
  volume: number;
}

const STORAGE_KEY = 'obsidianx_nova_voice_prefs';

export const DEFAULT_NOVA_VOICE_PREFS: NovaVoicePrefs = {
  enabled: true,
  autoGreet: true,
  lang: 'en-IN',
  voiceURI: '',
  rate: 0.98,
  volume: 1.0,
};

export function loadNovaVoicePrefs(): NovaVoicePrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_NOVA_VOICE_PREFS;
    const parsed = JSON.parse(raw) as Partial<NovaVoicePrefs>;
    return {
      enabled: parsed.enabled !== false,
      autoGreet: parsed.autoGreet !== false,
      lang: parsed.lang === 'hi-IN' ? 'hi-IN' : 'en-IN',
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      rate: typeof parsed.rate === 'number' && parsed.rate >= 0.6 && parsed.rate <= 1.5 ? parsed.rate : 0.98,
      volume: typeof parsed.volume === 'number' && parsed.volume >= 0 && parsed.volume <= 1 ? parsed.volume : 1.0,
    };
  } catch {
    return DEFAULT_NOVA_VOICE_PREFS;
  }
}

export function saveNovaVoicePrefs(prefs: NovaVoicePrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

const FEMALE_NAME_HINTS =
  /female|heera|neerja|swara|kavya|ananya|aditi|raveena|priya|veena|lekha|isha|sangeeta|kalpana|shruti|zira|samantha|aria|jenny|ava|emma|google\s+(english\s+\(india\)|हिन्दी|hindi)/i;

export function scoreIndianFemaleVoice(v: SpeechSynthesisVoice, targetLang: 'en-IN' | 'hi-IN'): number {
  let score = 0;
  const lang = v.lang.toLowerCase();
  const name = v.name.toLowerCase();

  if (lang === targetLang.toLowerCase()) score += 60;
  else if (lang.startsWith(targetLang.slice(0, 2))) score += 28;
  else if (lang.includes('-in') || lang.includes('_in')) score += 22;

  if (FEMALE_NAME_HINTS.test(name)) score += 35;
  if (/natural|neural|online|premium|enhanced/i.test(name)) score += 18;
  if (/male|ravi|prabhat|madhur|david|mark|george|daniel|ryan/i.test(name)) score -= 45;
  if (v.name.toLowerCase().includes('india') || v.name.toLowerCase().includes('हिन्दी')) score += 20;
  return score;
}

export function listInstalledVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices();
}

export function getSortedPreferredVoices(targetLang: 'en-IN' | 'hi-IN'): SpeechSynthesisVoice[] {
  const all = listInstalledVoices();
  return [...all].sort((a, b) => scoreIndianFemaleVoice(b, targetLang) - scoreIndianFemaleVoice(a, targetLang));
}

export function pickBestVoice(prefs: NovaVoicePrefs): SpeechSynthesisVoice | null {
  const all = listInstalledVoices();
  if (all.length === 0) return null;
  if (prefs.voiceURI) {
    const exact = all.find((v) => v.voiceURI === prefs.voiceURI);
    if (exact) return exact;
  }
  const sorted = getSortedPreferredVoices(prefs.lang);
  return sorted[0] || null;
}

export function getGreetingText(userName: string, lang: 'en-IN' | 'hi-IN'): string {
  const first = (userName || '').trim().split(/\s+/)[0];
  if (lang === 'hi-IN') {
    return first
      ? `Welcome back, ${first}! Main NOVA hoon. Aaj main aapki kya madad kar sakti hoon?`
      : 'Welcome back! Main NOVA hoon. Aaj main aapki kya madad kar sakti hoon?';
  }
  return first
    ? `Welcome back, ${first}! I'm NOVA. What can I help you with today?`
    : "Welcome back! I'm NOVA. What can I help you with today?";
}

export function speakNovaText(
  text: string,
  prefs: NovaVoicePrefs,
  callbacks?: {onStart?: () => void; onEnd?: () => void; onError?: () => void},
  forceSpeak = false,
): boolean {
  if ((!prefs.enabled && !forceSpeak) || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const clean = text.replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 320);
  if (!clean) return false;
  try {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(clean);
    const chosen = pickBestVoice(prefs);
    if (chosen) {
      utt.voice = chosen;
      utt.lang = chosen.lang;
    } else {
      utt.lang = prefs.lang;
    }
    utt.rate = prefs.rate;
    utt.volume = prefs.volume;
    utt.pitch = 1.04; // warm natural female inflection without robotic sharpness
    utt.onstart = () => callbacks?.onStart?.();
    utt.onend = () => callbacks?.onEnd?.();
    utt.onerror = () => callbacks?.onError?.();
    window.speechSynthesis.speak(utt);
    return true;
  } catch {
    callbacks?.onError?.();
    return false;
  }
}

export function stopNovaSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Genuine built-in offline English <-> Hindi phrase & core vocabulary dictionary.
 * Clearly reports coverage percentage and never pretends a neural NMT model is installed.
 */

const EN_TO_HI_PHRASES: Record<string, string> = {
  'hello': 'नमस्ते',
  'hi': 'नमस्ते',
  'good morning': 'सुप्रभात',
  'good evening': 'शुभ संध्या',
  'good night': 'शुभ रात्रि',
  'thank you': 'धन्यवाद',
  'thanks': 'धन्यवाद',
  'please': 'कृपया',
  'sorry': 'माफ़ कीजिए',
  'yes': 'हाँ',
  'no': 'नहीं',
  'help': 'मदद',
  'emergency': 'आपातकाल',
  'i need help': 'मुझे मदद चाहिए',
  'send file': 'फ़ाइल भेजें',
  'receive file': 'फ़ाइल प्राप्त करें',
  'file saved': 'फ़ाइल सहेजी गई',
  'device connected': 'डिवाइस कनेक्ट हो गया',
  'no internet': 'इंटरनेट नहीं है',
  'offline mode': 'ऑफ़लाइन मोड',
  'share location': 'स्थान साझा करें',
  'open settings': 'सेटिंग्स खोलें',
  'how are you': 'आप कैसे हैं',
  'welcome': 'स्वागत है',
  'wait': 'रुकिए',
  'stop': 'रुकें',
  'come here': 'यहाँ आइए',
  'call me': 'मुझे कॉल करें',
  'where are you': 'आप कहाँ हैं',
  'battery low': 'बैटरी कम है',
  'storage full': 'स्टोरेज भर गया है',
  'meeting': 'बैठक',
  'classroom': 'कक्षा',
  'homework': 'गृहकार्य',
  'notes': 'नोट्स',
  'document': 'दस्तावेज़',
  'video': 'वीडियो',
  'photo': 'फ़ोटो',
  'music': 'संगीत',
  'message': 'संदेश',
  'group': 'समूह',
  'safe': 'सुरक्षित',
  'danger': 'खतरा',
  'water': 'पानी',
  'food': 'भोजन',
  'hospital': 'अस्पताल',
  'doctor': 'डॉक्टर',
  'police': 'पुलिस',
  'home': 'घर',
  'school': 'विद्यालय',
  'friend': 'मित्र',
  'family': 'परिवार',
  'today': 'आज',
  'tomorrow': 'कल',
  'yesterday': 'कल (बीता हुआ)',
  'now': 'अभी',
  'later': 'बाद में',
  'good': 'अच्छा',
  'bad': 'बुरा',
  'open': 'खोलें',
  'close': 'बंद करें',
  'save': 'सहेजें',
  'delete': 'हटाएँ',
  'send': 'भेजें',
  'receive': 'प्राप्त करें',
  'connect': 'कनेक्ट करें',
  'disconnect': 'डिस्कनेक्ट करें',
  'search': 'खोजें',
  'download': 'डाउनलोड',
  'upload': 'अपलोड',
  'backup': 'बैकअप',
  'password': 'पासवर्ड',
  'privacy': 'गोपनीयता',
  'security': 'सुरक्षा',
  'file': 'फ़ाइल',
  'folder': 'फ़ोल्डर',
  'storage': 'स्टोरेज',
  'device': 'डिवाइस',
  'network': 'नेटवर्क',
  'error': 'त्रुटि',
  'done': 'पूर्ण',
  'ready': 'तैयार',
};

const HI_TO_EN_PHRASES: Record<string, string> = {};
for (const [en, hi] of Object.entries(EN_TO_HI_PHRASES)) {
  if (!HI_TO_EN_PHRASES[hi]) {
    HI_TO_EN_PHRASES[hi] = en;
  }
}

export const BUILT_IN_PHRASE_COUNT = Object.keys(EN_TO_HI_PHRASES).length;

export function translateOfflineDictionary(
  input: string,
  sourceLang: 'en' | 'hi',
  targetLang: 'en' | 'hi',
): {
  translated: string;
  coveragePct: number;
  mode: 'offline-dictionary' | 'partial-dictionary';
  unmatchedWords: string[];
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return {translated: '', coveragePct: 0, mode: 'offline-dictionary', unmatchedWords: []};
  }
  if (sourceLang === targetLang) {
    return {translated: trimmed, coveragePct: 100, mode: 'offline-dictionary', unmatchedWords: []};
  }

  const dict = sourceLang === 'en' ? EN_TO_HI_PHRASES : HI_TO_EN_PHRASES;
  const exactKey = sourceLang === 'en' ? trimmed.toLowerCase().replace(/[.!?]+$/, '') : trimmed.replace(/[।.!?]+$/, '');
  if (dict[exactKey]) {
    return {
      translated: dict[exactKey],
      coveragePct: 100,
      mode: 'offline-dictionary',
      unmatchedWords: [],
    };
  }

  // Word-by-word lookup fallback with honest unmatched reporting
  const words = trimmed.split(/\s+/);
  let matched = 0;
  const unmatchedWords: string[] = [];
  const out = words.map((raw) => {
    const clean =
      sourceLang === 'en'
        ? raw.toLowerCase().replace(/[^a-z0-9]/g, '')
        : raw.replace(/[।,.!?]/g, '');
    if (clean && dict[clean]) {
      matched += 1;
      return dict[clean];
    }
    if (clean) unmatchedWords.push(raw);
    return raw;
  });

  const coveragePct = words.length > 0 ? Math.round((matched / words.length) * 100) : 0;
  return {
    translated: out.join(' '),
    coveragePct,
    mode: coveragePct === 100 ? 'offline-dictionary' : 'partial-dictionary',
    unmatchedWords,
  };
}

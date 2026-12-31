import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type {VisionHistoryEntry} from '../../types';
import {loadNovaVoicePrefs, speakNovaText, stopNovaSpeech} from '../../utils/novaVoice';

interface NovaVisionViewProps {
  userId: string;
  isOnline: boolean;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const QUICK_PROMPTS = [
  'What is this object?',
  'Read this document verbatim.',
  'Explain this diagram step by step.',
  'What is written here?',
  'Explain this machine or tool.',
  'Give me educational details about this.',
];

interface LocalImageStats {
  width: number;
  height: number;
  aspectRatio: string;
  brightnessPct: number;
  contrastLevel: 'Low' | 'Balanced' | 'High';
  dominantHex: string[];
  fileSizeKb?: number;
}

function getStorageKey(userId: string): string {
  return `obsidianx_vision_history_${userId || 'guest'}`;
}

function loadHistory(userId: string): VisionHistoryEntry[] {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Filter out any legacy failed entries so history only displays clean analyses
    return parsed.filter((x) => x && !x.error).slice(0, 20);
  } catch {
    return [];
  }
}

function saveHistory(userId: string, list: VisionHistoryEntry[]): void {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(list.slice(0, 20)));
  } catch {
    // quota safe fallback
  }
}

function analyzeImageLocally(img: HTMLImageElement, fileSizeBytes?: number): LocalImageStats {
  const sampleCanvas = document.createElement('canvas');
  const sw = 64;
  const sh = Math.max(1, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * sw));
  sampleCanvas.width = sw;
  sampleCanvas.height = sh;
  const ctx = sampleCanvas.getContext('2d');
  if (!ctx) {
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      aspectRatio: `${img.naturalWidth}:${img.naturalHeight}`,
      brightnessPct: 0,
      contrastLevel: 'Balanced',
      dominantHex: [],
      fileSizeKb: fileSizeBytes ? Math.round(fileSizeBytes / 1024) : undefined,
    };
  }
  ctx.drawImage(img, 0, 0, sw, sh);
  const data = ctx.getImageData(0, 0, sw, sh).data;
  let sumLum = 0;
  let minLum = 255;
  let maxLum = 0;
  const buckets = new Map<string, number>();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    sumLum += lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
    const qr = Math.round(r / 48) * 48;
    const qg = Math.round(g / 48) * 48;
    const qb = Math.round(b / 48) * 48;
    const hex = `#${[qr, qg, qb].map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`;
    buckets.set(hex, (buckets.get(hex) || 0) + 1);
  }
  const pixels = data.length / 4;
  const avgLum = pixels > 0 ? sumLum / pixels : 0;
  const spread = maxLum - minLum;
  const dominantHex = Array.from(buckets.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([hex]) => hex);
  const ratio = img.naturalWidth && img.naturalHeight ? (img.naturalWidth / img.naturalHeight).toFixed(2) : '1.00';

  return {
    width: img.naturalWidth,
    height: img.naturalHeight,
    aspectRatio: `${ratio}:1`,
    brightnessPct: Math.round((avgLum / 255) * 100),
    contrastLevel: spread > 175 ? 'High' : spread < 95 ? 'Low' : 'Balanced',
    dominantHex,
    fileSizeKb: fileSizeBytes ? Math.round(fileSizeBytes / 1024) : undefined,
  };
}

function makeThumbnail(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const tw = 220;
      const th = Math.max(1, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * tw));
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0, tw, th);
      resolve(c.toDataURL('image/jpeg', 0.65));
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

function compressForVision(dataUrl: string): Promise<{dataUrl: string; mimeType: string; stats: LocalImageStats}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const stats = analyzeImageLocally(img);
      const maxDim = 1024;
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (w > maxDim || h > maxDim) {
        const scale = maxDim / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable.'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const jpeg = c.toDataURL('image/jpeg', 0.8);
      resolve({dataUrl: jpeg, mimeType: 'image/jpeg', stats});
    };
    img.onerror = () => reject(new Error('Image format is not supported. Could not decode image.'));
    img.src = dataUrl;
  });
}

function mapHttpErrorMessage(status: number, isHtml: boolean): string {
  if (status === 404) return 'Vision service is currently unavailable (API route not found).';
  if (status === 413) return 'Image upload failed. Please choose a smaller image.';
  if (status === 429) return 'Vision service rate limit reached. Please retry shortly.';
  if (status === 401 || status === 403) return 'Invalid API configuration.';
  if (status === 504) return 'Request timed out. Please retry.';
  if (status === 503) return 'Vision service is currently unavailable.';
  if (isHtml) return `Vision service returned an unexpected server response (HTTP ${status}).`;
  return `Vision service is currently unavailable (HTTP ${status}).`;
}

export const NovaVisionView: React.FC<NovaVisionViewProps> = ({
  userId,
  isOnline,
  onBack,
  onToast,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{stop: () => void} | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedMime, setCapturedMime] = useState<string>('image/jpeg');
  const [localStats, setLocalStats] = useState<LocalImageStats | null>(null);

  const [question, setQuestion] = useState('');
  const [lastAttemptedQuestion, setLastAttemptedQuestion] = useState('');
  const [latestResult, setLatestResult] = useState<VisionHistoryEntry | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [history, setHistory] = useState<VisionHistoryEntry[]>(() => loadHistory(userId));

  useEffect(() => {
    setHistory(loadHistory(userId));
  }, [userId]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      recognitionRef.current?.stop();
      stopNovaSpeech();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API is unavailable on this browser or insecure connection. Use Gallery upload instead.');
        return;
      }
      stopCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {facingMode: {ideal: mode}, width: {ideal: 1280}, height: {ideal: 720}},
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);
        setFacingMode(mode);
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            void videoRef.current.play().catch(() => undefined);
          }
        });
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError('Camera permission denied. Enable camera access in your browser/device settings or pick a photo from Gallery.');
        } else if (name === 'NotFoundError') {
          setCameraError('No camera hardware detected on this device. You can select any image from Gallery.');
        } else {
          setCameraError(`Unable to start camera: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
      }
    },
    [facingMode, stopCamera],
  );

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const raw = canvas.toDataURL('image/jpeg', 0.85);
    try {
      const processed = await compressForVision(raw);
      setCapturedUrl(processed.dataUrl);
      setCapturedMime(processed.mimeType);
      setLocalStats(processed.stats);
      setErrorMsg(null);
      setLatestResult(null);
      stopCamera();
      onToast('Frame captured. Ask NOVA a question about it.');
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Image upload failed.');
    }
  };

  const handlePickGallery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      setErrorMsg('Image format is not supported. Please select a JPEG, PNG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const raw = String(reader.result || '');
        const processed = await compressForVision(raw);
        setCapturedUrl(processed.dataUrl);
        setCapturedMime(processed.mimeType);
        setLocalStats({...processed.stats, fileSizeKb: Math.round(file.size / 1024)});
        setErrorMsg(null);
        setLatestResult(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Image upload failed.');
      }
    };
    reader.onerror = () => setErrorMsg('Image upload failed. Could not read selected file.');
    reader.readAsDataURL(file);
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      onToast('Voice input is not supported in this browser — type your question instead.');
      return;
    }
    const rec = new SR();
    const prefs = loadNovaVoicePrefs();
    rec.lang = prefs.lang || 'en-IN';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const txt = ev.results?.[0]?.[0]?.transcript || '';
      if (txt) setQuestion(txt);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleAnalyze = async (promptOverride?: string) => {
    if (!capturedUrl) {
      setErrorMsg('Capture a photo or select an image from your gallery first.');
      return;
    }
    const qText = (promptOverride ?? question).trim() || 'Identify and clearly explain what is in this image.';
    setQuestion(qText);
    setLastAttemptedQuestion(qText);
    setErrorMsg(null);
    setAnalyzing(true);

    const thumb = await makeThumbnail(capturedUrl);
    if (!isOnline) {
      const localSummary = localStats
        ? `Offline Mode: Advanced visual AI requires an online connection because no local vision model is installed. On-device scan completed:\n• Resolution: ${localStats.width}×${localStats.height} (${localStats.aspectRatio})\n• Brightness: ${localStats.brightnessPct}% • Contrast: ${localStats.contrastLevel}\n• Dominant tones: ${localStats.dominantHex.join(', ') || 'N/A'}\nReconnect to analyze objects, read documents, or explain diagrams.`
        : 'Offline Mode: Advanced visual reasoning requires an internet connection.';
      const entry: VisionHistoryEntry = {
        id: `vis-${Date.now()}`,
        imageThumbDataUrl: thumb,
        mimeType: capturedMime,
        question: qText,
        answer: localSummary,
        mode: 'local_metadata',
        createdAt: Date.now(),
      };
      setLatestResult(entry);
      const next = [entry, ...history].slice(0, 20);
      setHistory(next);
      saveHistory(userId, next);
      setAnalyzing(false);
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 50000);

    try {
      const voicePrefs = loadNovaVoicePrefs();
      const res = await fetch('/api/nova/vision', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: capturedUrl,
          mimeType: capturedMime,
          question: qText,
          lang: voicePrefs.lang === 'hi-IN' ? 'hi' : 'en',
        }),
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const rawBody = await res.text();
      const looksLikeHtml =
        contentType.includes('text/html') || /^\s*<!doctype|^\s*<html/i.test(rawBody);

      let parsed: {ok?: boolean; answer?: string; error?: string; code?: string; analyzedAt?: number} | null = null;
      if (!looksLikeHtml && rawBody.trim().length > 0 && contentType.includes('application/json')) {
        try {
          parsed = JSON.parse(rawBody) as {
            ok?: boolean;
            answer?: string;
            error?: string;
            code?: string;
            analyzedAt?: number;
          };
        } catch (parseErr) {
          console.error('[NOVA VISION PARSE ERROR]', res.status, contentType, parseErr, rawBody.slice(0, 240));
          throw new Error(`Vision service returned an unreadable response (HTTP ${res.status}).`);
        }
      }

      if (!res.ok) {
        if (looksLikeHtml || !parsed) {
          console.error('[NOVA VISION HTTP ERROR]', res.status, contentType, rawBody.slice(0, 240));
          throw new Error(mapHttpErrorMessage(res.status, looksLikeHtml));
        }
        console.error('[NOVA VISION API ERROR]', res.status, parsed.code, parsed.error);
        throw new Error(parsed.error || mapHttpErrorMessage(res.status, false));
      }

      if (looksLikeHtml || !parsed || !parsed.ok || typeof parsed.answer !== 'string' || !parsed.answer.trim()) {
        console.error('[NOVA VISION INVALID PAYLOAD]', res.status, contentType, rawBody.slice(0, 240));
        throw new Error('Vision service returned an unexpected response. Please retry.');
      }

      const entry: VisionHistoryEntry = {
        id: `vis-${Date.now()}`,
        imageThumbDataUrl: thumb,
        mimeType: capturedMime,
        question: qText,
        answer: parsed.answer.trim(),
        mode: 'online_ai',
        createdAt: typeof parsed.analyzedAt === 'number' ? parsed.analyzedAt : Date.now(),
      };
      setLatestResult(entry);
      const next = [entry, ...history].slice(0, 20);
      setHistory(next);
      saveHistory(userId, next);

      if (voicePrefs.enabled) {
        speakNovaText(entry.answer, voicePrefs, {
          onStart: () => setSpeaking(true),
          onEnd: () => setSpeaking(false),
          onError: () => setSpeaking(false),
        });
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      const userMsg = isAbort
        ? 'Request timed out. Please retry.'
        : err instanceof Error
          ? err.message
          : 'Vision service is currently unavailable.';
      console.error('[NOVA VISION FAILURE]', err);
      // Do NOT save failed requests into Vision Analysis History
      setErrorMsg(userMsg);
    } finally {
      window.clearTimeout(timeoutId);
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onBack();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1D2330] bg-[#0B0E15] text-[#D3D8E1] hover:border-[#FF174F]/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-['Outfit'] text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <Camera className="h-5 w-5 text-[#FF174F]" />
              NOVA VISION
            </h1>
            <p className="text-xs text-[#969EAF]">
              Explicit-permission camera &amp; gallery intelligence powered by NOVA.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-300">
              <WifiOff className="h-3.5 w-3.5" />
              Offline — Metadata Only
            </span>
          )}
          {speaking && (
            <button
              type="button"
              onClick={() => {
                stopNovaSpeech();
                setSpeaking(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#32D9FF]/30 bg-[#32D9FF]/10 px-3 py-1 text-[11px] font-semibold text-[#7CE6FF]"
            >
              <VolumeX className="h-3.5 w-3.5" />
              Stop Voice
            </button>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>
            You are currently offline. Basic on-device image analysis (resolution, brightness,
            contrast, and dominant color palette) runs locally. Advanced object identification,
            OCR document reading, and diagram explanation require an online connection.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Viewfinder / Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative overflow-hidden rounded-3xl border border-[#1D2330] bg-[#06080D] aspect-video flex items-center justify-center">
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-4 rounded-2xl border border-[#FF174F]/40">
                  <div className="absolute -top-0.5 -left-0.5 h-6 w-6 border-t-2 border-l-2 border-[#FF174F]" />
                  <div className="absolute -top-0.5 -right-0.5 h-6 w-6 border-t-2 border-r-2 border-[#FF174F]" />
                  <div className="absolute -bottom-0.5 -left-0.5 h-6 w-6 border-b-2 border-l-2 border-[#FF174F]" />
                  <div className="absolute -bottom-0.5 -right-0.5 h-6 w-6 border-b-2 border-r-2 border-[#FF174F]" />
                </div>
                <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[10px] font-semibold tracking-wider text-[#FF4D77] uppercase border border-[#FF174F]/40">
                  <span className="h-2 w-2 rounded-full bg-[#FF174F] animate-pulse" />
                  Live Camera Active
                </span>
              </>
            ) : capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Captured preview"
                className="h-full w-full object-contain bg-[#050609]"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 px-6 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#1D2330] bg-[#0E121B]">
                  <Camera className="h-7 w-7 text-[#64748B]" />
                </div>
                <p className="text-sm font-semibold text-[#D3D8E1]">Camera is off by default</p>
                <p className="max-w-sm text-xs text-[#7D879A]">
                  OBSIDIAN X never records or monitors your camera silently. Tap Activate Camera or
                  choose an image from your gallery.
                </p>
              </div>
            )}

            {analyzing && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#050609]/80 backdrop-blur-sm">
                <Loader2 className="h-8 w-8 animate-spin text-[#FF174F]" />
                <p className="text-xs font-semibold tracking-wide text-white">NOVA is analyzing your image…</p>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              {cameraError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {!cameraActive ? (
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF174F] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#FF174F]/20 hover:bg-[#E01045]"
              >
                <Camera className="h-4 w-4" />
                Activate Camera
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleCaptureFrame()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FF174F] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#FF174F]/25 hover:bg-[#E01045]"
                >
                  <Sparkles className="h-4 w-4" />
                  Capture Frame
                </button>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode === 'environment' ? 'user' : 'environment')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#1D2330] bg-[#10141F] px-3.5 py-2.5 text-xs font-semibold text-[#D3D8E1] hover:border-[#32D9FF]/40"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Flip Camera
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#1D2330] bg-[#10141F] px-3.5 py-2.5 text-xs font-semibold text-[#969EAF] hover:text-white"
                >
                  <CameraOff className="h-3.5 w-3.5" />
                  Stop Camera
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#1D2330] bg-[#0E121B] px-4 py-2.5 text-xs font-semibold text-[#D3D8E1] hover:border-[#32D9FF]/50"
            >
              <ImagePlus className="h-4 w-4 text-[#32D9FF]" />
              Select from Gallery
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handlePickGallery(e)}
            />
          </div>

          {localStats && (
            <div className="rounded-2xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-[0.14em] text-[#32D9FF] uppercase">
                  On-Device Instant Scan
                </span>
                <span className="text-[11px] font-['JetBrains_Mono'] text-[#969EAF]">
                  {localStats.width}×{localStats.height} ({localStats.aspectRatio})
                  {localStats.fileSizeKb ? ` • ${localStats.fileSizeKb} KB` : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#D3D8E1]">
                <span>Brightness: <strong>{localStats.brightnessPct}%</strong></span>
                <span>Contrast: <strong>{localStats.contrastLevel}</strong></span>
                {localStats.dominantHex.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#969EAF]">Tones:</span>
                    {localStats.dominantHex.map((hex) => (
                      <span
                        key={hex}
                        title={hex}
                        className="h-4 w-4 rounded-full border border-white/20"
                        style={{backgroundColor: hex}}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Prompt Bar */}
          <div className="rounded-2xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void handleAnalyze(chip)}
                  disabled={analyzing || !capturedUrl}
                  className="rounded-lg border border-[#1D2330] bg-[#151923] px-2.5 py-1 text-[11px] font-medium text-[#C5CCD9] transition hover:border-[#FF174F]/50 hover:text-white disabled:opacity-40"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAnalyze();
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                onClick={toggleVoiceInput}
                title="Ask by voice"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                  listening
                    ? 'border-[#FF174F] bg-[#FF174F]/20 text-[#FF4D77] animate-pulse'
                    : 'border-[#1D2330] bg-[#151923] text-[#D3D8E1] hover:border-[#32D9FF]/50'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder='Ask NOVA, e.g. "Read this document verbatim"'
                className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3.5 py-2.5 text-sm text-white placeholder-[#5E6779] focus:border-[#FF174F]/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={analyzing || !capturedUrl}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#FF174F] px-4 text-xs font-semibold text-white hover:bg-[#E01045] disabled:opacity-45"
              >
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Ask
              </button>
            </form>

            {errorMsg && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
                {capturedUrl && (
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void handleAnalyze(lastAttemptedQuestion || question)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-400/40 bg-red-500/20 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500/30 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </div>
            )}

            {latestResult && !errorMsg && (
              <div className="rounded-2xl border border-[#32D9FF]/30 bg-[#0E121B] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#7CE6FF]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {latestResult.mode === 'online_ai' ? 'NOVA Vision Analysis' : 'On-Device Instant Metadata'}
                  </span>
                  <span className="text-[10px] text-[#7D879A]">
                    {new Date(latestResult.createdAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'})}
                  </span>
                </div>
                <p className="text-xs font-semibold text-white">{latestResult.question}</p>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#D3D8E1]">
                  {latestResult.answer}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Visual Response Conversation History */}
        <div className="lg:col-span-5 flex flex-col rounded-3xl border border-[#1D2330] bg-[#0B0E15] overflow-hidden max-h-[700px]">
          <div className="flex items-center justify-between border-b border-[#1D2330] px-4 py-3.5">
            <div>
              <h2 className="font-['Outfit'] text-sm font-bold text-white">Vision Analysis History</h2>
              <p className="text-[11px] text-[#7D879A]">{history.length} saved inspection{history.length === 1 ? '' : 's'}</p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  setLatestResult(null);
                  saveHistory(userId, []);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#1D2330] px-2.5 py-1 text-[11px] text-[#969EAF] hover:border-red-500/40 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {history.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center text-center text-xs text-[#64748B]">
                <Sparkles className="mb-2 h-6 w-6 text-[#FF174F]/60" />
                Capture or upload an image and ask NOVA a question to see detailed visual analysis here.
              </div>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#1D2330] bg-[#0E121B] p-3 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    {item.imageThumbDataUrl && (
                      <img
                        src={item.imageThumbDataUrl}
                        alt="Analyzed thumbnail"
                        className="h-14 w-14 shrink-0 rounded-xl border border-white/10 object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.mode === 'online_ai'
                              ? 'bg-[#32D9FF]/15 text-[#7CE6FF]'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {item.mode === 'online_ai' ? 'NOVA Vision AI' : 'On-Device Scan'}
                        </span>
                        <span className="text-[10px] text-[#64748B]">
                          {new Date(item.createdAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-white">{item.question}</p>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#C5CCD9]">
                    {item.answer}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      speakNovaText(
                        item.answer,
                        loadNovaVoicePrefs(),
                        {
                          onStart: () => setSpeaking(true),
                          onEnd: () => setSpeaking(false),
                          onError: () => setSpeaking(false),
                        },
                        true,
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#32D9FF] hover:text-[#7CE6FF]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Read aloud
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

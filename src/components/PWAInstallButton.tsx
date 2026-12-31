import React, {useEffect, useState} from 'react';
import {Check, Copy, Download, QrCode, Smartphone, X} from 'lucide-react';
import QRCode from 'qrcode';
import {usePWAInstall} from '../hooks/useDeviceStatus';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');

  const isInFrame = typeof window !== 'undefined' && window.self !== window.top;
  const appUrl = typeof window !== 'undefined' ? `${window.location.origin}/` : '';

  useEffect(() => {
    if (!showGuide || !appUrl) return;
    let active = true;
    QRCode.toDataURL(appUrl, {
      width: 220,
      margin: 1,
      color: {dark: '#050609', light: '#FFFFFF'},
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [showGuide, appUrl]);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  if (isInstalled) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard permissions
      try {
        const input = document.createElement('input');
        input.value = appUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        // ignore
      }
    }
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#FF174F]/50 bg-[#FF174F]/15 px-3 py-2 text-xs font-semibold text-[#FF174F] transition-colors hover:bg-[#FF174F] hover:text-white whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#FF174F]/40 bg-[#151923] px-3 py-2 text-xs font-semibold text-[#D3D8E1] transition-colors hover:border-[#FF174F] hover:text-white whitespace-nowrap shrink-0"
      >
        <Smartphone className="h-3.5 w-3.5 text-[#FF174F]" />
        <span className="hidden sm:inline">Get App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <div
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 pt-safe pb-safe backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install OBSIDIAN X on your phone"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border border-[#FF174F]/35 bg-[#151923] p-5 sm:p-6 shadow-2xl text-[#D3D8E1]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Download OBSIDIAN X</h3>
                <p className="mt-0.5 text-xs text-[#969EAF]">
                  Install full-screen on Android or iPhone, or build an APK
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#969EAF] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isInFrame && (
              <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-950/35 p-3 text-xs leading-relaxed text-amber-200">
                You are inside an embedded preview. Scan the QR code below or copy the link into Chrome (Android) / Safari (iPhone) to install full-screen.
              </div>
            )}

            {/* Scannable QR Code for instant phone transfer */}
            <div className="mt-4 flex flex-col items-center rounded-2xl border border-white/10 bg-[#090A0E] p-4">
              {qrUrl ? (
                <div className="rounded-xl bg-white p-2.5 shadow-lg">
                  <img src={qrUrl} alt="Scan to open OBSIDIAN X on your phone" className="h-40 w-40 object-contain" />
                </div>
              ) : (
                <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-white/10 bg-[#151923] text-[#969EAF]">
                  <QrCode className="h-8 w-8" />
                </div>
              )}
              <p className="mt-2.5 text-center text-xs font-medium text-[#D3D8E1]">
                Scan with your phone camera to open directly
              </p>
              <input
                type="text"
                readOnly
                value={appUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="OBSIDIAN X app link"
                className="mt-2 w-full rounded-lg border border-white/10 bg-[#151923] px-3 py-1.5 text-center font-mono text-[11px] text-[#32D9FF] focus:border-[#FF174F] focus:outline-none"
              />
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              {isIOS ? (
                <div className="rounded-xl border border-white/10 bg-[#090A0E] p-3.5 space-y-1">
                  <p className="font-semibold text-[#32D9FF]">iPhone / iPad (Safari)</p>
                  <p className="leading-relaxed text-[#969EAF]">
                    1. Open the link in <strong className="text-white">Safari</strong>.<br />
                    2. Tap the <strong className="text-white">Share</strong> button (square with arrow).<br />
                    3. Tap <strong className="text-white">Add to Home Screen</strong>.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#090A0E] p-3.5 space-y-1">
                  <p className="font-semibold text-[#32D9FF]">Android (Google Chrome)</p>
                  <p className="leading-relaxed text-[#969EAF]">
                    1. Open the link in <strong className="text-white">Chrome</strong> (not inside another app).<br />
                    2. Tap the three-dot menu (<strong className="text-white">⋮</strong>) top-right.<br />
                    3. Tap <strong className="text-white">Install app</strong> (or Add to Home screen).
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-[#FF174F]/25 bg-[#090A0E] p-3.5 space-y-1">
                <p className="font-semibold text-[#FF174F]">Want a standalone .APK file?</p>
                <p className="leading-relaxed text-[#969EAF]">
                  Either publish your app and paste the HTTPS link into <strong className="text-white">pwabuilder.com</strong> (Android package), or push this repo to GitHub and download the ready <strong className="text-white">obsidian-x-debug-apk</strong> artifact built automatically by Actions.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1D2330] px-4 text-xs font-semibold text-white hover:border-[#32D9FF]/60"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Link copied!' : 'Copy link'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] flex-1 rounded-xl bg-[#FF174F] px-4 text-xs font-semibold text-white hover:bg-[#C60035]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

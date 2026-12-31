import React, {useState} from 'react';
import {ArrowRight, ShieldCheck, Sparkles, Wifi, X} from 'lucide-react';

interface OnboardingModalProps {
  open: boolean;
  onComplete: () => void;
}

const STEPS = [
  {
    title: 'Welcome to OBSIDIAN X',
    body: 'Your next-generation offline-first digital ecosystem by ANSH APPS. Use the local AI Assistant, offline Translator, encrypted DataBank, PC Bridge, Smart Backup, Collaboration Studio, and Creative Studio X without relying on mobile data.',
    icon: Sparkles,
  },
  {
    title: 'Connect & Exchange Honestly',
    body: 'Use the same Room ID or scan a QR invite to discover peers over WebRTC. Raw Bluetooth/Wi-Fi Direct drivers require the native Android APK built via GitHub Actions or Android Studio.',
    icon: Wifi,
  },
  {
    title: 'Privacy First — Zero Forced Permissions',
    body: 'OBSIDIAN X never asks for camera, microphone, or location permissions on startup. Each feature only asks when you press it, and Private Vault uses a local salted SHA-256 PIN lock.',
    icon: ShieldCheck,
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({open, onComplete}) => {
  const [step, setStep] = useState(0);
  if (!open) return null;

  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-cyan-500/30 bg-white p-6 shadow-2xl dark:bg-[#151923]">
        <button
          type="button"
          onClick={onComplete}
          aria-label="Skip onboarding"
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-500">
          <Icon className="h-6 w-6" />
        </div>
        <h3 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
          {current.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {current.body}
        </p>

        <div className="mt-6 flex items-center justify-between">
          <div className="flex gap-1.5">
            {STEPS.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === step ? 'w-6 bg-cyan-500' : 'w-1.5 bg-slate-300 dark:bg-white/20'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onComplete}
              className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={() => (isLast ? onComplete() : setStep((s) => s + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              {isLast ? 'Get Started' : 'Next'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

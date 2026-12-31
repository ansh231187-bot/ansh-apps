import React, {useEffect, useState} from 'react';
import {AnshAppsMark, ObsidianXLogo} from './BrandLogo';

interface SplashScreenProps {
  onComplete: () => void;
}

const SPLASH_DURATION_MS = 950;
const REDUCED_MOTION_DURATION_MS = 450;

export const SplashScreen: React.FC<SplashScreenProps> = ({onComplete}) => {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [phase, setPhase] = useState<'ansh' | 'obsidian'>('obsidian');

  useEffect(() => {
    try {
      if (sessionStorage.getItem('ox_splash_seen') === '1') {
        onComplete();
        return;
      }
      sessionStorage.setItem('ox_splash_seen', '1');
    } catch {
      // ignore storage errors
    }

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);

    const switchTimer = window.setTimeout(
      () => setPhase('obsidian'),
      mq.matches ? 150 : 350,
    );
    const duration = mq.matches ? REDUCED_MOTION_DURATION_MS : SPLASH_DURATION_MS;
    const timer = window.setTimeout(onComplete, duration);
    return () => {
      window.clearTimeout(switchTimer);
      window.clearTimeout(timer);
    };
  }, [onComplete]);

  return (
    <div
      role="dialog"
      aria-label="ANSH APPS OBSIDIAN X launch screen"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col items-center justify-center overflow-hidden bg-[#050609] px-6 text-[#D3D8E1] pt-safe pb-safe"
    >
      {/* Clean obsidian radial depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(255, 23, 79, 0.14) 0%, rgba(21, 25, 35, 0.48) 38%, rgba(5, 6, 9, 1) 76%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-xl flex-col items-center justify-center text-center">
        {phase === 'ansh' ? (
          <div key="phase-ansh" className="flex flex-col items-center gap-3">
            <div className={reducedMotion ? '' : 'nb-animate-brand'}>
              <AnshAppsMark size={64} />
            </div>
            <h1
              className={`font-display text-4xl sm:text-6xl font-bold tracking-[0.22em] text-[#D3D8E1] ${
                reducedMotion ? '' : 'nb-animate-brand'
              }`}
            >
              ANSH APPS
            </h1>
            <p
              className={`mt-1 font-display text-xs sm:text-sm font-semibold tracking-[0.44em] text-[#FF174F] ${
                reducedMotion ? '' : 'nb-animate-presents'
              }`}
            >
              PRESENTS
            </p>
          </div>
        ) : (
          <div key="phase-obsidian" className={reducedMotion ? '' : 'ox-animate-enter'}>
            <ObsidianXLogo
              emblemSize={88}
              showTagline
              showAttribution
            />
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onComplete}
        className="absolute right-[max(1.25rem,env(safe-area-inset-right))] bottom-[max(1.5rem,env(safe-area-inset-bottom))] min-h-[44px] rounded-xl border border-white/15 bg-[#090A0E]/85 px-5 py-2 text-xs font-medium tracking-wide text-[#D3D8E1] backdrop-blur-sm transition-colors hover:border-[#FF174F]/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF174F] whitespace-nowrap shrink-0"
      >
        Skip intro
      </button>
    </div>
  );
};

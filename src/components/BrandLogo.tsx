import React, {useId} from 'react';

export type ObsidianLogoVariant = 'color' | 'monochrome' | 'light' | 'nova';

interface EmblemProps {
  size?: number;
  variant?: ObsidianLogoVariant;
  className?: string;
}

/**
 * Official standalone geometric OBSIDIAN X emblem.
 * Symmetrical faceted metallic silver & gunmetal blades interlocking
 * with precision electric crimson highlights. No decorative clutter.
 */
export const ObsidianXEmblem: React.FC<EmblemProps> = ({
  size = 36,
  variant = 'color',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradHi = `ox-hi-${uid}`;
  const gradLo = `ox-lo-${uid}`;
  const gradCr = `ox-cr-${uid}`;

  if (variant === 'monochrome') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 128 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <polygon points="16,14 42,14 61.5,42 47,62" fill="currentColor" />
        <polygon points="66.5,86 81,66 112,114 86,114" fill="currentColor" />
        <polygon points="86,14 112,14 42,114 16,114" fill="currentColor" />
        <polygon points="64,53 71,64 64,75 57,64" fill="#050609" />
      </svg>
    );
  }

  const isLight = variant === 'light';
  const coreColor = variant === 'nova' ? '#32D9FF' : '#FF174F';
  const cutoutFill = isLight ? '#F4F7FB' : '#050609';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradHi} x1="16" y1="14" x2="112" y2="114" gradientUnits="userSpaceOnUse">
          {isLight ? (
            <>
              <stop offset="0%" stopColor="#2A3244" />
              <stop offset="100%" stopColor="#090A0E" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="48%" stopColor="#D3D8E1" />
              <stop offset="100%" stopColor="#7C8699" />
            </>
          )}
        </linearGradient>
        <linearGradient id={gradLo} x1="20" y1="14" x2="112" y2="114" gradientUnits="userSpaceOnUse">
          {isLight ? (
            <>
              <stop offset="0%" stopColor="#4F5A70" />
              <stop offset="100%" stopColor="#1A202D" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#7C8699" />
              <stop offset="55%" stopColor="#454E61" />
              <stop offset="100%" stopColor="#1F2532" />
            </>
          )}
        </linearGradient>
        <linearGradient id={gradCr} x1="26" y1="114" x2="102" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C60035" />
          <stop offset="50%" stopColor="#FF174F" />
          <stop offset="100%" stopColor="#FF4773" />
        </linearGradient>
      </defs>
      {/* Back top-left wing */}
      <polygon points="16,14 29,14 55,51 47,62" fill={`url(#${gradHi})`} />
      <polygon points="29,14 42,14 61.5,42 55,51" fill={`url(#${gradLo})`} />
      <polygon points="16,14 19.5,14 49,57 47,62" fill={isLight ? '#C60035' : '#FF174F'} />
      {/* Back bottom-right wing */}
      <polygon points="66.5,86 73,77 99,114 86,114" fill={`url(#${gradHi})`} />
      <polygon points="73,77 81,66 112,114 99,114" fill={`url(#${gradLo})`} />
      <polygon points="79,69 81,66 112,114 108.5,114" fill={isLight ? '#C60035' : '#FF174F'} />
      {/* Front interlocking blade */}
      <polygon points="86,14 97,14 27,114 16,114" fill={`url(#${gradHi})`} />
      <polygon points="101,14 112,14 42,114 31,114" fill={`url(#${gradLo})`} />
      <polygon points="96.5,14 101.5,14 31.5,114 26.5,114" fill={`url(#${gradCr})`} />
      {/* Center nexus apex */}
      <polygon points="64,53 71,64 64,75 57,64" fill={cutoutFill} />
      <polygon points="64,57 68.5,64 64,71 59.5,64" fill={coreColor} />
    </svg>
  );
};

interface WordmarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: ObsidianLogoVariant;
  subtitle?: string;
  className?: string;
}

const WORDMARK_SIZES = {
  sm: {icon: 26, text: 'text-sm tracking-[0.14em]', sub: 'text-[9px] tracking-[0.22em]'},
  md: {icon: 34, text: 'text-lg tracking-[0.16em]', sub: 'text-[10px] tracking-[0.26em]'},
  lg: {icon: 44, text: 'text-2xl tracking-[0.18em]', sub: 'text-[11px] tracking-[0.3em]'},
  xl: {icon: 64, text: 'text-4xl sm:text-5xl tracking-[0.18em]', sub: 'text-xs tracking-[0.32em]'},
};

/**
 * Official horizontal OBSIDIAN X wordmark lockup.
 */
export const ObsidianXWordmark: React.FC<WordmarkProps> = ({
  size = 'md',
  variant = 'color',
  subtitle,
  className = '',
}) => {
  const s = WORDMARK_SIZES[size];
  const isLight = variant === 'light';
  const obsidianColor = isLight ? 'text-[#050609]' : 'text-[#D3D8E1]';
  const xColor = variant === 'monochrome' ? 'text-current' : isLight ? 'text-[#C60035]' : 'text-[#FF174F]';

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <ObsidianXEmblem size={s.icon} variant={variant} className="shrink-0" />
      <div className="leading-none">
        <span className={`font-display font-bold whitespace-nowrap ${s.text}`}>
          <span className={obsidianColor}>OBSIDIAN</span>{' '}
          <span className={xColor}>X</span>
        </span>
        {subtitle && (
          <p className={`mt-1 font-semibold uppercase text-[#969EAF] whitespace-nowrap ${s.sub}`}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};

interface StackedLogoProps {
  emblemSize?: number;
  variant?: ObsidianLogoVariant;
  showTagline?: boolean;
  showAttribution?: boolean;
  className?: string;
}

/**
 * Official stacked main / splash OBSIDIAN X lockup.
 */
export const ObsidianXLogo: React.FC<StackedLogoProps> = ({
  emblemSize = 76,
  variant = 'color',
  showTagline = true,
  showAttribution = true,
  className = '',
}) => (
  <div className={`flex flex-col items-center text-center ${className}`}>
    <ObsidianXEmblem size={emblemSize} variant={variant} />
    <h1 className="mt-5 font-display text-4xl sm:text-6xl font-bold tracking-[0.2em] leading-none">
      <span className="bg-gradient-to-b from-white via-[#D3D8E1] to-[#8C95A8] bg-clip-text text-transparent">
        OBSIDIAN
      </span>{' '}
      <span className="text-[#FF174F]">X</span>
    </h1>
    {showTagline && (
      <p className="mt-3.5 text-xs sm:text-sm font-semibold tracking-[0.34em] text-[#969EAF] uppercase">
        BEYOND CONNECTIVITY. BEYOND LIMITS.
      </p>
    )}
    {showAttribution && (
      <div className="mt-5 flex flex-col items-center gap-1.5">
        <span className="text-[11px] font-bold tracking-[0.38em] text-[#D3D8E1] uppercase">
          ANSH APPS
        </span>
        <span className="text-[10px] font-semibold tracking-[0.3em] text-[#FF174F] uppercase">
          POWERED BY NOVA INTELLIGENCE
        </span>
      </div>
    )}
  </div>
);

/**
 * Geometric ANSH APPS brand crest matching OBSIDIAN X visual language.
 */
export const AnshAppsMark: React.FC<{size?: number; className?: string}> = ({
  size = 44,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <polygon
      points="32,6 54,56 44,56 32,26 20,56 10,56"
      fill="#D3D8E1"
    />
    <polygon
      points="32,6 54,56 44,56 32,26"
      fill="#7C8699"
    />
    <polygon points="22,42 42,42 45,48 19,48" fill="#FF174F" />
  </svg>
);

export const BRAND_ASSET_FILES: {name: string; file: string; note: string}[] = [
  {name: 'Main Logo', file: '/brand/obsidian-x-main.svg', note: 'Stacked lockup + tagline'},
  {name: 'Standalone X Emblem', file: '/brand/obsidian-x-emblem.svg', note: 'Symmetrical icon mark'},
  {name: 'Horizontal Wordmark', file: '/brand/obsidian-x-wordmark.svg', note: 'Header / press lockup'},
  {name: 'Android Launcher Icon', file: '/brand/obsidian-x-launcher.svg', note: 'Deep black square icon'},
  {name: 'Splash Screen Logo', file: '/brand/obsidian-x-splash.svg', note: 'Launch attribution lockup'},
  {name: 'Monochrome White', file: '/brand/obsidian-x-monochrome.svg', note: 'Single-color white mark'},
  {name: 'Light Background', file: '/brand/obsidian-x-light.svg', note: 'For daylight surfaces'},
  {name: 'Transparent Lockup', file: '/brand/obsidian-x-transparent.svg', note: 'Alpha overlay SVG'},
  {name: 'Small Favicon', file: '/brand/obsidian-x-favicon.svg', note: '16–32px crisp emblem'},
  {name: 'NOVA Integrated', file: '/brand/obsidian-x-nova.svg', note: 'OBSIDIAN X × NOVA'},
];

// Backwards-compatible aliases
export const ObsidianXLogoMark = ObsidianXEmblem;
export const NetBankLogoMark = ObsidianXEmblem;

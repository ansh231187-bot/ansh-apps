import novaOrbCore from '../assets/images/nova_orb_core_1798437038545.jpg';

export type NovaVisualState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'executing';

interface NovaOrbProps {
  state: NovaVisualState;
  size?: 'sm' | 'md' | 'lg';
  showWaveform?: boolean;
}

const STATE_META: Record<NovaVisualState, {label: string; ring: string; glow: string; barColor: string}> = {
  idle: {
    label: 'Standby',
    ring: 'border-[#FF174F]/45',
    glow: 'shadow-[0_0_32px_rgba(255,48,79,0.28)]',
    barColor: 'bg-[#FF174F]/60',
  },
  listening: {
    label: 'Listening',
    ring: 'border-[#32D9FF]/80',
    glow: 'shadow-[0_0_46px_rgba(54,216,255,0.48)]',
    barColor: 'bg-[#32D9FF]',
  },
  thinking: {
    label: 'Processing',
    ring: 'border-[#A855F7]/80',
    glow: 'shadow-[0_0_44px_rgba(168,85,247,0.45)]',
    barColor: 'bg-[#A855F7]',
  },
  speaking: {
    label: 'Speaking',
    ring: 'border-[#FF174F]/90',
    glow: 'shadow-[0_0_48px_rgba(255,48,79,0.52)]',
    barColor: 'bg-[#FF174F]',
  },
  executing: {
    label: 'Executing',
    ring: 'border-emerald-400/85',
    glow: 'shadow-[0_0_44px_rgba(52,211,153,0.42)]',
    barColor: 'bg-emerald-400',
  },
};

export function NovaOrb({state, size = 'md', showWaveform = false}: NovaOrbProps) {
  const meta = STATE_META[state];
  const dims =
    size === 'sm'
      ? 'h-12 w-12'
      : size === 'lg'
        ? 'h-48 w-48 sm:h-56 sm:w-56'
        : 'h-32 w-32';
  const active = state !== 'idle';

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div className={`relative flex items-center justify-center ${dims}`}>
        {/* Outer rotating holographic ring */}
        <div
          className={`absolute inset-0 rounded-full border-2 border-dashed ${meta.ring} nova-ring-slow`}
        />
        {/* Inner counter-rotating ring */}
        <div
          className={`absolute inset-[10%] rounded-full border ${
            state === 'listening' ? 'border-[#32D9FF]/70' : 'border-[#FF174F]/50'
          } border-t-transparent border-l-transparent nova-ring-rev`}
        />
        {/* Core glowing reactor */}
        <div
          className={`relative h-[68%] w-[68%] overflow-hidden rounded-full border border-white/15 bg-[#050609] ${meta.glow} ${
            active ? 'nova-orb-pulse' : ''
          }`}
        >
          <img
            src={novaOrbCore}
            alt="NOVA Reactor Core"
            className="h-full w-full object-cover opacity-90"
            draggable={false}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                state === 'listening'
                  ? 'radial-gradient(circle, rgba(54,216,255,0.22) 0%, rgba(8,9,13,0.55) 100%)'
                  : state === 'thinking'
                    ? 'radial-gradient(circle, rgba(168,85,247,0.25) 0%, rgba(8,9,13,0.55) 100%)'
                    : 'radial-gradient(circle, rgba(255,48,79,0.18) 0%, rgba(8,9,13,0.48) 100%)',
            }}
          />
        </div>
      </div>

      {showWaveform && (
        <div className="flex h-6 items-end gap-1" aria-hidden="true">
          {[0.35, 0.7, 1, 0.55, 0.85, 0.45, 0.9, 0.6, 0.4].map((delay, i) => (
            <span
              key={i}
              className={`w-1 rounded-full ${meta.barColor} ${active ? 'nova-bar' : 'h-1.5 opacity-45'}`}
              style={
                active
                  ? {
                      animationDelay: `${(i * 95) % 520}ms`,
                      height: `${Math.round(delay * 22)}px`,
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Check,
  Circle,
  Download,
  Headphones,
  Music,
  Play,
  Power,
  Save,
  Send,
  Square,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type {
  BeatLabComposition,
  BeatLabInstrument,
  ConnectedPeerMeta,
  ExpInvitePacket,
  ExpRoomActionPacket,
  ExpRoomSession,
} from '../../types';

interface BeatLabViewProps {
  userId: string;
  myPeerId: string;
  peers: ConnectedPeerMeta[];
  session: ExpRoomSession | null;
  lastAction: ExpRoomActionPacket | null;
  incomingInvite: ExpInvitePacket | null;
  onJoinRoom: (roomCode: string, role?: string, state?: Record<string, unknown>) => boolean;
  onLeaveRoom: (roomCode: string) => void;
  onUpdateRoom: (roomCode: string, params: {state?: Record<string, unknown>; role?: string; targetPeerId?: string}) => void;
  onSendAction: (roomCode: string, actionType: string, payload: Record<string, unknown>) => void;
  onSendInvite: (toPeerId: string, roomCode: string) => void;
  onAcceptInvite: (invite: ExpInvitePacket) => void;
  onDismissInvite: () => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const DRUM_TRACKS = ['kick', 'snare', 'hihat', 'clap', 'perc'] as const;
const DRUM_LABELS: Record<string, string> = {
  kick: 'Kick',
  snare: 'Snare',
  hihat: 'Hi-Hat',
  clap: 'Clap',
  perc: 'Perc',
};

const BASS_NOTES = [
  {midi: 0, label: '-'},
  {midi: 36, label: 'C2'},
  {midi: 39, label: 'D#2'},
  {midi: 41, label: 'F2'},
  {midi: 43, label: 'G2'},
  {midi: 46, label: 'A#2'},
];

const SYNTH_KEYS = [
  {note: 'C4', freq: 261.63},
  {note: 'D4', freq: 293.66},
  {note: 'Eb4', freq: 311.13},
  {note: 'F4', freq: 349.23},
  {note: 'G4', freq: 392.0},
  {note: 'Ab4', freq: 415.3},
  {note: 'Bb4', freq: 466.16},
  {note: 'C5', freq: 523.25},
  {note: 'D5', freq: 587.33},
  {note: 'Eb5', freq: 622.25},
  {note: 'G5', freq: 783.99},
];

const PRESETS: Record<string, {label: string; bpm: number; drumSteps: Record<string, boolean[]>; bassSteps: number[]}> = {
  obsidian_trap: {
    label: 'Obsidian Trap',
    bpm: 132,
    drumSteps: {
      kick:  [true,false,false,false,false,false,true,false,false,false,true,false,false,false,false,false],
      snare: [false,false,false,false,true,false,false,false,false,false,false,false,true,false,false,false],
      hihat: [true,true,true,true,true,false,true,true,true,true,true,true,true,false,true,true],
      clap:  [false,false,false,false,true,false,false,false,false,false,false,false,true,false,false,true],
      perc:  [false,false,true,false,false,false,false,true,false,false,false,true,false,false,true,false],
    },
    bassSteps: [36,0,0,36,0,0,39,0,41,0,0,36,0,43,0,0],
  },
  cyber_electro: {
    label: 'Cyber Electro',
    bpm: 120,
    drumSteps: {
      kick:  [true,false,false,false,true,false,false,false,true,false,false,false,true,false,false,false],
      snare: [false,false,false,false,true,false,false,false,false,false,false,false,true,false,false,false],
      hihat: [false,false,true,false,false,false,true,false,false,false,true,false,false,false,true,false],
      clap:  [false,false,false,false,true,false,false,true,false,false,false,false,true,false,false,false],
      perc:  [false,true,false,false,false,false,true,false,false,true,false,false,false,false,true,false],
    },
    bassSteps: [36,0,43,0,36,0,41,0,39,0,46,0,41,0,39,0],
  },
  minimal_pulse: {
    label: 'Minimal Pulse',
    bpm: 108,
    drumSteps: {
      kick:  [true,false,false,false,true,false,false,false,true,false,false,false,true,false,false,false],
      snare: [false,false,false,false,false,false,false,false,true,false,false,false,false,false,false,false],
      hihat: [true,false,true,false,true,false,true,false,true,false,true,false,true,false,true,false],
      clap:  [false,false,false,false,false,false,false,false,false,false,false,false,true,false,false,false],
      perc:  [false,false,false,true,false,false,false,false,false,false,true,false,false,false,false,true],
    },
    bassSteps: [36,0,0,0,0,0,36,0,41,0,0,0,39,0,0,0],
  },
};

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function getCompKey(userId: string): string {
  return `obsidianx_beatlab_${userId || 'guest'}`;
}

export const BeatLabView: React.FC<BeatLabViewProps> = ({
  userId,
  myPeerId,
  peers,
  session,
  lastAction,
  incomingInvite,
  onJoinRoom,
  onLeaveRoom,
  onUpdateRoom,
  onSendAction,
  onSendInvite,
  onAcceptInvite,
  onDismissInvite,
  onBack,
  onToast,
}) => {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [joinCode, setJoinCode] = useState('BEAT-01');
  const [bpm, setBpm] = useState(132);
  const [swing, setSwing] = useState(10);
  const [volume, setVolume] = useState(75);
  const [synthWave, setSynthWave] = useState<'sawtooth' | 'square' | 'triangle' | 'sine'>('sawtooth');
  const [myRole, setMyRole] = useState<BeatLabInstrument>('all');
  const [drumSteps, setDrumSteps] = useState<Record<string, boolean[]>>(PRESETS.obsidian_trap.drumSteps);
  const [bassSteps, setBassSteps] = useState<number[]>(PRESETS.obsidian_trap.bassSteps);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(0);
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [compName, setCompName] = useState('Obsidian Session 1');
  const [savedComps, setSavedComps] = useState<BeatLabComposition[]>(() => {
    try {
      const raw = localStorage.getItem(getCompKey(userId));
      return raw ? (JSON.parse(raw) as BeatLabComposition[]) : [];
    } catch {
      return [];
    }
  });

  const isJoined = Boolean(session && session.module === 'beat');

  const ensureAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      const AC = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = volume / 100;
      const dest = ctx.createMediaStreamDestination();
      master.connect(ctx.destination);
      master.connect(dest);
      audioCtxRef.current = ctx;
      masterGainRef.current = master;
      destRef.current = dest;
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return {ctx: audioCtxRef.current, master: masterGainRef.current!};
  }, [volume]);

  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(volume / 100, audioCtxRef.current.currentTime, 0.02);
    }
  }, [volume]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  // Original Web Audio drum synthesis (zero copyrighted samples)
  const playDrum = useCallback(
    (track: string) => {
      const {ctx, master} = ensureAudio();
      const t = ctx.currentTime;
      if (track === 'kick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, t);
        osc.frequency.exponentialRampToValueAtTime(38, t + 0.16);
        gain.gain.setValueAtTime(0.95, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t);
        osc.stop(t + 0.3);
      } else if (track === 'snare' || track === 'clap') {
        const bufSize = Math.floor(ctx.sampleRate * (track === 'clap' ? 0.14 : 0.18));
        const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = track === 'clap' ? 'bandpass' : 'highpass';
        filter.frequency.value = track === 'clap' ? 1400 : 900;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(track === 'clap' ? 0.45 : 0.55, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + (track === 'clap' ? 0.14 : 0.18));
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        noise.start(t);
      } else if (track === 'hihat') {
        const bufSize = Math.floor(ctx.sampleRate * 0.05);
        const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        noise.connect(hp);
        hp.connect(gain);
        gain.connect(master);
        noise.start(t);
      } else {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(480, t);
        osc.frequency.exponentialRampToValueAtTime(190, t + 0.09);
        gain.gain.setValueAtTime(0.32, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t);
        osc.stop(t + 0.11);
      }
    },
    [ensureAudio],
  );

  const playBass = useCallback(
    (midi: number) => {
      if (midi <= 0) return;
      const {ctx, master} = ensureAudio();
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, t);
      filter.frequency.exponentialRampToValueAtTime(110, t + 0.24);
      gain.gain.setValueAtTime(0.45, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.28);
    },
    [ensureAudio],
  );

  const playSynth = useCallback(
    (freq: number, wave: OscillatorType = synthWave, duration = 0.35) => {
      const {ctx, master} = ensureAudio();
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    },
    [ensureAudio, synthWave],
  );

  const playFxRiser = useCallback(() => {
    const {ctx, master} = ensureAudio();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(1280, t + 0.55);
    gain.gain.setValueAtTime(0.02, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.68);
  }, [ensureAudio]);

  // Apply remote room state updates
  useEffect(() => {
    if (!isJoined || !session?.state) return;
    if (typeof session.state.bpm === 'number') setBpm(session.state.bpm);
    if (typeof session.state.playing === 'boolean') setPlaying(session.state.playing);
    if (session.state.drumSteps && typeof session.state.drumSteps === 'object') {
      setDrumSteps(session.state.drumSteps as Record<string, boolean[]>);
    }
    if (Array.isArray(session.state.bassSteps)) {
      setBassSteps(session.state.bassSteps as number[]);
    }
  }, [isJoined, session]);

  // Apply remote live note triggers
  useEffect(() => {
    if (!lastAction || lastAction.module !== 'beat') return;
    if (lastAction.actionType === 'beat:synth') {
      playSynth(Number(lastAction.payload.freq) || 440, (lastAction.payload.wave as OscillatorType) || 'sawtooth');
    } else if (lastAction.actionType === 'beat:fx') {
      playFxRiser();
    }
  }, [lastAction, playFxRiser, playSynth]);

  // Step sequencer loop
  useEffect(() => {
    if (!playing) return;
    const stepMs = (60 / bpm / 4) * 1000;
    const id = window.setInterval(() => {
      setStep((prev) => {
        const cur = prev;
        for (const t of DRUM_TRACKS) {
          if (drumSteps[t]?.[cur]) playDrum(t);
        }
        if (bassSteps[cur] > 0) playBass(bassSteps[cur]);
        return (cur + 1) % 16;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [playing, bpm, drumSteps, bassSteps, playDrum, playBass]);

  const canEdit = (role: BeatLabInstrument) => myRole === 'all' || myRole === role;

  const toggleDrumStep = (track: string, idx: number) => {
    if (!canEdit('drums')) {
      onToast('Switch role to Drums or All to edit drum steps.');
      return;
    }
    const next = {
      ...drumSteps,
      [track]: drumSteps[track].map((v, i) => (i === idx ? !v : v)),
    };
    setDrumSteps(next);
    if (isJoined && session) {
      onUpdateRoom(session.roomCode, {state: {drumSteps: next}});
    }
  };

  const cycleBassStep = (idx: number) => {
    if (!canEdit('bass')) {
      onToast('Switch role to Bass or All to edit bass notes.');
      return;
    }
    const curMidi = bassSteps[idx] || 0;
    const pos = BASS_NOTES.findIndex((n) => n.midi === curMidi);
    const nextMidi = BASS_NOTES[(pos + 1) % BASS_NOTES.length].midi;
    const next = bassSteps.map((v, i) => (i === idx ? nextMidi : v));
    setBassSteps(next);
    if (nextMidi > 0) playBass(nextMidi);
    if (isJoined && session) {
      onUpdateRoom(session.roomCode, {state: {bassSteps: next}});
    }
  };

  const toggleRecording = () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    ensureAudio();
    if (!destRef.current || typeof MediaRecorder === 'undefined') {
      onToast('Audio recording is not supported on this browser.');
      return;
    }
    chunksRef.current = [];
    const rec = new MediaRecorder(destRef.current.stream);
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
      setRecordedUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      onToast('Recording ready — tap Download Audio to save.');
    };
    recorderRef.current = rec;
    rec.start();
    setRecording(true);
    if (!playing) {
      setPlaying(true);
      if (isJoined && session) onUpdateRoom(session.roomCode, {state: {playing: true}});
    }
  };

  const saveComposition = () => {
    const item: BeatLabComposition = {
      id: `comp-${Date.now()}`,
      name: compName.trim() || `Session ${savedComps.length + 1}`,
      bpm,
      swing,
      drumSteps,
      bassSteps,
      synthPreset: synthWave,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = [item, ...savedComps].slice(0, 15);
    setSavedComps(next);
    try {
      localStorage.setItem(getCompKey(userId), JSON.stringify(next));
    } catch {
      // ignore
    }
    onToast(`Saved "${item.name}".`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onBack();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1D2330] bg-[#0B0E15] text-[#D3D8E1] hover:border-[#FF174F]/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-['Outfit'] text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <Music className="h-5 w-5 text-[#32D9FF]" />
              NOVA BEAT LAB
            </h1>
            <p className="text-xs text-[#969EAF]">
              Original collaborative Web Audio drum machine, bass & synth studio.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#1D2330] bg-[#0E121B] px-3 py-1.5 text-[11px] text-[#969EAF]">
          <Headphones className="h-3.5 w-3.5 text-[#32D9FF]" />
          Headphones recommended for multi-device jam sessions
        </div>
      </div>

      {incomingInvite && incomingInvite.module === 'beat' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 p-3.5">
          <p className="text-xs text-white">
            <strong>{incomingInvite.fromPeerName}</strong> invited you to jam in Beat Lab{' '}
            <span className="font-['JetBrains_Mono'] text-[#7CE6FF]">{incomingInvite.roomCode}</span>.
          </p>
          <div className="flex gap-2">
            <button onClick={() => onAcceptInvite(incomingInvite)} className="inline-flex items-center gap-1 rounded-xl bg-[#32D9FF] px-3 py-1.5 text-xs font-bold text-[#050609]">
              <Check className="h-3.5 w-3.5" /> Join Jam
            </button>
            <button onClick={onDismissInvite} className="inline-flex items-center gap-1 rounded-xl border border-[#1D2330] bg-[#0B0E15] px-3 py-1.5 text-xs text-[#969EAF]">
              <X className="h-3.5 w-3.5" /> Decline
            </button>
          </div>
        </div>
      )}

      {/* Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              ensureAudio();
              const next = !playing;
              setPlaying(next);
              if (!next) setStep(0);
              if (isJoined && session) onUpdateRoom(session.roomCode, {state: {playing: next}});
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition ${
              playing ? 'bg-[#FF174F]' : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {playing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? 'Stop' : 'Play Loop'}
          </button>

          <button
            type="button"
            onClick={toggleRecording}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              recording
                ? 'border-[#FF174F] bg-[#FF174F]/20 text-[#FF6B8E] animate-pulse'
                : 'border-[#1D2330] bg-[#151923] text-[#D3D8E1]'
            }`}
          >
            <Circle className={`h-3 w-3 ${recording ? 'fill-[#FF174F] text-[#FF174F]' : ''}`} />
            {recording ? 'Stop Rec' : 'Record'}
          </button>

          {recordedUrl && (
            <a
              href={recordedUrl}
              download={`obsidian-beat-${bpm}bpm.webm`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#32D9FF]/40 bg-[#32D9FF]/15 px-3 py-2.5 text-xs font-semibold text-[#7CE6FF]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Audio
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#969EAF]">
          <label className="flex items-center gap-2">
            <span>BPM</span>
            <input
              type="range"
              min={60}
              max={180}
              value={bpm}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBpm(v);
                if (isJoined && session) onUpdateRoom(session.roomCode, {state: {bpm: v}});
              }}
              className="w-24 accent-[#FF174F]"
            />
            <strong className="w-8 font-['JetBrains_Mono'] text-white">{bpm}</strong>
          </label>
          <label className="flex items-center gap-2">
            <Volume2 className="h-3.5 w-3.5" />
            <input type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-20 accent-[#32D9FF]" />
          </label>
        </div>
      </div>

      {/* Role & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-bold uppercase text-[#7D879A]">Your Role:</span>
          {(['all', 'drums', 'synth', 'bass', 'fx'] as BeatLabInstrument[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setMyRole(r);
                if (isJoined && session) onUpdateRoom(session.roomCode, {role: r});
              }}
              className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold uppercase ${
                myRole === r
                  ? 'border-[#FF174F] bg-[#FF174F]/20 text-white'
                  : 'border-[#1D2330] bg-[#0B0E15] text-[#969EAF]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(PRESETS).map(([k, p]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setBpm(p.bpm);
                setDrumSteps(p.drumSteps);
                setBassSteps(p.bassSteps);
                if (isJoined && session) {
                  onUpdateRoom(session.roomCode, {state: {bpm: p.bpm, drumSteps: p.drumSteps, bassSteps: p.bassSteps}});
                }
              }}
              className="rounded-xl border border-[#1D2330] bg-[#0E121B] px-2.5 py-1 text-[11px] font-medium text-[#C5CCD9] hover:border-[#32D9FF]/50"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          {/* 16-Step Drum & Bass Sequencer */}
          <div className="overflow-x-auto rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-2.5">
            <div className="min-w-[540px] space-y-2">
              {DRUM_TRACKS.map((track) => (
                <div key={track} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => playDrum(track)}
                    className="w-16 shrink-0 text-left text-[11px] font-semibold text-[#D3D8E1] hover:text-[#FF174F]"
                  >
                    {DRUM_LABELS[track]}
                  </button>
                  <div className="grid flex-1 grid-cols-16 gap-1">
                    {drumSteps[track].map((on, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => toggleDrumStep(track, i)}
                        className={`h-7 rounded-md border transition ${
                          on
                            ? step === i && playing
                              ? 'border-white bg-[#FF4D77] shadow shadow-[#FF174F]/60'
                              : 'border-[#FF174F]/60 bg-[#FF174F]/80'
                            : step === i && playing
                              ? 'border-[#32D9FF]/60 bg-[#32D9FF]/20'
                              : i % 4 === 0
                                ? 'border-[#252D3F] bg-[#141926]'
                                : 'border-[#1D2330] bg-[#090B11]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              ))}

              {/* Bass Line Row */}
              <div className="flex items-center gap-1.5 border-t border-[#1D2330] pt-2">
                <span className="w-16 shrink-0 text-[11px] font-semibold text-[#32D9FF]">Bass</span>
                <div className="grid flex-1 grid-cols-16 gap-1">
                  {bassSteps.map((midi, i) => {
                    const lbl = BASS_NOTES.find((n) => n.midi === midi)?.label || '-';
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => cycleBassStep(i)}
                        className={`h-8 rounded-md border text-[9px] font-['JetBrains_Mono'] font-bold transition ${
                          midi > 0
                            ? step === i && playing
                              ? 'border-white bg-[#32D9FF] text-[#050609]'
                              : 'border-[#32D9FF]/60 bg-[#32D9FF]/30 text-[#8CEBFF]'
                            : 'border-[#1D2330] bg-[#090B11] text-[#475569]'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Synth Keyboard & FX */}
          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-white">Electronic Piano & Synth</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['sawtooth', 'square', 'triangle', 'sine'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setSynthWave(w)}
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                      synthWave === w ? 'border-[#32D9FF] bg-[#32D9FF]/20 text-white' : 'border-[#1D2330] text-[#7D879A]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    playFxRiser();
                    if (isJoined && session) onSendAction(session.roomCode, 'beat:fx', {});
                  }}
                  className="ml-2 rounded-lg bg-[#FF174F]/20 border border-[#FF174F]/40 px-2.5 py-0.5 text-[10px] font-bold text-[#FF6B8E]"
                >
                  FX Riser
                </button>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
              {SYNTH_KEYS.map((k) => (
                <button
                  key={k.note}
                  type="button"
                  onPointerDown={() => {
                    playSynth(k.freq, synthWave);
                    if (isJoined && session) {
                      onSendAction(session.roomCode, 'beat:synth', {freq: k.freq, wave: synthWave});
                    }
                  }}
                  className="flex h-16 flex-col items-center justify-end rounded-xl border border-[#1D2330] bg-gradient-to-b from-[#171C28] to-[#0A0D14] pb-2 text-[10px] font-['JetBrains_Mono'] font-semibold text-[#D3D8E1] active:border-[#FF174F] active:from-[#FF174F]/40"
                >
                  {k.note}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Studio Room & Saved Compositions */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-3">
            <h2 className="font-['Outfit'] text-sm font-bold text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-[#32D9FF]" />
              Multiplayer Music Room
            </h2>
            {!isJoined ? (
              <div className="flex gap-2">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 font-['JetBrains_Mono'] text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const ok = onJoinRoom(joinCode.trim().toUpperCase(), myRole, {bpm, playing, drumSteps, bassSteps});
                    onToast(ok ? `Joined Beat Lab ${joinCode}.` : 'Signaling offline — jamming locally.');
                  }}
                  className="rounded-xl bg-[#32D9FF] px-3.5 py-2 text-xs font-bold text-[#050609]"
                >
                  Join
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl border border-[#32D9FF]/30 bg-[#32D9FF]/10 px-3 py-2">
                <span className="font-['JetBrains_Mono'] text-sm font-bold text-white">{session?.roomCode}</span>
                <button
                  onClick={() => session && onLeaveRoom(session.roomCode)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2 py-1 text-[10px] font-semibold text-red-200"
                >
                  <Power className="h-3 w-3" /> Leave
                </button>
              </div>
            )}

            {isJoined && session && (
              <div className="space-y-1.5">
                {session.participants.filter((p) => p.connected).map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-1.5 text-xs">
                    <span className="text-white">{p.name}{p.id === myPeerId ? ' (You)' : ''}</span>
                    <span className="text-[10px] font-bold uppercase text-[#FF6B8E]">{p.role}</span>
                  </div>
                ))}
              </div>
            )}

            {peers.length > 0 && (
              <div className="space-y-1.5 border-t border-[#1D2330] pt-2.5">
                <p className="text-[10px] font-bold uppercase text-[#7D879A]">Invite Nearby</p>
                {peers.map((p) => (
                  <div key={p.peer.id} className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-1.5 text-xs">
                    <span className="truncate text-[#D3D8E1]">{p.peer.name}</span>
                    <button
                      onClick={() => {
                        const code = session?.roomCode || joinCode.trim().toUpperCase();
                        if (!isJoined) onJoinRoom(code, myRole, {bpm, playing, drumSteps, bassSteps});
                        onSendInvite(p.peer.id, code);
                        onToast(`Invited ${p.peer.name} to Beat Lab.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FF174F]/20 px-2 py-1 text-[10px] font-semibold text-[#FF6B8E]"
                    >
                      <Send className="h-3 w-3" /> Invite
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-4 space-y-3">
            <h2 className="font-['Outfit'] text-sm font-bold text-white">Saved Compositions</h2>
            <div className="flex gap-2">
              <input
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder="Track name"
                className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={saveComposition}
                className="inline-flex items-center gap-1 rounded-xl bg-[#FF174F] px-3 py-2 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {savedComps.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">No saved tracks yet.</p>
              ) : (
                savedComps.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setBpm(c.bpm);
                        setSwing(c.swing);
                        setDrumSteps(c.drumSteps);
                        setBassSteps(c.bassSteps);
                        setSynthWave(c.synthPreset);
                        onToast(`Loaded "${c.name}".`);
                      }}
                      className="text-left text-white hover:text-[#32D9FF]"
                    >
                      <p className="font-semibold">{c.name}</p>
                      <p className="text-[10px] text-[#7D879A]">{c.bpm} BPM</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = savedComps.filter((x) => x.id !== c.id);
                        setSavedComps(next);
                        localStorage.setItem(getCompKey(userId), JSON.stringify(next));
                      }}
                      className="text-[#64748B] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

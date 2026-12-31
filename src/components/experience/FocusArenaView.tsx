import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  Power,
  RotateCcw,
  Send,
  Timer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ConnectedPeerMeta,
  ExpInvitePacket,
  ExpRoomSession,
  FocusArenaHistoryEntry,
  FocusArenaMode,
  FocusArenaTask,
} from '../../types';

interface FocusArenaViewProps {
  userId: string;
  myPeerId: string;
  myName: string;
  peers: ConnectedPeerMeta[];
  session: ExpRoomSession | null;
  incomingInvite: ExpInvitePacket | null;
  presetMinutes?: number;
  presetMode?: FocusArenaMode;
  onJoinRoom: (roomCode: string, state?: Record<string, unknown>) => boolean;
  onLeaveRoom: (roomCode: string) => void;
  onUpdateState: (roomCode: string, state: Record<string, unknown>) => void;
  onSendInvite: (toPeerId: string, roomCode: string) => void;
  onAcceptInvite: (invite: ExpInvitePacket) => void;
  onDismissInvite: () => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const DURATIONS = [15, 25, 45, 60];
const MODES: {id: FocusArenaMode; label: string; desc: string}[] = [
  {id: 'study', label: 'Study Together', desc: 'Group study + shared checklist'},
  {id: 'work', label: 'Work Together', desc: 'Sprint goals & deep work'},
  {id: 'silent', label: 'Silent Focus', desc: 'Quiet zero-distraction room'},
  {id: 'challenge', label: 'Team Challenge', desc: 'Finish tasks before time runs out'},
];

function histKey(userId: string): string {
  return `obsidianx_focus_history_${userId || 'guest'}`;
}

function taskKey(userId: string): string {
  return `obsidianx_focus_tasks_${userId || 'guest'}`;
}

export const FocusArenaView: React.FC<FocusArenaViewProps> = ({
  userId,
  myPeerId,
  myName,
  peers,
  session,
  incomingInvite,
  presetMinutes,
  presetMode,
  onJoinRoom,
  onLeaveRoom,
  onUpdateState,
  onSendInvite,
  onAcceptInvite,
  onDismissInvite,
  onBack,
  onToast,
}) => {
  const [joinCode, setJoinCode] = useState('FOCUS-01');
  const [durationMin, setDurationMin] = useState(presetMinutes || 25);
  const [customMin, setCustomMin] = useState('30');
  const [breakMin, setBreakMin] = useState(5);
  const [mode, setMode] = useState<FocusArenaMode>(presetMode || 'study');
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [personalGoal, setPersonalGoal] = useState('');
  const [groupGoal, setGroupGoal] = useState('');
  const [newTask, setNewTask] = useState('');
  const [tasks, setTasks] = useState<FocusArenaTask[]>(() => {
    try {
      const raw = localStorage.getItem(taskKey(userId));
      return raw ? (JSON.parse(raw) as FocusArenaTask[]) : [];
    } catch {
      return [];
    }
  });
  const [history, setHistory] = useState<FocusArenaHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(histKey(userId));
      return raw ? (JSON.parse(raw) as FocusArenaHistoryEntry[]) : [];
    } catch {
      return [];
    }
  });

  const [running, setRunning] = useState(false);
  const [endsAt, setEndsAt] = useState<number>(0);
  const [pausedRemainingSec, setPausedRemainingSec] = useState<number>((presetMinutes || 25) * 60);
  const [nowTick, setNowTick] = useState(Date.now());

  const isJoined = Boolean(session && session.module === 'focus');

  useEffect(() => {
    if (presetMinutes) {
      setDurationMin(presetMinutes);
      if (!running) setPausedRemainingSec(presetMinutes * 60);
    }
    if (presetMode) setMode(presetMode);
  }, [presetMinutes, presetMode, running]);

  // Sync shared state from room
  useEffect(() => {
    if (!isJoined || !session?.state) return;
    if (typeof session.state.running === 'boolean') setRunning(session.state.running);
    if (typeof session.state.endsAt === 'number') setEndsAt(session.state.endsAt);
    if (typeof session.state.pausedRemainingSec === 'number') setPausedRemainingSec(session.state.pausedRemainingSec);
    if (typeof session.state.durationMin === 'number') setDurationMin(session.state.durationMin);
    if (session.state.mode) setMode(session.state.mode as FocusArenaMode);
    if (session.state.phase === 'focus' || session.state.phase === 'break') setPhase(session.state.phase);
    if (typeof session.state.groupGoal === 'string') setGroupGoal(session.state.groupGoal);
  }, [isJoined, session]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const remainingSec = running && endsAt > 0
    ? Math.max(0, Math.round((endsAt - nowTick) / 1000))
    : pausedRemainingSec;

  // Handle session completion
  useEffect(() => {
    if (running && endsAt > 0 && remainingSec === 0) {
      setRunning(false);
      if (phase === 'focus') {
        const entry: FocusArenaHistoryEntry = {
          id: `fa-${Date.now()}`,
          roomCode: session?.roomCode,
          mode,
          durationMinutes: durationMin,
          completed: true,
          participantsCount: isJoined && session ? session.participants.filter((p) => p.connected).length : 1,
          tasksCompleted: tasks.filter((t) => t.done).length,
          goal: personalGoal || groupGoal || undefined,
          finishedAt: Date.now(),
        };
        const next = [entry, ...history].slice(0, 60);
        setHistory(next);
        try {
          localStorage.setItem(histKey(userId), JSON.stringify(next));
        } catch {
          // ignore
        }
        onToast(`Focus session complete! Take a healthy ${breakMin}-minute break.`);
        setPhase('break');
        setPausedRemainingSec(breakMin * 60);
      } else {
        onToast('Break finished! Ready for your next focus session?');
        setPhase('focus');
        setPausedRemainingSec(durationMin * 60);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSec, running, endsAt]);

  const pushState = (patch: Record<string, unknown>) => {
    if (isJoined && session) onUpdateState(session.roomCode, patch);
  };

  const handleToggleStart = () => {
    if (running) {
      setRunning(false);
      setPausedRemainingSec(remainingSec);
      pushState({running: false, pausedRemainingSec: remainingSec, endsAt: 0});
    } else {
      const baseSec = remainingSec > 0 ? remainingSec : durationMin * 60;
      const target = Date.now() + baseSec * 1000;
      setEndsAt(target);
      setRunning(true);
      pushState({
        running: true,
        endsAt: target,
        durationMin,
        mode,
        phase,
        groupGoal,
      });
    }
  };

  const handleReset = () => {
    const sec = (phase === 'focus' ? durationMin : breakMin) * 60;
    setRunning(false);
    setEndsAt(0);
    setPausedRemainingSec(sec);
    pushState({running: false, endsAt: 0, pausedRemainingSec: sec});
  };

  const selectDuration = (mins: number) => {
    setDurationMin(mins);
    setPhase('focus');
    setRunning(false);
    setEndsAt(0);
    setPausedRemainingSec(mins * 60);
    pushState({durationMin: mins, phase: 'focus', running: false, pausedRemainingSec: mins * 60});
  };

  const saveTasks = (next: FocusArenaTask[]) => {
    setTasks(next);
    try {
      localStorage.setItem(taskKey(userId), JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const stats = useMemo(() => {
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const todayMin = history.filter((h) => h.completed && h.finishedAt >= dayAgo).reduce((s, h) => s + h.durationMinutes, 0);
    const weekMin = history.filter((h) => h.completed && h.finishedAt >= weekAgo).reduce((s, h) => s + h.durationMinutes, 0);
    const completedCount = history.filter((h) => h.completed).length;
    return {todayMin, weekMin, completedCount};
  }, [history]);

  const badges = [
    {label: 'First Focus', earned: stats.completedCount >= 1},
    {label: 'Deep Hour (60m+)', earned: stats.weekMin >= 60},
    {label: '5 Sessions Club', earned: stats.completedCount >= 5},
    {label: 'Team Worker', earned: history.some((h) => h.participantsCount >= 2)},
  ];

  const totalSec = Math.max(1, (phase === 'focus' ? durationMin : breakMin) * 60);
  const progressPct = Math.max(0, Math.min(100, ((totalSec - remainingSec) / totalSec) * 100));
  const fmt = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1D2330] bg-[#0B0E15] text-[#D3D8E1] hover:border-[#FF174F]/50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="font-['Outfit'] text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <Timer className="h-5 w-5 text-[#FF174F]" />
              FOCUS ARENA
            </h1>
            <p className="text-xs text-[#969EAF]">
              Synchronized study & work sessions with healthy breaks and real progress tracking.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full border border-[#1D2330] bg-[#0E121B] px-3 py-1.5 text-[#D3D8E1]">
            Today: <strong className="text-[#32D9FF]">{stats.todayMin}m</strong>
          </span>
          <span className="rounded-full border border-[#1D2330] bg-[#0E121B] px-3 py-1.5 text-[#D3D8E1]">
            Week: <strong className="text-[#FF6B8E]">{stats.weekMin}m</strong>
          </span>
        </div>
      </div>

      {incomingInvite && incomingInvite.module === 'focus' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#32D9FF]/40 bg-[#32D9FF]/10 p-3.5">
          <p className="text-xs text-white">
            <strong>{incomingInvite.fromPeerName}</strong> invited you to Focus Room{' '}
            <span className="font-['JetBrains_Mono'] text-[#7CE6FF]">{incomingInvite.roomCode}</span>.
          </p>
          <div className="flex gap-2">
            <button onClick={() => onAcceptInvite(incomingInvite)} className="inline-flex items-center gap-1 rounded-xl bg-[#32D9FF] px-3 py-1.5 text-xs font-bold text-[#050609]">
              <Check className="h-3.5 w-3.5" /> Join Room
            </button>
            <button onClick={onDismissInvite} className="inline-flex items-center gap-1 rounded-xl border border-[#1D2330] bg-[#0B0E15] px-3 py-1.5 text-xs text-[#969EAF]">
              <X className="h-3.5 w-3.5" /> Decline
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Timer Card */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-col items-center rounded-3xl border border-[#1D2330] bg-gradient-to-br from-[#0B0E15] via-[#090A0E] to-[#190810] p-6 sm:p-8 text-center space-y-5">
            <div className="flex flex-wrap justify-center gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    pushState({mode: m.id});
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
                    mode === m.id
                      ? 'border-[#FF174F] bg-[#FF174F]/20 text-white'
                      : 'border-[#1D2330] bg-[#0E121B] text-[#969EAF]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="relative flex h-48 w-48 items-center justify-center rounded-full border-4 border-[#1D2330] bg-[#06080D]">
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="46"
                  fill="none"
                  stroke={phase === 'focus' ? '#FF174F' : '#32D9FF'}
                  strokeWidth="4"
                  strokeDasharray={`${2 * Math.PI * 46}`}
                  strokeDashoffset={`${2 * Math.PI * 46 * (1 - progressPct / 100)}`}
                  strokeLinecap="round"
                />
              </svg>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D879A]">
                  {phase === 'focus' ? mode : 'healthy break'}
                </p>
                <p className="font-['JetBrains_Mono'] text-4xl font-bold text-white mt-1">
                  {fmt(remainingSec)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {DURATIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => selectDuration(m)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    durationMin === m && phase === 'focus'
                      ? 'border-[#32D9FF] bg-[#32D9FF]/15 text-white'
                      : 'border-[#1D2330] bg-[#0E121B] text-[#969EAF]'
                  }`}
                >
                  {m}m
                </button>
              ))}
              <div className="flex items-center gap-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-2 py-1">
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={customMin}
                  onChange={(e) => setCustomMin(e.target.value)}
                  className="w-12 bg-transparent text-center text-xs text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const n = Math.max(5, Math.min(120, Number(customMin) || 25));
                    selectDuration(n);
                  }}
                  className="rounded-lg bg-[#151923] px-2 py-0.5 text-[10px] font-semibold text-[#D3D8E1]"
                >
                  Set
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleStart}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF174F] px-6 py-3 text-xs font-bold text-white shadow-lg shadow-[#FF174F]/25 hover:bg-[#E01045]"
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {running ? 'Pause Session' : `Start ${phase === 'focus' ? 'Focus' : 'Break'}`}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1D2330] bg-[#0E121B] px-4 py-3 text-xs font-semibold text-[#D3D8E1]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextPhase = phase === 'focus' ? 'break' : 'focus';
                  const sec = (nextPhase === 'focus' ? durationMin : breakMin) * 60;
                  setPhase(nextPhase);
                  setRunning(false);
                  setPausedRemainingSec(sec);
                  pushState({phase: nextPhase, running: false, pausedRemainingSec: sec});
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#32D9FF]/30 bg-[#32D9FF]/10 px-4 py-3 text-xs font-semibold text-[#7CE6FF]"
              >
                <Clock className="h-3.5 w-3.5" /> Switch to {phase === 'focus' ? `Break (${breakMin}m)` : 'Focus'}
              </button>
            </div>
            <p className="text-[11px] text-[#7D879A]">
              Healthy pacing reminder: take a {breakMin}-minute break after each focus block.
              <button
                type="button"
                onClick={() => setBreakMin((b) => (b === 5 ? 10 : b === 10 ? 15 : 5))}
                className="ml-2 text-[#32D9FF] underline"
              >
                Adjust break
              </button>
            </p>
          </div>

          {/* Goals & Task Checklist */}
          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                value={personalGoal}
                onChange={(e) => setPersonalGoal(e.target.value)}
                placeholder="Personal goal (e.g. Finish Ch. 4)"
                className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white"
              />
              <input
                value={groupGoal}
                onChange={(e) => {
                  setGroupGoal(e.target.value);
                  pushState({groupGoal: e.target.value});
                }}
                placeholder="Shared team goal"
                className="rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white"
              />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTask.trim()) return;
                saveTasks([
                  {id: `t-${Date.now()}`, title: newTask.trim(), done: false, assigneeName: myName, createdAt: Date.now()},
                  ...tasks,
                ]);
                setNewTask('');
              }}
              className="flex gap-2"
            >
              <input
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add a focus task to your checklist..."
                className="flex-1 rounded-xl border border-[#1D2330] bg-[#06080D] px-3 py-2 text-xs text-white"
              />
              <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-[#32D9FF] px-3.5 py-2 text-xs font-bold text-[#050609]">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {tasks.length === 0 ? (
                <p className="text-xs text-[#64748B]">No tasks yet — add one to track your session.</p>
              ) : (
                tasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs">
                    <button
                      type="button"
                      onClick={() => saveTasks(tasks.map((x) => (x.id === t.id ? {...x, done: !x.done} : x)))}
                      className="flex items-center gap-2 text-left flex-1"
                    >
                      <CheckCircle2 className={`h-4 w-4 shrink-0 ${t.done ? 'text-emerald-400' : 'text-[#475569]'}`} />
                      <span className={t.done ? 'line-through text-[#64748B]' : 'text-white'}>{t.title}</span>
                    </button>
                    <button type="button" onClick={() => saveTasks(tasks.filter((x) => x.id !== t.id))} className="text-[#64748B] hover:text-red-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Multiplayer Room, Badges & History */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-3">
            <h2 className="font-['Outfit'] text-sm font-bold text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-[#32D9FF]" />
              Study / Work Room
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
                    const ok = onJoinRoom(joinCode.trim().toUpperCase(), {
                      running,
                      endsAt,
                      pausedRemainingSec,
                      durationMin,
                      mode,
                      phase,
                      groupGoal,
                    });
                    onToast(ok ? `Joined Focus Room ${joinCode}.` : 'Room server offline — focusing locally.');
                  }}
                  className="rounded-xl bg-[#32D9FF] px-3.5 py-2 text-xs font-bold text-[#050609]"
                >
                  Join
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl border border-[#32D9FF]/30 bg-[#32D9FF]/10 px-3 py-2">
                <span className="font-['JetBrains_Mono'] text-sm font-bold text-white">{session?.roomCode}</span>
                <button onClick={() => session && onLeaveRoom(session.roomCode)} className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2 py-1 text-[10px] font-semibold text-red-200">
                  <Power className="h-3 w-3" /> Leave
                </button>
              </div>
            )}

            {isJoined && session && (
              <div className="space-y-1.5">
                {session.participants.filter((p) => p.connected).map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-1.5 text-xs">
                    <span className="text-white">{p.name}{p.id === myPeerId ? ' (You)' : ''}</span>
                    <span className="text-[10px] text-emerald-400">Focusing</span>
                  </div>
                ))}
              </div>
            )}

            {peers.length > 0 && (
              <div className="space-y-1.5 border-t border-[#1D2330] pt-2.5">
                <p className="text-[10px] font-bold uppercase text-[#7D879A]">Invite Friends</p>
                {peers.map((p) => (
                  <div key={p.peer.id} className="flex items-center justify-between rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-1.5 text-xs">
                    <span className="truncate text-[#D3D8E1]">{p.peer.name}</span>
                    <button
                      onClick={() => {
                        const code = session?.roomCode || joinCode.trim().toUpperCase();
                        if (!isJoined) onJoinRoom(code, {durationMin, mode, phase, running, endsAt, pausedRemainingSec});
                        onSendInvite(p.peer.id, code);
                        onToast(`Invited ${p.peer.name} to Focus Arena.`);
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

          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-3">
            <h2 className="font-['Outfit'] text-sm font-bold text-white flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-400" />
              Completion Badges
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {badges.map((b) => (
                <div
                  key={b.label}
                  className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                    b.earned
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : 'border-[#1D2330] bg-[#0E121B] text-[#5E6779]'
                  }`}
                >
                  {b.earned ? '★ ' : '○ '}{b.label}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-[#1D2330] bg-[#0B0E15] p-5 space-y-2.5">
            <h2 className="font-['Outfit'] text-sm font-bold text-white">Session History ({stats.completedCount})</h2>
            {history.length === 0 ? (
              <p className="text-xs text-[#64748B]">Complete a focus block to see your daily & weekly summary.</p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {history.slice(0, 8).map((h) => (
                  <div key={h.id} className="rounded-xl border border-[#1D2330] bg-[#0E121B] px-3 py-2 text-xs">
                    <div className="flex justify-between font-semibold text-white">
                      <span className="capitalize">{h.mode} • {h.durationMinutes}m</span>
                      <span className="text-[10px] text-[#7CE6FF]">
                        {new Date(h.finishedAt).toLocaleDateString()}
                      </span>
                    </div>
                    {h.goal && <p className="text-[10px] text-[#969EAF] truncate">{h.goal}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

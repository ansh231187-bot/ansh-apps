import React, {useMemo, useState} from 'react';
import {
  Gamepad2,
  Hash,
  HelpCircle,
  RefreshCw,
  Shuffle,
  Trophy,
} from 'lucide-react';
import type {PartyScoreEntry} from '../types';

interface PartyViewProps {
  selfPeerId: string;
  scores: PartyScoreEntry[];
  onSubmitScore: (game: 'quiz' | 'word' | 'number', score: number) => void;
  onNotify: (msg: string) => void;
}

const QUIZ_BANK = [
  {q: 'What does "P2P" stand for in local sharing?', options: ['Peer-to-Peer', 'Power-to-Port', 'Packet-to-Path', 'Ping-to-Ping'], ans: 0},
  {q: 'Which encryption algorithm protects OBSIDIAN X DataBank files?', options: ['ROT13', 'AES-256-GCM', 'Base64', 'MD5'], ans: 1},
  {q: 'Which hash verifies that a received file was not corrupted?', options: ['CRC8', 'SHA-256', 'JPEG', 'UTF-8'], ans: 1},
  {q: 'What is the SI prefix for 1 billion bytes?', options: ['Kilobyte', 'Megabyte', 'Gigabyte', 'Terabyte'], ans: 2},
  {q: 'Which web API establishes direct browser-to-browser data channels?', options: ['WebRTC', 'Geolocation', 'Battery API', 'Clipboard API'], ans: 0},
  {q: 'Which protocol lets devices find a room over encrypted WebSockets?', options: ['FTP', 'WSS', 'SMTP', 'Telnet'], ans: 1},
  {q: 'What browser database stores encrypted DataBank files offline?', options: ['Cookies', 'IndexedDB', 'URL Hash', 'History API'], ans: 1},
  {q: 'Who developed OBSIDIAN X?', options: ['NetCorp', 'ANSH APPS', 'OpenMesh', 'CloudLab'], ans: 1},
];

const WORD_BANK = [
  'OBSIDIAN',
  'OFFLINE',
  'RADAR',
  'SIGNAL',
  'ENCRYPT',
  'STORAGE',
  'CHANNEL',
  'SHARING',
  'UNIVERSE',
  'RELAY',
];

function scrambleWord(word: string): string {
  const arr = word.split('');
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const result = arr.join('');
  return result === word ? `${word.slice(1)}${word[0]}` : result;
}

export const PartyView: React.FC<PartyViewProps> = ({
  selfPeerId,
  scores,
  onSubmitScore,
  onNotify,
}) => {
  const [game, setGame] = useState<'quiz' | 'word' | 'number'>('quiz');

  // Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<string>('');

  // Word scramble state
  const [wordIndex, setWordIndex] = useState(0);
  const [scrambled, setScrambled] = useState(() => scrambleWord(WORD_BANK[0]));
  const [wordGuess, setWordGuess] = useState('');
  const [wordScore, setWordScore] = useState(0);
  const [wordFeedback, setWordFeedback] = useState('');

  // Number guess state
  const [targetNum, setTargetNum] = useState(() => Math.floor(Math.random() * 50) + 1);
  const [numGuess, setNumGuess] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [numFeedback, setNumFeedback] = useState('Guess a number between 1 and 50.');

  const currentQuiz = QUIZ_BANK[quizIndex % QUIZ_BANK.length];
  const currentWord = WORD_BANK[wordIndex % WORD_BANK.length];

  const leaderboard = useMemo(() => {
    const totals = new Map<string, {peerId: string; peerName: string; total: number; lastGame: string}>();
    for (const s of scores) {
      const prev = totals.get(s.peerId);
      totals.set(s.peerId, {
        peerId: s.peerId,
        peerName: s.peerName,
        total: (prev?.total || 0) + s.score,
        lastGame: s.game,
      });
    }
    return Array.from(totals.values()).sort((a, b) => b.total - a.total);
  }, [scores]);

  const handleQuizAnswer = (idx: number) => {
    if (idx === currentQuiz.ans) {
      const next = quizScore + 10;
      setQuizScore(next);
      setQuizFeedback('Correct! +10 points synced to leaderboard.');
      onSubmitScore('quiz', 10);
    } else {
      setQuizFeedback(`Not quite — answer was "${currentQuiz.options[currentQuiz.ans]}".`);
    }
    window.setTimeout(() => {
      setQuizIndex((prev) => prev + 1);
      setQuizFeedback('');
    }, 900);
  };

  const handleWordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (wordGuess.trim().toUpperCase() === currentWord) {
      setWordScore((s) => s + 15);
      setWordFeedback(`Nice! "${currentWord}" is right (+15 pts).`);
      onSubmitScore('word', 15);
      const nextIdx = (wordIndex + 1) % WORD_BANK.length;
      setWordIndex(nextIdx);
      setScrambled(scrambleWord(WORD_BANK[nextIdx]));
      setWordGuess('');
    } else {
      setWordFeedback('Try again — check the letters carefully.');
    }
  };

  const handleNumberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(numGuess);
    if (!Number.isFinite(val) || val < 1 || val > 50) {
      setNumFeedback('Enter a valid number from 1 to 50.');
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    if (val === targetNum) {
      const pts = Math.max(5, 30 - nextAttempts * 3);
      setNumFeedback(`Exact match in ${nextAttempts} tries! +${pts} pts.`);
      onSubmitScore('number', pts);
      onNotify(`You won Number Guess in ${nextAttempts} tries (+${pts} pts).`);
      setTargetNum(Math.floor(Math.random() * 50) + 1);
      setAttempts(0);
    } else if (val < targetNum) {
      setNumFeedback(`Higher than ${val}!`);
    } else {
      setNumFeedback(`Lower than ${val}!`);
    }
    setNumGuess('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
          <Gamepad2 className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
          NetBank Party
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          Play offline mini-games anytime and share scores with your connected room leaderboard.
        </p>
      </div>

      {/* Game tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          {id: 'quiz' as const, label: 'Tech Quiz', icon: <HelpCircle className="w-4 h-4" />},
          {id: 'word' as const, label: 'Word Scramble', icon: <Shuffle className="w-4 h-4" />},
          {id: 'number' as const, label: 'Number Guess', icon: <Hash className="w-4 h-4" />},
        ].map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGame(g.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              game === g.id
                ? 'bg-gradient-to-r from-[#FF174F] to-[#C60035] text-white shadow-md'
                : 'bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
            }`}
          >
            {g.icon} {g.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl p-6 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10">
          {game === 'quiz' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Question {(quizIndex % QUIZ_BANK.length) + 1} / {QUIZ_BANK.length}</span>
                <span className="text-cyan-600 dark:text-[#32D9FF] tabular-nums">Session Score: {quizScore}</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                {currentQuiz.q}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuiz.options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleQuizAnswer(idx)}
                    className="p-3.5 rounded-xl text-left text-sm font-medium bg-slate-50 dark:bg-[#1D2330]/80 border border-slate-200 dark:border-[#2B3345] hover:border-cyan-500 dark:hover:border-cyan-400 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {quizFeedback && (
                <p className="text-sm font-medium text-cyan-700 dark:text-[#FF174F]">{quizFeedback}</p>
              )}
            </div>
          )}

          {game === 'word' && (
            <form onSubmit={handleWordSubmit} className="space-y-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Unscramble the tech word</span>
                <span className="text-cyan-600 dark:text-[#32D9FF] tabular-nums">Session Score: {wordScore}</span>
              </div>
              <div className="py-6 rounded-2xl bg-slate-950 border border-cyan-500/30 text-center">
                <p className="text-3xl sm:text-4xl font-black tracking-[0.28em] text-cyan-300 font-mono">
                  {scrambled}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={wordGuess}
                  onChange={(e) => setWordGuess(e.target.value)}
                  placeholder="Type the unscrambled word..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm uppercase tracking-wider text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold cursor-pointer"
                >
                  Check
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (wordIndex + 1) % WORD_BANK.length;
                    setWordIndex(nextIdx);
                    setScrambled(scrambleWord(WORD_BANK[nextIdx]));
                    setWordGuess('');
                    setWordFeedback('');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" /> Skip
                </button>
              </div>
              {wordFeedback && (
                <p className="text-sm font-medium text-cyan-700 dark:text-[#FF174F]">{wordFeedback}</p>
              )}
            </form>
          )}

          {game === 'number' && (
            <form onSubmit={handleNumberSubmit} className="space-y-5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Range: 1 – 50</span>
                <span className="text-cyan-600 dark:text-[#32D9FF] tabular-nums">Attempts: {attempts}</span>
              </div>
              <p className="text-base font-semibold text-slate-900 dark:text-white">{numFeedback}</p>
              <div className="flex gap-2.5">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={numGuess}
                  onChange={(e) => setNumGuess(e.target.value)}
                  placeholder="Enter 1–50"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold cursor-pointer"
                >
                  Guess
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Live Leaderboard */}
        <div className="rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Trophy className="w-4 h-4 text-amber-500" />
            Room Leaderboard
          </h3>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Win a round to appear on the room leaderboard. Works solo offline too!
            </p>
          ) : (
            <div className="space-y-2">
              {leaderboard.map((entry, idx) => (
                <div
                  key={entry.peerId}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border ${
                    entry.peerId === selfPeerId
                      ? 'bg-cyan-50 dark:bg-cyan-500/10 border-cyan-200 dark:border-[#FF174F]/35'
                      : 'bg-slate-50 dark:bg-[#1D2330]/60 border-slate-200 dark:border-[#2B3345]/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-black w-5 text-slate-500 dark:text-slate-400 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {entry.peerName}
                    </span>
                  </div>
                  <span className="text-sm font-bold font-mono text-cyan-700 dark:text-[#FF174F] tabular-nums">
                    {entry.total} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

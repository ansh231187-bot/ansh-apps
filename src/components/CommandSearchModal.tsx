import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, FileText, MessageSquare, Search, Smartphone, X} from 'lucide-react';
import type {ChatMessage, ConnectedPeerMeta, DataBankFileMeta, NavSection} from '../types';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
  peers: ConnectedPeerMeta[];
  files: DataBankFileMeta[];
  messages: ChatMessage[];
  onNavigate: (section: NavSection) => void;
}

const QUICK_ACTIONS: {id: NavSection; label: string; hint: string}[] = [
  {id: 'nova', label: 'NOVA Assistant', hint: 'Voice/text commands & online AI mode'},
  {id: 'novaarcade', label: 'NOVA Arcade', hint: 'Chess, Tic-Tac-Toe, Strength Arena, Arcade Racing, Target Arena, Whack-a-Mole'},
  {id: 'businesscard', label: 'My Business Card', hint: 'Templates, QR, PDF & vCard export'},
  {id: 'contacts', label: 'Contacts', hint: 'Saved business cards & ID lookup'},
  {id: 'account', label: 'Account & Security', hint: 'Profile, PIN lock, sessions & theme preset'},
  {id: 'assistant', label: 'NOVA Assistant', hint: 'Local search, summarize, folder tips'},
  {id: 'translator', label: 'Universal Translator', hint: 'Offline Hindi ↔ English dictionary'},
  {id: 'pcbridge', label: 'OBSIDIAN X PC Bridge', hint: 'Windows LAN companion & QR pairing'},
  {id: 'doctor', label: 'Network Doctor', hint: 'Live RTT ping, WebRTC & permissions'},
  {id: 'automation', label: 'Smart Automation Studio', hint: 'Trigger-action offline rules'},
  {id: 'explorer', label: 'OBSIDIAN X Explorer', hint: 'Voluntary GPS & offline map pins'},
  {id: 'permissions', label: 'Smart Permission Manager', hint: 'View/download/edit share policies'},
  {id: 'widgets', label: 'OBSIDIAN X Widgets', hint: 'Quick-launch live device widgets'},
  {id: 'backup', label: 'OBSIDIAN X Smart Backup', hint: 'AES-256-GCM encrypted JSON backup'},
  {id: 'health', label: 'Device Health', hint: 'Storage, battery & runtime error log'},
  {id: 'exchange', label: 'Nearby Exchange & Queue', hint: 'Exchange, file requests, sync'},
  {id: 'walkie', label: 'Walkie-Talkie & Clipboard', hint: 'PTT voice, shared text, contacts'},
  {id: 'studio', label: 'Collaboration Studio', hint: 'Polls, shared notes, tasks, slides'},
  {id: 'creator', label: 'Creative Studio X', hint: 'Compress, collage, slideshow, ZIP'},
  {id: 'achievements', label: 'Achievements 2.0', hint: 'Real activity badges'},
  {id: 'tracker', label: 'Feature Tracker', hint: 'Module status & limitations'},
  {id: 'databank', label: 'DataBank Vault', hint: 'Encrypted offline files & assistant'},
  {id: 'nearby', label: 'Nearby Devices & Radar', hint: 'Discover & pair peers'},
  {id: 'chat', label: 'Messenger & SOS', hint: 'Group chat & emergency messages'},
  {id: 'settings', label: 'Settings & Personalization', hint: 'Themes, vault PIN, privacy'},
];

export const CommandSearchModal: React.FC<CommandSearchModalProps> = ({
  open,
  onClose,
  peers,
  files,
  messages,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedActions = QUICK_ACTIONS.filter(
      (a) => !q || a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q),
    ).slice(0, 6);

    const matchedPeers = q
      ? peers
          .filter((p) => p.peer.name.toLowerCase().includes(q))
          .slice(0, 4)
      : [];

    const matchedFiles = q
      ? files
          .filter(
            (f) =>
              f.name.toLowerCase().includes(q) ||
              (f.tags || []).some((t) => t.toLowerCase().includes(q)),
          )
          .slice(0, 5)
      : [];

    const matchedMsgs = q
      ? messages
          .filter((m) => m.text.toLowerCase().includes(q))
          .slice(-3)
      : [];

    return {matchedActions, matchedPeers, matchedFiles, matchedMsgs};
  }, [query, peers, files, messages]);

  if (!open) return null;

  const go = (section: NavSection) => {
    onNavigate(section);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/70 p-4 pt-16 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#FF174F]/25 dark:bg-[#151923]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/10">
          <Search className="h-4 w-4 text-cyan-500" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools, files, peers, messages... (Ctrl+K)"
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-4">
          {results.matchedActions.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Quick Navigation
              </p>
              <div className="space-y-1">
                {results.matchedActions.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => go(a.id)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-cyan-500/10"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{a.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{a.hint}</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-cyan-500" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchedPeers.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Nearby Devices
              </p>
              {results.matchedPeers.map((p) => (
                <button
                  key={p.peer.id}
                  type="button"
                  onClick={() => go('nearby')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-800 hover:bg-cyan-500/10 dark:text-slate-200"
                >
                  <Smartphone className="h-4 w-4 text-cyan-500" />
                  {p.peer.name}
                </button>
              ))}
            </div>
          )}

          {results.matchedFiles.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                DataBank Files
              </p>
              {results.matchedFiles.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => go('databank')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-800 hover:bg-cyan-500/10 dark:text-slate-200"
                >
                  <FileText className="h-4 w-4 text-emerald-500" />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          )}

          {results.matchedMsgs.length > 0 && (
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Messages
              </p>
              {results.matchedMsgs.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => go('chat')}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs text-slate-700 hover:bg-cyan-500/10 dark:text-slate-300"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span className="truncate">
                    {m.senderName}: {m.text}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, {useState} from 'react';
import {
  BarChart3,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  PenTool,
  Plus,
  Presentation,
  Trash2,
} from 'lucide-react';
import type {NavSection, StudioNote, StudioPoll, StudioTask} from '../types';
import {formatRelativeTime} from '../utils/format';

interface StudioViewProps {
  selfPeerId: string;
  isRoomOnline: boolean;
  polls: StudioPoll[];
  notes: StudioNote[];
  tasks: StudioTask[];
  onCreatePoll: (question: string, options: string[]) => boolean;
  onVotePoll: (pollId: string, optionId: string) => void;
  onSaveNote: (id: string | null, title: string, body: string) => boolean;
  onUpsertTask: (task: {
    id?: string;
    title: string;
    status: 'todo' | 'doing' | 'done';
    assignee?: string;
  }) => boolean;
  onDeleteTask: (taskId: string) => void;
  onNavigate: (section: NavSection) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type StudioTab = 'polls' | 'notes' | 'tasks' | 'present';

export const StudioView: React.FC<StudioViewProps> = ({
  selfPeerId,
  isRoomOnline,
  polls,
  notes,
  tasks,
  onCreatePoll,
  onVotePoll,
  onSaveNote,
  onUpsertTask,
  onDeleteTask,
  onNavigate,
  onToast,
}) => {
  const [tab, setTab] = useState<StudioTab>('polls');

  // Polls
  const [pollQ, setPollQ] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollOpt3, setPollOpt3] = useState('');

  // Notes
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Tasks
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');

  // Presentation slide index
  const [slideIdx, setSlideIdx] = useState(0);

  const handleAddPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = [pollOpt1, pollOpt2, pollOpt3].map((s) => s.trim()).filter(Boolean);
    if (!pollQ.trim() || opts.length < 2) {
      onToast('Enter a question and at least 2 options.', 'error');
      return;
    }
    if (onCreatePoll(pollQ.trim(), opts)) {
      setPollQ('');
      setPollOpt1('');
      setPollOpt2('');
      setPollOpt3('');
      onToast('Live poll created.', 'success');
    } else {
      onToast('Connect to the local room first.', 'error');
    }
  };

  const handleSaveNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    if (onSaveNote(editingNoteId, noteTitle.trim() || 'Untitled note', noteBody.trim())) {
      setEditingNoteId(null);
      setNoteTitle('');
      setNoteBody('');
      onToast('Shared note saved to room.', 'success');
    } else {
      onToast('Connect to the local room first.', 'error');
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    if (
      onUpsertTask({
        title: taskTitle.trim(),
        status: 'todo',
        assignee: taskAssignee.trim() || undefined,
      })
    ) {
      setTaskTitle('');
      setTaskAssignee('');
      onToast('Task added to board.', 'success');
    } else {
      onToast('Connect to the local room first.', 'error');
    }
  };

  const cycleTaskStatus = (t: StudioTask) => {
    const next: StudioTask['status'] =
      t.status === 'todo' ? 'doing' : t.status === 'doing' ? 'done' : 'todo';
    onUpsertTask({id: t.id, title: t.title, status: next, assignee: t.assignee});
  };

  const currentSlide = notes[Math.min(slideIdx, Math.max(0, notes.length - 1))];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            NetBank Collaboration Studio
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Live polls, shared notes, task checklist, and presentation mode synced across your room.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('whiteboard')}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 dark:text-[#FF174F]"
        >
          <PenTool className="h-3.5 w-3.5" />
          Open Shared Whiteboard
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            {id: 'polls', label: `Live Polls (${polls.length})`, icon: BarChart3},
            {id: 'notes', label: `Shared Notes (${notes.length})`, icon: FileText},
            {id: 'tasks', label: `Task Board (${tasks.length})`, icon: CheckSquare},
            {id: 'present', label: 'Presentation Mode', icon: Presentation},
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-cyan-500 bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* POLLS */}
      {tab === 'polls' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <form
            onSubmit={handleAddPoll}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Create Live Poll
            </h3>
            <input
              type="text"
              value={pollQ}
              onChange={(e) => setPollQ(e.target.value)}
              placeholder="Poll question..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <input
              type="text"
              value={pollOpt1}
              onChange={(e) => setPollOpt1(e.target.value)}
              placeholder="Option 1"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <input
              type="text"
              value={pollOpt2}
              onChange={(e) => setPollOpt2(e.target.value)}
              placeholder="Option 2"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <input
              type="text"
              value={pollOpt3}
              onChange={(e) => setPollOpt3(e.target.value)}
              placeholder="Option 3 (optional)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <button
              type="submit"
              disabled={!isRoomOnline}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Publish Poll
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Active Polls
            </h3>
            {polls.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                No live polls in this room yet.
              </div>
            ) : (
              polls.map((poll) => {
                const totalVotes = poll.options.reduce((sum, o) => sum + (o.votes?.length || 0), 0);
                return (
                  <div
                    key={poll.id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.02]"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {poll.question}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      By {poll.authorName} · {totalVotes} vote(s)
                    </p>
                    <div className="space-y-2">
                      {poll.options.map((opt) => {
                        const count = opt.votes?.length || 0;
                        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                        const voted = opt.votes?.includes(selfPeerId);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onVotePoll(poll.id, opt.id)}
                            className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-xs transition ${
                              voted
                                ? 'border-cyan-500 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#0D1528] dark:text-slate-200'
                            }`}
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-cyan-500/20"
                              style={{width: `${pct}%`}}
                            />
                            <div className="relative flex items-center justify-between font-medium">
                              <span>{opt.text}</span>
                              <span>
                                {count} ({pct}%)
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SHARED NOTES */}
      {tab === 'notes' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <form
            onSubmit={handleSaveNoteSubmit}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-2"
          >
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {editingNoteId ? 'Edit Shared Note' : 'New Shared Note'}
            </h3>
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note or slide title"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <textarea
              rows={6}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Write meeting notes, key bullets, or classroom instructions..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!isRoomOnline}
                className="flex-1 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                {editingNoteId ? 'Update Note' : 'Save Note'}
              </button>
              {editingNoteId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(null);
                    setNoteTitle('');
                    setNoteBody('');
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-white/10 dark:text-slate-300"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03] lg:col-span-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Synced Room Notes
            </h3>
            {notes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                Create notes here — they also act as slides in Presentation Mode.
              </div>
            ) : (
              notes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.02]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {n.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Updated by {n.authorName} · {formatRelativeTime(n.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(n.id);
                        setNoteTitle(n.title);
                        setNoteBody(n.body);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                    >
                      Edit
                    </button>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                    {n.body}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TASK BOARD */}
      {tab === 'tasks' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddTask}
            className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row dark:border-white/10 dark:bg-white/[0.03]"
          >
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="New task or checklist item..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <input
              type="text"
              value={taskAssignee}
              onChange={(e) => setTaskAssignee(e.target.value)}
              placeholder="Assignee (optional)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 sm:w-44 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <button
              type="submit"
              disabled={!isRoomOnline}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Task
            </button>
          </form>

          <div className="grid gap-4 md:grid-cols-3">
            {(['todo', 'doing', 'done'] as const).map((col) => {
              const items = tasks.filter((t) => t.status === col);
              const label = col === 'todo' ? 'To Do' : col === 'doing' ? 'In Progress' : 'Done';
              return (
                <div
                  key={col}
                  className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {label} ({items.length})
                  </h4>
                  <div className="space-y-2">
                    {items.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.02]"
                      >
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {t.title}
                        </p>
                        {t.assignee && (
                          <p className="mt-0.5 text-[11px] text-cyan-600 dark:text-[#32D9FF]">
                            Assigned: {t.assignee}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => cycleTaskStatus(t)}
                            className="rounded-lg bg-cyan-500/15 px-2 py-1 text-[11px] font-semibold text-cyan-700 dark:text-[#FF174F]"
                          >
                            Move Next →
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(t.id)}
                            aria-label="Delete task"
                            className="rounded p-1 text-slate-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PRESENTATION MODE */}
      {tab === 'present' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-white/10 dark:bg-[#0A1324]">
          {notes.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Add shared notes in the Notes tab to present them as slides here.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Slide {Math.min(slideIdx + 1, notes.length)} of {notes.length}
                </span>
                <span>Author: {currentSlide?.authorName}</span>
              </div>
              <div className="min-h-[240px] rounded-2xl border border-cyan-500/20 bg-slate-50 p-8 dark:bg-white/[0.02]">
                <h3 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
                  {currentSlide?.title}
                </h3>
                <p className="mt-4 whitespace-pre-wrap text-base leading-relaxed text-slate-700 dark:text-slate-200">
                  {currentSlide?.body}
                </p>
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                  disabled={slideIdx === 0}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-white/10 dark:text-slate-200"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => Math.min(notes.length - 1, i + 1))}
                  disabled={slideIdx >= notes.length - 1}
                  className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import {
  Award,
  CheckCircle2,
  FolderLock,
  GraduationCap,
  Lock,
  PenTool,
  Send,
  Users,
  Video,
  Wifi,
} from 'lucide-react';
import type {DataBankFileMeta, HubPost, TransferHistoryEntry} from '../types';

interface AchievementsViewProps {
  connectedCount: number;
  history: TransferHistoryEntry[];
  files: DataBankFileMeta[];
  hubPosts: HubPost[];
  whiteboardCount: number;
  studioTaskCount: number;
}

export const AchievementsView: React.FC<AchievementsViewProps> = ({
  connectedCount,
  history,
  files,
  hubPosts,
  whiteboardCount,
  studioTaskCount,
}) => {
  const completedTransfers = history.filter((h) => h.status === 'completed').length;
  const videoFiles = files.filter((f) => f.isVideo).length;
  const classroomPosts = hubPosts.filter((p) => p.category === 'classroom').length;

  const badges = [
    {
      id: 'first-conn',
      title: 'First Connection',
      desc: 'Pair with at least one nearby NetBank device.',
      unlocked: connectedCount > 0 || history.length > 0,
      progress: `${Math.min(1, connectedCount + (history.length > 0 ? 1 : 0))}/1`,
      icon: Wifi,
    },
    {
      id: 'first-xfer',
      title: 'First Transfer',
      desc: 'Complete a verified SHA-256 peer transfer.',
      unlocked: completedTransfers >= 1,
      progress: `${completedTransfers}/1`,
      icon: Send,
    },
    {
      id: 'video-explorer',
      title: 'Video Explorer',
      desc: 'Save at least 1 offline video inside DataBank.',
      unlocked: videoFiles >= 1,
      progress: `${videoFiles}/1`,
      icon: Video,
    },
    {
      id: 'group-org',
      title: 'Group Organizer',
      desc: 'Publish a community or group post inside Hubs.',
      unlocked: hubPosts.length >= 1,
      progress: `${hubPosts.length}/1`,
      icon: Users,
    },
    {
      id: 'offline-collab',
      title: 'Offline Collaborator',
      desc: 'Contribute a whiteboard stroke or Studio task.',
      unlocked: whiteboardCount + studioTaskCount >= 1,
      progress: `${whiteboardCount + studioTaskCount}/1`,
      icon: PenTool,
    },
    {
      id: 'collector',
      title: 'DataBank Collector',
      desc: 'Store 5 or more encrypted files for offline access.',
      unlocked: files.length >= 5,
      progress: `${files.length}/5`,
      icon: FolderLock,
    },
    {
      id: 'classroom',
      title: 'Classroom Creator',
      desc: 'Post a lesson note in the Classroom Hub.',
      unlocked: classroomPosts >= 1,
      progress: `${classroomPosts}/1`,
      icon: GraduationCap,
    },
  ];

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Achievements 2.0
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Badges earned strictly from real activity on your device — zero simulated stats.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-700 dark:text-[#FF174F]">
          <Award className="h-4 w-4" />
          {unlockedCount} / {badges.length} Unlocked
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {badges.map((b) => {
          const Icon = b.icon;
          return (
            <div
              key={b.id}
              className={`rounded-2xl border p-5 transition ${
                b.unlocked
                  ? 'border-cyan-500/40 bg-cyan-500/10 dark:bg-cyan-500/10'
                  : 'border-slate-200 bg-white opacity-80 dark:border-white/10 dark:bg-white/[0.03]'
              }`}
            >
              <div className="flex items-start justify-between">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                    b.unlocked
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-100 text-slate-400 dark:bg-white/10'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                {b.unlocked ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                ) : (
                  <Lock className="h-4 w-4 text-slate-400" />
                )}
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                {b.title}
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{b.desc}</p>
              <p className="mt-3 font-mono text-[11px] font-semibold text-cyan-700 dark:text-[#FF174F]">
                Real Progress: {b.progress}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

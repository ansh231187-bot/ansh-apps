import React, {useMemo, useState} from 'react';
import {
  CalendarDays,
  Camera,
  GraduationCap,
  Megaphone,
  Paperclip,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import type {DataBankFileMeta, HubCategory, HubPost} from '../types';

interface HubsViewProps {
  selfPeerId: string;
  posts: HubPost[];
  files: DataBankFileMeta[];
  onCreatePost: (post: Omit<HubPost, 'authorId' | 'authorName' | 'createdAt'>) => boolean;
  onDeletePost: (postId: string) => void;
  onOpenQr: () => void;
  onNotify: (msg: string) => void;
}

const HUB_TABS: {
  id: HubCategory;
  label: string;
  subtitle: string;
  placeholderTitle: string;
  placeholderBody: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'group',
    label: 'Drop Zone',
    subtitle: 'Shared room notes and quick file announcements for everyone nearby.',
    placeholderTitle: 'e.g. Project ZIP ready',
    placeholderBody: 'Share details about files available in this room...',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'memory',
    label: 'Memories',
    subtitle: 'Collect captions and highlights for your group photo & video album.',
    placeholderTitle: 'e.g. Evening group photo',
    placeholderBody: 'Add a memory note for this moment...',
    icon: <Camera className="w-4 h-4" />,
  },
  {
    id: 'classroom',
    label: 'Classroom',
    subtitle: 'Post study notes, homework reminders, and assignment references.',
    placeholderTitle: 'e.g. Physics Ch. 4 Notes',
    placeholderBody: 'Write lesson instructions, due dates, or study links...',
    icon: <GraduationCap className="w-4 h-4" />,
  },
  {
    id: 'event',
    label: 'Event Mode',
    subtitle: 'Live schedule updates, venue announcements, and QR onboarding.',
    placeholderTitle: 'e.g. Demo session at 4:00 PM',
    placeholderBody: 'Share room number, schedule changes, or meetup tips...',
    icon: <CalendarDays className="w-4 h-4" />,
  },
  {
    id: 'broadcast',
    label: 'Broadcast',
    subtitle: 'Community newsroom feed synced across all room participants.',
    placeholderTitle: 'e.g. Local community bulletin',
    placeholderBody: 'Publish a short announcement for nearby devices...',
    icon: <Megaphone className="w-4 h-4" />,
  },
];

export const HubsView: React.FC<HubsViewProps> = ({
  selfPeerId,
  posts,
  files,
  onCreatePost,
  onDeletePost,
  onOpenQr,
  onNotify,
}) => {
  const [category, setCategory] = useState<HubCategory>('group');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tag, setTag] = useState('');
  const [authorRole, setAuthorRole] = useState<'admin' | 'member'>('member');
  const [attachmentName, setAttachmentName] = useState('');

  const activeTab = useMemo(
    () => HUB_TABS.find((t) => t.id === category) || HUB_TABS[0],
    [category],
  );

  const visiblePosts = useMemo(
    () =>
      posts
        .filter((p) => p.category === category)
        .sort((a, b) => b.createdAt - a.createdAt),
    [posts, category],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      onNotify('Enter both a title and message.');
      return;
    }
    const ok = onCreatePost({
      id: `hub-${crypto.randomUUID()}`,
      category,
      title: title.trim().slice(0, 80),
      body: body.trim().slice(0, 600),
      authorRole,
      tag: tag.trim().slice(0, 24) || undefined,
      attachmentName: attachmentName || undefined,
    });
    if (ok) {
      setTitle('');
      setBody('');
      setTag('');
      setAttachmentName('');
      onNotify(`Published to ${activeTab.label}.`);
    } else {
      onNotify('Room connection offline — reconnect to publish updates.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
            Rooms, Classroom &amp; Broadcast
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            {activeTab.subtitle}
          </p>
        </div>

        {category === 'event' && (
          <button
            type="button"
            onClick={onOpenQr}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] text-white text-xs font-semibold cursor-pointer"
          >
            Show Event QR Invite
          </button>
        )}
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-2">
        {HUB_TABS.map((t) => {
          const count = posts.filter((p) => p.category === t.id).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                category === t.id
                  ? 'bg-gradient-to-r from-[#FF174F] to-[#C60035] text-white shadow-sm'
                  : 'bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.icon}
              {t.label}
              {count > 0 && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-black/15 dark:bg-white/15 tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Post to {activeTab.label}
          </h3>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={activeTab.placeholderTitle}
            maxLength={80}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />

          <textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={activeTab.placeholderBody}
            maxLength={600}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Tag (optional)"
              maxLength={24}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-xs text-slate-900 dark:text-white"
            />
            <select
              value={authorRole}
              onChange={(e) => setAuthorRole(e.target.value === 'admin' ? 'admin' : 'member')}
              aria-label="Role"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-xs text-slate-900 dark:text-white"
            >
              <option value="member">{category === 'classroom' ? 'Student' : 'Member'}</option>
              <option value="admin">{category === 'classroom' ? 'Teacher' : 'Host / Admin'}</option>
            </select>
          </div>

          <select
            value={attachmentName}
            onChange={(e) => setAttachmentName(e.target.value)}
            aria-label="Reference DataBank file"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D2330] border border-slate-200 dark:border-[#2B3345] text-xs text-slate-900 dark:text-white"
          >
            <option value="">Attach file reference from DataBank (optional)</option>
            {files.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] hover:from-[#ff2e63] hover:to-[#FF174F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" /> Publish Update
          </button>
        </form>

        {/* Feed */}
        <div className="lg:col-span-7 space-y-3">
          {visiblePosts.length === 0 ? (
            <div className="rounded-2xl p-10 bg-white dark:bg-[#151923]/80 border border-slate-200 dark:border-white/10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No updates in {activeTab.label} yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Posts you publish here sync instantly with every device in your NetBank room.
              </p>
            </div>
          ) : (
            visiblePosts.map((post) => (
              <article
                key={post.id}
                className="rounded-2xl p-5 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        {post.title}
                      </h4>
                      {post.authorRole === 'admin' && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-cyan-100 dark:bg-cyan-500/20 text-cyan-700 dark:text-[#FF174F]">
                          {category === 'classroom' ? 'Teacher' : 'Host'}
                        </span>
                      )}
                      {post.tag && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-[#1D2330] text-slate-600 dark:text-slate-300">
                          #{post.tag}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {post.authorName} •{' '}
                      {new Date(post.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  {post.authorId === selfPeerId && (
                    <button
                      type="button"
                      aria-label="Delete post"
                      onClick={() => onDeletePost(post.id)}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {post.body}
                </p>

                {post.attachmentName && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1D2330] text-xs font-mono text-cyan-700 dark:text-[#FF174F]">
                    <Paperclip className="w-3.5 h-3.5" />
                    {post.attachmentName}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

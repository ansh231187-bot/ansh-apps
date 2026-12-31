import React, {useMemo, useState} from 'react';
import {AlertCircle, CheckCircle2, Clock, Heart, Search, X} from 'lucide-react';
import type {
  CampusCategory,
  CampusDirectorySearchResult,
} from '../../campus/campusTypes';
import type {CampusRecentEntry} from '../../campus/campusStorage';

interface CampusSearchPanelProps {
  directory: CampusDirectorySearchResult[];
  activeCategory: CampusCategory | null;
  favorites: string[];
  recents: CampusRecentEntry[];
  onSelectCategory: (cat: CampusCategory | null) => void;
  onSelectResult: (result: CampusDirectorySearchResult, startRoute?: boolean) => void;
  onToggleFavorite: (buildingId: string) => void;
  onClose: () => void;
}

const SUGGESTIONS = [
  'Administration Block',
  'NIIMS Hospital',
  'Newton Block',
  'NIIMS Academic Block',
  'Charles Darwin Central Library',
  'SOAHS (School of Allied Health Sciences)',
];

const CATEGORIES: {id: CampusCategory; label: string}[] = [
  {id: 'academic', label: 'Academic'},
  {id: 'library', label: 'Library'},
  {id: 'administration', label: 'Admin'},
  {id: 'admissions', label: 'Admissions'},
  {id: 'medical', label: 'NIIMS / Medical'},
];

export const CampusSearchPanel: React.FC<CampusSearchPanelProps> = ({
  directory,
  activeCategory,
  favorites,
  recents,
  onSelectCategory,
  onSelectResult,
  onToggleFavorite,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return directory
      .filter((item) => {
        if (activeCategory && !item.categories.includes(activeCategory)) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.categories.some((c) => c.includes(q))
        );
      })
      .slice(0, 40);
  }, [directory, activeCategory, query]);

  return (
    <div className="rounded-2xl border border-white/15 bg-[#090b10]/96 p-4 text-slate-100 shadow-2xl backdrop-blur-md">
      <div className="flex items-center gap-2 border-b border-white/10 pb-3">
        <Search className="h-4 w-4 shrink-0 text-[#FF174F]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search NIU buildings and departments..."
          className="w-full bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
          autoFocus
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="ml-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
        >
          Close
        </button>
      </div>

      {/* Category filters */}
      <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
        <button
          type="button"
          onClick={() => onSelectCategory(null)}
          className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeCategory === null
              ? 'bg-[#FF174F] text-white'
              : 'bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          All
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(activeCategory === cat.id ? null : cat.id)}
            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeCategory === cat.id
                ? 'bg-[#32D9FF] text-[#050609]'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Suggestions */}
      {!query && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
          <span>Quick search:</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setQuery(s)}
              className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-slate-200 hover:border-[#32D9FF]/60 hover:text-[#32D9FF] cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Recents */}
      {!query && recents.length > 0 && (
        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          {recents.slice(0, 5).map((r) => {
            const match = directory.find(
              (d) => d.buildingId === r.buildingId && (!r.roomId || d.roomId === r.roomId),
            );
            if (!match) return null;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectResult(match, false)}
                className="shrink-0 rounded-md bg-white/5 px-2 py-1 text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
              >
                {r.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Directory results */}
      <div className="mt-3 max-h-60 overflow-y-auto divide-y divide-white/8 scrollbar-thin">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No NIU building matched &ldquo;{query}&rdquo;.
          </p>
        ) : (
          filtered.map((item) => {
            const isFav = favorites.includes(item.buildingId);
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 py-2.5 hover:bg-white/5 px-2 rounded-lg transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectResult(item, false)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p className="truncate text-sm font-medium text-white flex items-center gap-1.5">
                    {item.isPlacedOnMap ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    )}
                    <span className="truncate">{item.title}</span>
                  </p>
                  <p className="truncate text-xs text-slate-400">{item.subtitle}</p>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.type === 'building' && (
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(item.buildingId)}
                      aria-label={isFav ? 'Remove favorite' : 'Save favorite'}
                      className={`p-1.5 rounded-lg hover:bg-white/10 cursor-pointer ${
                        isFav ? 'text-[#FF174F]' : 'text-slate-400'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  )}
                  <span
                    className={`rounded-lg border px-2 py-1 text-[10px] font-medium whitespace-nowrap ${
                      item.isPlacedOnMap
                        ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    {item.isPlacedOnMap ? 'Pinned' : 'Awaiting pin'}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

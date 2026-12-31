import React from 'react';
import {BookOpen, ExternalLink, Info, X} from 'lucide-react';
import {OFFICIAL_NIU_REFERENCES} from '../../campus/niuReferences';

interface NiuReferencesPanelProps {
  onClose: () => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  official_site: 'Official Portal',
  aerial_photo: 'Aerial Reference',
  virtual_tour: '360° Virtual Tour',
  prospectus: 'Official Prospectus',
  video_tour: 'Campus Video',
};

export const NiuReferencesPanel: React.FC<NiuReferencesPanelProps> = ({onClose}) => {
  return (
    <div className="w-full max-h-[64dvh] overflow-y-auto rounded-2xl border border-white/15 bg-[rgba(9,11,16,0.96)] p-4 text-slate-100 shadow-2xl">
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/10">
        <div>
          <div className="flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-[#32D9FF]" />
            <h3 className="font-display text-sm font-semibold text-white">
              Official NIU References
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Authorized university sources used for building names and architectural design cues.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close official references"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-100">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
        <span>
          Aerial photographs and virtual tours are visual/architectural references only. They are
          not treated as a complete coordinate map — all map pins and routes use real WGS84
          geographical coordinates.
        </span>
      </div>

      <div className="mt-3 space-y-2">
        {OFFICIAL_NIU_REFERENCES.map((ref) => (
          <a
            key={ref.id}
            href={ref.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-[#32D9FF]/50 hover:bg-[#32D9FF]/8"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-white">{ref.title}</span>
                  <span className="rounded border border-[#32D9FF]/35 bg-[#32D9FF]/12 px-1.5 py-0.5 text-[9px] font-medium text-[#32D9FF]">
                    {CATEGORY_LABEL[ref.category] || 'Source'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">{ref.summary}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">{ref.note}</p>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#32D9FF] mt-0.5" />
            </div>
          </a>
        ))}
      </div>
    </div>
  );
};

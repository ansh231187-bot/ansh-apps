import React, {useRef, useState} from 'react';
import {Archive, Download, Film, ImagePlus, Minimize2, Play, Scissors, Sparkles} from 'lucide-react';
import {zipSync} from 'fflate';
import {formatBytes} from '../utils/format';

interface CreatorViewProps {
  onSaveBlobToDataBank: (file: File) => Promise<void>;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type CreatorTab = 'compress' | 'collage' | 'zip' | 'slideshow' | 'metadata' | 'media';

export const CreatorView: React.FC<CreatorViewProps> = ({onSaveBlobToDataBank, onToast}) => {
  const [tab, setTab] = useState<CreatorTab>('compress');

  // Compressor state
  const [srcImage, setSrcImage] = useState<File | null>(null);
  const [quality, setQuality] = useState(0.68);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [compressedUrl, setCompressedUrl] = useState<string | null>(null);

  // Collage state
  const [collageFiles, setCollageFiles] = useState<File[]>([]);
  const collageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collageReady, setCollageReady] = useState(false);

  // ZIP state
  const [zipFiles, setZipFiles] = useState<File[]>([]);
  const [zipName, setZipName] = useState('netbank-bundle.zip');
  const [zipping, setZipping] = useState(false);

  // Media trim planner
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [trimStart, setTrimStart] = useState('00:00');
  const [trimEnd, setTrimEnd] = useState('00:30');

  // Slideshow state
  const [slideUrls, setSlideUrls] = useState<string[]>([]);
  const [slideIdx, setSlideIdx] = useState(0);

  // Metadata viewer
  const [metaFile, setMetaFile] = useState<File | null>(null);
  const [metaInfo, setMetaInfo] = useState<Record<string, string> | null>(null);

  const inspectMetadata = async (file: File) => {
    setMetaFile(file);
    const base: Record<string, string> = {
      Name: file.name,
      Type: file.type || 'Unknown MIME',
      Size: formatBytes(file.size),
      'Last Modified': new Date(file.lastModified).toLocaleString(),
    };
    if (file.type.startsWith('image/')) {
      try {
        const bmp = await createImageBitmap(file);
        base.Resolution = `${bmp.width} × ${bmp.height} px`;
      } catch {
        base.Resolution = 'Unavailable';
      }
    }
    setMetaInfo(base);
  };

  const handleCompress = async () => {
    if (!srcImage) return;
    try {
      const bitmap = await createImageBitmap(srcImage);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          if (compressedUrl) URL.revokeObjectURL(compressedUrl);
          setCompressedBlob(blob);
          setCompressedUrl(URL.createObjectURL(blob));
          onToast('Compressed copy ready (original file untouched).', 'success');
        },
        'image/jpeg',
        quality,
      );
    } catch {
      onToast('Could not decode this image file.', 'error');
    }
  };

  const saveCompressed = async () => {
    if (!compressedBlob || !srcImage) return;
    const base = srcImage.name.replace(/\.[^.]+$/, '');
    const file = new File([compressedBlob], `${base}-compressed.jpg`, {type: 'image/jpeg'});
    await onSaveBlobToDataBank(file);
    onToast(`Saved "${file.name}" to DataBank.`, 'success');
  };

  const buildCollage = async () => {
    const canvas = collageCanvasRef.current;
    if (!canvas || collageFiles.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = 960;
    canvas.height = 960;
    ctx.fillStyle = '#050609';
    ctx.fillRect(0, 0, 960, 960);

    const picks = collageFiles.slice(0, 4);
    const cell = 468;
    const coords = [
      [8, 8],
      [484, 8],
      [8, 484],
      [484, 484],
    ];
    for (let i = 0; i < picks.length; i++) {
      try {
        const bmp = await createImageBitmap(picks[i]);
        const [x, y] = coords[i];
        const ratio = Math.max(cell / bmp.width, cell / bmp.height);
        const w = bmp.width * ratio;
        const h = bmp.height * ratio;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cell, cell);
        ctx.clip();
        ctx.drawImage(bmp, x + (cell - w) / 2, y + (cell - h) / 2, w, h);
        ctx.restore();
      } catch {
        // skip unreadable image
      }
    }
    setCollageReady(true);
    onToast('2×2 photo collage generated locally.', 'success');
  };

  const saveCollage = async () => {
    const canvas = collageCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `netbank-collage-${Date.now()}.png`, {type: 'image/png'});
      await onSaveBlobToDataBank(file);
      onToast('Saved collage PNG to DataBank.', 'success');
    }, 'image/png');
  };

  const handleBuildZip = async () => {
    if (zipFiles.length === 0) return;
    setZipping(true);
    try {
      const entries: Record<string, Uint8Array> = {};
      for (const f of zipFiles) {
        const buf = new Uint8Array(await f.arrayBuffer());
        entries[f.name] = buf;
      }
      const zipped = zipSync(entries, {level: 6});
      const safeName = zipName.trim().endsWith('.zip') ? zipName.trim() : `${zipName.trim() || 'archive'}.zip`;
      const blob = new Blob([zipped.slice()], {type: 'application/zip'});
      const file = new File([blob], safeName, {type: 'application/zip'});
      await onSaveBlobToDataBank(file);

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onToast(`Created "${safeName}" (${formatBytes(blob.size)}) and saved to DataBank.`, 'success');
    } catch {
      onToast('Failed to build ZIP archive.', 'error');
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          NetBank Creative Studio X
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          100% local media &amp; archive tools. Originals are never overwritten or uploaded to any cloud.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            {id: 'compress', label: 'Image Compressor', icon: Minimize2},
            {id: 'collage', label: 'Photo Collage', icon: ImagePlus},
            {id: 'slideshow', label: 'Slideshow', icon: Play},
            {id: 'zip', label: 'ZIP Archive', icon: Archive},
            {id: 'metadata', label: 'Metadata Viewer', icon: Film},
            {id: 'media', label: 'Trim Planner', icon: Scissors},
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

      {/* COMPRESSOR */}
      {tab === 'compress' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex flex-col gap-4 md:flex-row md:items-end">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Choose Image
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  setSrcImage(e.target.files?.[0] || null);
                  setCompressedBlob(null);
                  setCompressedUrl(null);
                }}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 dark:border-white/10 dark:bg-[#0D1528] dark:text-slate-200"
              />
            </div>
            <div className="w-full md:w-56">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                JPEG Quality: {Math.round(quality * 100)}%
              </label>
              <input
                type="range"
                min={0.2}
                max={0.95}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </div>
            <button
              type="button"
              disabled={!srcImage}
              onClick={() => void handleCompress()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Compress Copy
            </button>
          </div>
          {compressedBlob && srcImage && (
            <div className="mt-5 flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-white/[0.02]">
              <div className="text-xs text-slate-700 dark:text-slate-200">
                <p>
                  Original: <span className="font-mono font-semibold">{formatBytes(srcImage.size)}</span>
                </p>
                <p>
                  Compressed: <span className="font-mono font-semibold text-emerald-500">{formatBytes(compressedBlob.size)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void saveCompressed()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Download className="h-3.5 w-3.5" />
                Save Copy to DataBank
              </button>
            </div>
          )}
        </div>
      )}

      {/* COLLAGE */}
      {tab === 'collage' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                setCollageFiles(Array.from(e.target.files || []).slice(0, 4));
                setCollageReady(false);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 dark:border-white/10 dark:bg-[#0D1528] dark:text-slate-200"
            />
            <button
              type="button"
              disabled={collageFiles.length === 0}
              onClick={() => void buildCollage()}
              className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              Generate 2×2 Collage
            </button>
            {collageReady && (
              <button
                type="button"
                onClick={() => void saveCollage()}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Save PNG to DataBank
              </button>
            )}
          </div>
          <canvas
            ref={collageCanvasRef}
            className={`max-h-[380px] w-auto rounded-xl border border-slate-200 dark:border-white/10 ${
              collageReady ? 'block' : 'hidden'
            }`}
          />
        </div>
      )}

      {/* ZIP BUILDER */}
      {tab === 'zip' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/[0.03]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select multiple local files to package into a real `.zip` archive right inside your browser using <span className="font-mono">fflate</span>.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="file"
              multiple
              onChange={(e) => setZipFiles(Array.from(e.target.files || []))}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 dark:border-white/10 dark:bg-[#0D1528] dark:text-slate-200"
            />
            <input
              type="text"
              value={zipName}
              onChange={(e) => setZipName(e.target.value)}
              placeholder="archive-name.zip"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
          </div>
          {zipFiles.length > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {zipFiles.length} file(s) selected (
              {formatBytes(zipFiles.reduce((s, f) => s + f.size, 0))})
            </p>
          )}
          <button
            type="button"
            disabled={zipFiles.length === 0 || zipping}
            onClick={() => void handleBuildZip()}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Archive className="h-4 w-4" />
            {zipping ? 'Building ZIP...' : 'Create & Save ZIP'}
          </button>
        </div>
      )}

      {/* SLIDESHOW CREATOR */}
      {tab === 'slideshow' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/[0.03]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select multiple local photos to preview a quick offline slideshow. Originals stay untouched.
          </p>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              slideUrls.forEach((u) => URL.revokeObjectURL(u));
              const next = Array.from(e.target.files || []).map((f) => URL.createObjectURL(f));
              setSlideUrls(next);
              setSlideIdx(0);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 dark:border-white/10 dark:bg-[#0D1528] dark:text-slate-200"
          />
          {slideUrls.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-white/10">
                <img
                  src={slideUrls[slideIdx]}
                  alt={`Slide ${slideIdx + 1}`}
                  className="mx-auto max-h-[340px] object-contain"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => (i - 1 + slideUrls.length) % slideUrls.length)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 font-semibold dark:border-white/10"
                >
                  ← Previous
                </button>
                <span className="font-mono text-slate-500">
                  {slideIdx + 1} / {slideUrls.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => (i + 1) % slideUrls.length)}
                  className="rounded-xl bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* METADATA VIEWER */}
      {tab === 'metadata' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/[0.03]">
          <input
            type="file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void inspectMetadata(f);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 dark:border-white/10 dark:bg-[#0D1528] dark:text-slate-200"
          />
          {metaFile && metaInfo && (
            <dl className="grid gap-3 sm:grid-cols-2 text-xs">
              {Object.entries(metaInfo).map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.02]"
                >
                  <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white break-all">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {/* MEDIA TRIM PLANNER */}
      {tab === 'media' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-white/[0.03]">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Lossless audio/video cutting and compression require native FFmpeg inside the Android build. Use this planner to inspect file size and generate an exact cut command without touching your original file.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="file"
              accept="video/*,audio/*"
              onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 dark:border-white/10 dark:bg-[#0D1528] dark:text-slate-200"
            />
            <input
              type="text"
              value={trimStart}
              onChange={(e) => setTrimStart(e.target.value)}
              placeholder="Start 00:00"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
            <input
              type="text"
              value={trimEnd}
              onChange={(e) => setTrimEnd(e.target.value)}
              placeholder="End 00:30"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-[#0D1528] dark:text-white"
            />
          </div>
          {mediaFile && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-white/10 dark:bg-white/[0.02]">
              <p className="font-semibold text-slate-900 dark:text-white">
                {mediaFile.name} ({formatBytes(mediaFile.size)})
              </p>
              <code className="mt-2 block overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-cyan-300">
                {`ffmpeg -i "${mediaFile.name}" -ss ${trimStart} -to ${trimEnd} -c copy "clip_${mediaFile.name}"`}
              </code>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

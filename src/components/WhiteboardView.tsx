import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Circle,
  Download,
  Eraser,
  Minus,
  PenTool,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  Users,
} from 'lucide-react';
import type {WhiteboardAction, WhiteboardTool} from '../types';

interface WhiteboardViewProps {
  selfPeerId: string;
  selfName: string;
  actions: WhiteboardAction[];
  connectedCount: number;
  onAction: (action: WhiteboardAction) => void;
  onUndo: (actionId: string) => void;
  onClear: () => void;
  onSaveToDataBank: (file: File) => Promise<void>;
  onNotify: (msg: string) => void;
}

const SWATCHES = ['#22d3ee', '#3b82f6', '#34d399', '#f59e0b', '#f43f5e', '#f8fafc', '#0f172a'];
const CANVAS_W = 1000;
const CANVAS_H = 560;

function drawAction(ctx: CanvasRenderingContext2D, action: WhiteboardAction) {
  if (action.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = action.tool === 'eraser' ? '#0f172a' : action.color;
  ctx.fillStyle = action.color;
  ctx.lineWidth = action.tool === 'eraser' ? action.size * 3.5 : action.size;

  const p0 = action.points[0];
  const pLast = action.points[action.points.length - 1];

  if (action.tool === 'pen' || action.tool === 'eraser') {
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    if (action.points.length === 1) {
      ctx.lineTo(p0.x + 0.5, p0.y + 0.5);
    } else {
      for (let i = 1; i < action.points.length; i += 1) {
        ctx.lineTo(action.points[i].x, action.points[i].y);
      }
    }
    ctx.stroke();
  } else if (action.tool === 'line') {
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(pLast.x, pLast.y);
    ctx.stroke();
  } else if (action.tool === 'rect') {
    ctx.strokeRect(p0.x, p0.y, pLast.x - p0.x, pLast.y - p0.y);
  } else if (action.tool === 'circle') {
    const rx = Math.abs(pLast.x - p0.x) / 2;
    const ry = Math.abs(pLast.y - p0.y) / 2;
    const cx = (p0.x + pLast.x) / 2;
    const cy = (p0.y + pLast.y) / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (action.tool === 'text' && action.text) {
    ctx.font = `700 ${Math.max(16, action.size * 5)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(action.text, p0.x, p0.y);
  }

  ctx.restore();
}

export const WhiteboardView: React.FC<WhiteboardViewProps> = ({
  selfPeerId,
  selfName,
  actions,
  connectedCount,
  onAction,
  onUndo,
  onClear,
  onSaveToDataBank,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<WhiteboardTool>('pen');
  const [color, setColor] = useState<string>('#22d3ee');
  const [size, setSize] = useState<number>(4);
  const [textDraft, setTextDraft] = useState<string>('');
  const [draftAction, setDraftAction] = useState<WhiteboardAction | null>(null);
  const [redoStack, setRedoStack] = useState<WhiteboardAction[]>([]);
  const drawingRef = useRef(false);

  const redraw = useCallback(
    (preview: WhiteboardAction | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle drafting grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= CANVAS_W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_H);
        ctx.stroke();
      }
      for (let y = 0; y <= CANVAS_H; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_W, y);
        ctx.stroke();
      }

      for (const act of actions) {
        drawAction(ctx, act);
      }
      if (preview) {
        drawAction(ctx, preview);
      }
    },
    [actions],
  );

  useEffect(() => {
    redraw(draftAction);
  }, [redraw, draftAction]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return {x: 0, y: 0};
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCoords(e);

    if (tool === 'text') {
      const label = textDraft.trim();
      if (!label) {
        onNotify('Type text in the box first, then tap the canvas.');
        return;
      }
      const action: WhiteboardAction = {
        id: `wb-${crypto.randomUUID()}`,
        tool: 'text',
        color,
        size,
        points: [pt],
        text: label.slice(0, 80),
        authorId: selfPeerId,
        authorName: selfName,
        createdAt: Date.now(),
      };
      setRedoStack([]);
      onAction(action);
      return;
    }

    drawingRef.current = true;
    setDraftAction({
      id: `wb-${crypto.randomUUID()}`,
      tool,
      color,
      size,
      points: [pt],
      authorId: selfPeerId,
      authorName: selfName,
      createdAt: Date.now(),
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !draftAction) return;
    const pt = getCoords(e);
    if (draftAction.tool === 'pen' || draftAction.tool === 'eraser') {
      // Keep stroke compact for WebSocket sync
      if (draftAction.points.length >= 220) return;
      setDraftAction({...draftAction, points: [...draftAction.points, pt]});
    } else {
      setDraftAction({...draftAction, points: [draftAction.points[0], pt]});
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !draftAction) return;
    drawingRef.current = false;
    setRedoStack([]);
    onAction(draftAction);
    setDraftAction(null);
  };

  const handleUndo = () => {
    if (actions.length === 0) return;
    const last = actions[actions.length - 1];
    setRedoStack((prev) => [last, ...prev]);
    onUndo(last.id);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    setRedoStack(rest);
    onAction(next);
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `whiteboard-${Date.now()}.png`, {type: 'image/png'});
      await onSaveToDataBank(file);
      onNotify('Whiteboard saved to your encrypted DataBank.');
    }, 'image/png');
  };

  const tools: {id: WhiteboardTool; label: string; icon: React.ReactNode}[] = [
    {id: 'pen', label: 'Pen', icon: <PenTool className="w-4 h-4" />},
    {id: 'eraser', label: 'Eraser', icon: <Eraser className="w-4 h-4" />},
    {id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" />},
    {id: 'rect', label: 'Box', icon: <Square className="w-4 h-4" />},
    {id: 'circle', label: 'Circle', icon: <Circle className="w-4 h-4" />},
    {id: 'text', label: 'Text', icon: <Type className="w-4 h-4" />},
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <PenTool className="w-5 h-5 text-cyan-600 dark:text-[#32D9FF]" />
            NetBank Whiteboard
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Collaborate live on a shared canvas. Every stroke syncs with your room and saves offline to DataBank.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#151923] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300">
          <Users className="w-3.5 h-3.5 text-cyan-500" />
          {connectedCount + 1} participant{connectedCount === 0 ? '' : 's'}
        </div>
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl p-3 bg-white dark:bg-[#151923]/75 border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                tool === t.id
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.icon}
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            {SWATCHES.map((s) => (
              <button
                key={s}
                type="button"
                aria-label={`Color ${s}`}
                onClick={() => setColor(s)}
                className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                  color === s ? 'scale-110 border-cyan-400' : 'border-slate-300 dark:border-slate-600'
                }`}
                style={{backgroundColor: s}}
              />
            ))}
          </div>

          <input
            type="range"
            min={2}
            max={14}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            aria-label="Brush size"
            className="w-20 accent-cyan-500 cursor-pointer"
          />

          <button
            type="button"
            onClick={handleUndo}
            disabled={actions.length === 0}
            aria-label="Undo"
            className="p-2 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label="Redo"
            className="p-2 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setRedoStack([]);
              onClear();
            }}
            aria-label="Clear board"
            className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-[#FF174F] to-[#C60035] text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" /> Save PNG
          </button>
        </div>
      </div>

      {tool === 'text' && (
        <input
          type="text"
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          placeholder="Type text here, then tap the board to place it..."
          maxLength={80}
          className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#151923] border border-cyan-400/50 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
        />
      )}

      {/* Canvas */}
      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-cyan-500/25 bg-slate-950 shadow-xl touch-none">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-auto block cursor-crosshair"
        />
      </div>
    </div>
  );
};

import React, {useEffect, useRef, useState} from 'react';
import {Camera, CheckCircle2, MapPin, QrCode, Shield, Upload, X} from 'lucide-react';
import type {CampusBuilding, CampusQRMarker} from '../../campus/campusTypes';
import {
  buildCampusQrPayload,
  decodeQrFromFile,
  decodeQrFromImageData,
  generateMarkerQrDataUrl,
  resolveCampusQrPayload,
} from '../../campus/campusQr';

interface CampusQRPanelProps {
  buildings: CampusBuilding[];
  markers: CampusQRMarker[];
  activeMarker: CampusQRMarker | null;
  isAdmin: boolean;
  onSetActiveMarker: (marker: CampusQRMarker) => void;
  onRegisterMarker: (marker: CampusQRMarker) => void;
  onNavigateFromHere: () => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const CampusQRPanel: React.FC<CampusQRPanelProps> = ({
  buildings,
  markers,
  activeMarker,
  isAdmin,
  onSetActiveMarker,
  onRegisterMarker,
  onNavigateFromHere,
  onToast,
  onClose,
}) => {
  const [tab, setTab] = useState<'scan' | 'markers' | 'register'>('scan');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);
  const [qrPreviewLabel, setQrPreviewLabel] = useState<string>('');

  // Admin marker creation fields
  const [newLabel, setNewLabel] = useState('');
  const [newBuildingId, setNewBuildingId] = useState(buildings[0]?.id || 'main-gate');
  const [newFloorId, setNewFloorId] = useState('ground');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleDecodedText = (raw: string) => {
    const res = resolveCampusQrPayload(raw, markers);
    if (!res.ok) {
      setScanError(res.error);
      return;
    }
    setScanError(null);
    stopCamera();
    onSetActiveMarker(res.marker);
    onToast(`YOU ARE HERE: ${res.marker.label}`);
  };

  const startCameraScan = async () => {
    setCameraError(null);
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is unavailable on this browser. Upload a QR image or enter a marker code below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'environment'},
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      scanTimerRef.current = window.setInterval(() => {
        const video = videoRef.current;
        if (!video || !ctx || video.readyState < 2) return;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const text = decodeQrFromImageData(imgData);
        if (text) {
          handleDecodedText(text);
        }
      }, 450);
    } catch {
      setCameraError('Camera permission denied. Upload a QR image or choose a registered location code.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    const decoded = await decodeQrFromFile(file);
    if (!decoded) {
      setScanError('Could not detect a readable QR code in this image.');
      return;
    }
    handleDecodedText(decoded);
  };

  const handlePreviewMarker = async (m: CampusQRMarker) => {
    const url = await generateMarkerQrDataUrl(m.code);
    setQrPreviewUrl(url);
    setQrPreviewLabel(m.label);
  };

  const handleCreateOfficialMarker = () => {
    if (!isAdmin) {
      onToast('Only authorized administrators can register official QR markers.');
      return;
    }
    const b = buildings.find((item) => item.id === newBuildingId);
    if (!b || !newLabel.trim()) {
      onToast('Select a building and enter a location label.');
      return;
    }
    const floor = b.floors.find((f) => f.id === newFloorId);
    const markerId = `qr-${Date.now().toString(36)}`;
    const floorId = floor ? floor.id : 'ground';
    const marker: CampusQRMarker = {
      id: markerId,
      code: buildCampusQrPayload(markerId, b.id, floorId),
      label: newLabel.trim(),
      buildingId: b.id,
      floorId,
      floorLabel: floor ? floor.label : 'Outdoor Ground Level',
      nodeId: floor ? `${floor.id}-corridor` : b.entranceNodeId,
      localX: 0,
      localZ: 0,
      createdBy: 'Authorized Campus Admin',
      verified: true,
      createdAt: Date.now(),
      verificationStatus: 'verified_geo',
    };
    onRegisterMarker(marker);
    setNewLabel('');
    onToast(`Registered official QR marker: ${marker.label}`);
    void handlePreviewMarker(marker);
  };

  const selectedBuilding = buildings.find((b) => b.id === newBuildingId);

  return (
    <div className="rounded-2xl border border-white/15 bg-[#090b10]/96 p-4 text-slate-100 shadow-2xl max-h-[70vh] overflow-y-auto scrollbar-thin">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[#32D9FF]" />
          <h3 className="font-display text-sm font-semibold text-white">QR Indoor Positioning</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
        >
          Close
        </button>
      </div>

      {/* Current registered position */}
      {activeMarker && (
        <div className="mt-3 rounded-xl border border-[#32D9FF]/35 bg-[#32D9FF]/10 p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#32D9FF] flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              YOU ARE HERE
            </p>
            <p className="text-sm font-semibold text-white truncate mt-0.5">{activeMarker.label}</p>
            <p className="text-xs text-slate-300">
              {buildings.find((b) => b.id === activeMarker.buildingId)?.shortName || activeMarker.buildingId}
              <span aria-hidden="true"> · </span>
              {activeMarker.floorLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateFromHere}
            className="shrink-0 rounded-lg bg-[#FF174F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#ff2f62] whitespace-nowrap cursor-pointer"
          >
            Route from here
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-3 flex items-center gap-1 rounded-lg bg-white/5 p-1">
        {([
          ['scan', 'Scan QR'],
          ['markers', 'Markers'],
          ['register', 'Admin Register'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (id !== 'scan') stopCamera();
              setTab(id);
            }}
            className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === id ? 'bg-[#1d2330] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'scan' && (
        <div className="mt-3 space-y-3">
          {cameraActive ? (
            <div className="relative overflow-hidden rounded-xl border border-[#32D9FF]/40 bg-black">
              <video ref={videoRef} playsInline muted className="w-full h-44 object-cover" />
              <button
                type="button"
                onClick={stopCamera}
                className="absolute top-2 right-2 rounded-lg bg-black/80 px-2 py-1 text-xs text-white flex items-center gap-1 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Stop
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void startCameraScan()}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#32D9FF] px-3 py-2.5 text-xs font-semibold text-[#050609] hover:bg-[#5ce2ff] cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                Scan with Camera
              </button>
              <label className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer">
                <Upload className="h-4 w-4" />
                Upload QR Image
                <input type="file" accept="image/*" onChange={(e) => void handleFileUpload(e)} className="hidden" />
              </label>
            </div>
          )}

          {cameraError && <p className="text-xs text-amber-300">{cameraError}</p>}
          {scanError && <p className="text-xs text-rose-400">{scanError}</p>}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or paste OBX-NIU-QR:v1|... code"
              className="flex-1 rounded-lg border border-white/15 bg-[#050609] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#32D9FF] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleDecodedText(manualCode)}
              className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              Verify
            </button>
          </div>
          <p className="text-xs text-slate-400">
            Standard GPS cannot detect indoor floor or classroom numbers. Scan a registered campus QR marker for exact starting position.
          </p>
        </div>
      )}

      {tab === 'markers' && (
        <div className="mt-3 space-y-2">
          {markers.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{m.label}</p>
                <p className="text-[11px] text-slate-400">
                  {m.floorLabel} · {m.verified ? 'Verified' : 'Template'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onSetActiveMarker(m);
                    onToast(`Set position: ${m.label}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#32D9FF]/15 px-2 py-1 text-[11px] font-medium text-[#32D9FF] hover:bg-[#32D9FF]/25 cursor-pointer"
                >
                  <MapPin className="h-3 w-3" />
                  Set Here
                </button>
                <button
                  type="button"
                  onClick={() => void handlePreviewMarker(m)}
                  className="rounded-lg border border-white/15 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  QR
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'register' && (
        <div className="mt-3 space-y-3">
          {!isAdmin ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
              <Shield className="h-4 w-4 shrink-0 mt-0.5" />
              <p>
                Official QR marker creation is restricted to authorized campus administrators to prevent spoofing. Enable Admin Editor mode in the Admin tab if you are authorized to manage this local prototype.
              </p>
            </div>
          ) : (
            <>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Marker label (e.g. SET Block Main Entrance Desk)"
                className="w-full rounded-lg border border-white/15 bg-[#050609] px-3 py-2 text-xs text-white focus:border-[#32D9FF] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newBuildingId}
                  onChange={(e) => {
                    setNewBuildingId(e.target.value);
                    const b = buildings.find((item) => item.id === e.target.value);
                    setNewFloorId(b?.floors[0]?.id || 'ground');
                  }}
                  className="rounded-lg border border-white/15 bg-[#050609] px-2.5 py-2 text-xs text-white focus:outline-none"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>{b.shortName}</option>
                  ))}
                </select>
                <select
                  value={newFloorId}
                  onChange={(e) => setNewFloorId(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[#050609] px-2.5 py-2 text-xs text-white focus:outline-none"
                >
                  <option value="ground">Outdoor Ground</option>
                  {selectedBuilding?.floors.map((f) => (
                    <option key={f.id} value={f.id}>{f.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleCreateOfficialMarker}
                className="w-full rounded-xl bg-[#FF174F] py-2 text-xs font-semibold text-white hover:bg-[#ff2f62] cursor-pointer"
              >
                Register &amp; Generate Official QR
              </button>
            </>
          )}
        </div>
      )}

      {qrPreviewUrl && (
        <div className="mt-4 flex flex-col items-center rounded-xl border border-white/15 bg-[#050609] p-3">
          <img src={qrPreviewUrl} alt={`QR code for ${qrPreviewLabel}`} className="h-40 w-40 rounded-lg bg-white p-1" />
          <p className="mt-2 text-xs font-medium text-white">{qrPreviewLabel}</p>
          <a
            href={qrPreviewUrl}
            download={`${qrPreviewLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`}
            className="mt-2 rounded-lg border border-[#32D9FF]/50 px-3 py-1 text-xs text-[#32D9FF] hover:bg-[#32D9FF]/10"
          >
            Download QR PNG
          </a>
        </div>
      )}
    </div>
  );
};

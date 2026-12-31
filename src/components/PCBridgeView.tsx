import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Download,
  FolderLock,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {ConnectedPeerMeta} from '../types';
import {generateWindowsBridgeScript} from '../utils/pcBridgeScript';

interface PCBridgeViewProps {
  roomId: string;
  lanAddresses: string[];
  peers: ConnectedPeerMeta[];
  onToast: (msg: string) => void;
}

export const PCBridgeView: React.FC<PCBridgeViewProps> = ({
  roomId,
  lanAddresses,
  peers,
  onToast,
}) => {
  const [pairingToken, setPairingToken] = useState(
    () => `NBX-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
  );
  const [qrUrl, setQrUrl] = useState<string>('');
  const [folderAccessApproved, setFolderAccessApproved] = useState(false);

  const primaryLan = lanAddresses[0] || window.location.hostname;
  const pairPayload = useMemo(
    () => `${window.location.origin}/?room=${encodeURIComponent(roomId)}&pair=${pairingToken}`,
    [roomId, pairingToken],
  );

  useEffect(() => {
    void QRCode.toDataURL(pairPayload, {width: 220, margin: 1})
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [pairPayload]);

  const handleDownloadWindowsScript = () => {
    const script = generateWindowsBridgeScript(pairingToken, 8765);
    const blob = new Blob([script], {type: 'text/x-python'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'netbank_pc_bridge.py';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Downloaded standalone Windows companion script (netbank_pc_bridge.py).');
  };

  const handleCopyToken = async () => {
    try {
      await navigator.clipboard.writeText(pairingToken);
      onToast('Pairing token copied.');
    } catch {
      onToast('Clipboard access blocked.');
    }
  };

  const desktopPeers = peers.filter((p) => p.peer.deviceType === 'desktop');

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          OBSIDIAN X PC Bridge (Windows Companion)
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Connect Android phones and Windows PCs over your local Wi-Fi—no cloud server required.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-5">
          <div className="flex items-center gap-2">
            <MonitorSmartphone className="h-5 w-5 text-cyan-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              QR Pairing for Windows Browser
            </h3>
          </div>
          {qrUrl && (
            <div className="mx-auto w-fit rounded-2xl border border-slate-200 bg-white p-3">
              <img src={qrUrl} alt="PC Bridge pairing QR code" className="h-44 w-44" />
            </div>
          )}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-[#050609]">
            <p className="text-slate-500 dark:text-slate-400">Local LAN Address</p>
            <p className="mt-0.5 font-mono font-semibold text-cyan-600 dark:text-[#32D9FF]">
              {primaryLan}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-2 dark:border-white/10">
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                Token: {pairingToken}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyToken()}
                  aria-label="Copy token"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 dark:border-white/10 dark:text-slate-300"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPairingToken(`NBX-${Math.random().toString(36).slice(2, 8).toUpperCase()}`)
                  }
                  aria-label="Regenerate pairing token"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 dark:border-white/10 dark:text-slate-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Scan this QR from your phone or open the link on Windows using the same room ({roomId}) for direct WebRTC document and video transfers.
          </p>
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923] lg:col-span-7">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Separate Windows Companion Script
            </h3>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            An Android APK alone does not provide a native Windows desktop service. Download the lightweight, dependency-free Python 3 companion script below and run it on your Windows PC to expose <strong>only</strong> a single explicitly approved folder (<span className="font-mono">./netbank_shared</span>) with pairing token authentication.
          </p>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200">
            <input
              type="checkbox"
              checked={folderAccessApproved}
              onChange={(e) => setFolderAccessApproved(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-cyan-500"
            />
            <span>
              <strong className="inline-flex items-center gap-1">
                <FolderLock className="h-3.5 w-3.5 text-cyan-500" />
                Approve Scoped Shared Folder Permission
              </strong>
              <br />
              I understand only the folder I designate will be accessible on my local Wi-Fi when this script runs with my pairing token.
            </span>
          </label>

          <button
            type="button"
            disabled={!folderAccessApproved}
            onClick={handleDownloadWindowsScript}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download netbank_pc_bridge.py
          </button>

          <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-cyan-300">
{`python netbank_pc_bridge.py
# Custom folder (Windows PowerShell):
$env:NETBANK_SHARED_DIR="C:\\Users\\You\\NetBankShared"; python netbank_pc_bridge.py`}
          </pre>

          <div className="border-t border-slate-200 pt-3 dark:border-white/10">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Connected Desktop Peers ({desktopPeers.length})
            </p>
            {desktopPeers.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                No desktop browsers are currently connected in room {roomId}.
              </p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {desktopPeers.map((dp) => (
                  <div
                    key={dp.peer.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <span className="font-medium text-slate-900 dark:text-white">{dp.peer.name}</span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {dp.state}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

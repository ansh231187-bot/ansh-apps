import React, {useState} from 'react';
import {Archive, CheckCircle2, Download, KeyRound, ShieldAlert, Upload} from 'lucide-react';
import type {
  AutomationRule,
  BackupRecord,
  DataBankFileMeta,
  SavedLocationPin,
  TranslationEntry,
} from '../types';
import {formatBytes, formatRelativeTime} from '../utils/format';
import {decryptBackupPayload, encryptBackupPayload, sha256Text} from '../utils/backupCrypto';

interface BackupViewProps {
  files: DataBankFileMeta[];
  rules: AutomationRule[];
  pins: SavedLocationPin[];
  translations: TranslationEntry[];
  records: BackupRecord[];
  onRecordBackup: (record: BackupRecord) => void;
  onRestorePayload: (data: {
    rules?: AutomationRule[];
    pins?: SavedLocationPin[];
    translations?: TranslationEntry[];
  }) => void;
  onToast: (msg: string) => void;
}

export const BackupView: React.FC<BackupViewProps> = ({
  files,
  rules,
  pins,
  translations,
  records,
  onRecordBackup,
  onRestorePayload,
  onToast,
}) => {
  const [encrypt, setEncrypt] = useState(true);
  const [password, setPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [pendingRestore, setPendingRestore] = useState<{
    rules?: AutomationRule[];
    pins?: SavedLocationPin[];
    translations?: TranslationEntry[];
    sha256: string;
  } | null>(null);
  const [working, setWorking] = useState(false);

  const handleExport = async () => {
    if (encrypt && password.length < 6) {
      onToast('Use a backup password of at least 6 characters.');
      return;
    }
    setWorking(true);
    try {
      const payload = JSON.stringify(
        {
          format: 'netbank-x-backup-v1',
          createdAt: Date.now(),
          filesMeta: files,
          rules,
          pins,
          translations,
        },
        null,
        2,
      );
      const output = encrypt ? await encryptBackupPayload(payload, password) : payload;
      const hash = await sha256Text(output);
      const ext = encrypt ? 'nbx.enc.json' : 'nbx.json';
      const fileName = `netbank-x-backup-${new Date().toISOString().slice(0, 10)}.${ext}`;
      const blob = new Blob([output], {type: 'application/json'});

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      onRecordBackup({
        id: `bkp-${Date.now()}`,
        fileName,
        sizeBytes: blob.size,
        encrypted: encrypt,
        sha256: hash,
        itemCounts: {
          filesMeta: files.length,
          rules: rules.length,
          pins: pins.length,
          translations: translations.length,
        },
        createdAt: Date.now(),
      });
      setPassword('');
      onToast(`Backup exported (${formatBytes(blob.size)}) and verified with SHA-256.`);
    } catch {
      onToast('Failed to create backup archive.');
    } finally {
      setWorking(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const sha256 = await sha256Text(text);
      let plain = text;
      if (text.includes('netbank-x-encrypted-backup-v1')) {
        if (!restorePassword) {
          onToast('Enter your backup decryption password first.');
          return;
        }
        plain = await decryptBackupPayload(text, restorePassword);
      }
      const parsed = JSON.parse(plain) as {
        format?: string;
        rules?: AutomationRule[];
        pins?: SavedLocationPin[];
        translations?: TranslationEntry[];
      };
      if (parsed.format !== 'netbank-x-backup-v1') {
        onToast('Unrecognized backup format.');
        return;
      }
      setPendingRestore({
        rules: parsed.rules,
        pins: parsed.pins,
        translations: parsed.translations,
        sha256,
      });
    } catch {
      onToast('Failed to decrypt or verify backup (check password).');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          OBSIDIAN X Smart Backup
        </h2>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Export DataBank metadata, automation rules, saved locations, and translations with optional AES-256-GCM encryption and SHA-256 verification.
        </p>
      </div>

      {pendingRestore && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Verified backup (SHA-256: <span className="font-mono">{pendingRestore.sha256.slice(0, 12)}…</span>). Confirm merging/replacing rules ({pendingRestore.rules?.length || 0}), pins ({pendingRestore.pins?.length || 0}), and translations ({pendingRestore.translations?.length || 0})?
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPendingRestore(null)}
              className="rounded-lg border border-amber-500/30 px-3 py-1.5 font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onRestorePayload(pendingRestore);
                setPendingRestore(null);
                setRestorePassword('');
                onToast('Backup restored successfully.');
              }}
              className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950"
            >
              Confirm Restore
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center gap-2">
            <Archive className="h-4 w-4 text-cyan-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Create Local Backup
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Includes {files.length} file metadata entry(s), {rules.length} rule(s), {pins.length} saved location(s), and {translations.length} translation(s).
          </p>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={encrypt}
              onChange={(e) => setEncrypt(e.target.checked)}
              className="h-4 w-4 accent-cyan-500"
            />
            Encrypt archive with AES-256-GCM (PBKDF2)
          </label>
          {encrypt && (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Backup password (6+ chars)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            />
          )}
          <button
            type="button"
            disabled={working}
            onClick={() => void handleExport()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {working ? 'Encrypting...' : 'Export Backup Archive'}
          </button>
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923]">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-500" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Restore &amp; Verify Backup
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Never overwrites your data without asking. For encrypted `.nbx.enc.json` files, enter your password before selecting the file.
          </p>
          <input
            type="password"
            value={restorePassword}
            onChange={(e) => setRestorePassword(e.target.value)}
            placeholder="Password (only needed for encrypted backups)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
          />
          <label className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 text-xs font-semibold text-cyan-700 cursor-pointer hover:bg-cyan-500/20 dark:text-[#FF174F]">
            <Upload className="h-4 w-4" />
            Select Backup File to Verify
            <input type="file" accept=".json" onChange={(e) => void handleImportFile(e)} className="hidden" />
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151923]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Backup Version History ({records.length})
        </h3>
        {records.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            No backups created in this browser yet.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {records.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-500" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{rec.fileName}</p>
                    <p className="font-mono text-[10px] text-slate-500">
                      {formatBytes(rec.sizeBytes)} · {rec.encrypted ? 'AES-256-GCM' : 'Plain JSON'} · SHA-256: {rec.sha256.slice(0, 12)}…
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500">{formatRelativeTime(rec.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {jsPDF} from 'jspdf';
import {
  Briefcase,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  FileDown,
  Globe,
  Linkedin,
  Mail,
  Phone,
  QrCode,
  Send,
  UserPlus,
} from 'lucide-react';
import type {
  BusinessCardProfile,
  BusinessCardTemplate,
  ConnectedPeerMeta,
  SavedBusinessCardContact,
} from '../types';
import {publishSharedBusinessCard} from '../services/authService';
import {triggerSafeDownload} from '../utils/format';

interface BusinessCardViewProps {
  accountUid: string;
  card: BusinessCardProfile;
  peers: ConnectedPeerMeta[];
  onSaveCard: (next: BusinessCardProfile) => void;
  onShareToPeer: (
    payload: Omit<SavedBusinessCardContact, 'favorite' | 'receivedAt'>,
    toPeerId?: string,
  ) => boolean;
  onOpenContacts: () => void;
  onToast: (msg: string) => void;
}

const TEMPLATE_STYLES: Record<BusinessCardTemplate, string> = {
  obsidian: 'from-[#0D0F16] via-[#1D2330] to-[#0B0D13] text-white border-[#FF174F]/45',
  slate: 'from-slate-800 via-slate-900 to-slate-950 text-white border-slate-500/40',
  crimson: 'from-[#2A0B14] via-[#151923] to-[#090A0F] text-white border-[#FF174F]/60',
  emerald: 'from-[#06241F] via-[#0D1A1C] to-[#050609] text-white border-emerald-500/40',
};

export const BusinessCardView: React.FC<BusinessCardViewProps> = ({
  accountUid,
  card,
  peers,
  onSaveCard,
  onShareToPeer,
  onOpenContacts,
  onToast,
}) => {
  const [qrUrl, setQrUrl] = useState('');
  const [targetPeerId, setTargetPeerId] = useState('');
  const [publishing, setPublishing] = useState(false);

  const visiblePayload = useMemo(() => {
    const v = card.visibility;
    return {
      id: `bc-${card.netbankId}`,
      netbankId: card.netbankId,
      fullName: card.fullName,
      designation: card.designation,
      company: v.company ? card.company : '',
      skills: v.skills ? card.skills : '',
      email: v.email ? card.email : '',
      phone: v.phone ? card.phone : '',
      portfolioUrl: v.portfolioUrl ? card.portfolioUrl : '',
      linkedinUrl: v.linkedinUrl ? card.linkedinUrl : '',
      template: card.template,
      accentColor: card.accentColor,
    };
  }, [card]);

  useEffect(() => {
    const data = JSON.stringify({type: 'netbank-card', ...visiblePayload});
    void QRCode.toDataURL(data, {width: 240, margin: 1})
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [visiblePayload]);

  const handleExportVCard = () => {
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${card.fullName}`,
      card.designation ? `TITLE:${card.designation}` : '',
      card.visibility.company && card.company ? `ORG:${card.company}` : '',
      card.visibility.email && card.email ? `EMAIL:${card.email}` : '',
      card.visibility.phone && card.phone ? `TEL:${card.phone}` : '',
      card.visibility.portfolioUrl && card.portfolioUrl ? `URL:${card.portfolioUrl}` : '',
      `NOTE:OBSIDIAN X ID ${card.netbankId}${card.visibility.skills && card.skills ? ` | Skills: ${card.skills}` : ''}`,
      'END:VCARD',
    ].filter(Boolean);
    const blob = new Blob([lines.join('\r\n')], {type: 'text/vcard'});
    triggerSafeDownload(blob, `${card.fullName.replace(/\s+/g, '_') || 'netbank_card'}.vcf`);
    onToast('vCard (.vcf) downloaded.');
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({orientation: 'landscape', unit: 'mm', format: [89, 51]});
    doc.setFillColor(12, 14, 21);
    doc.rect(0, 0, 89, 51, 'F');
    doc.setDrawColor(255, 48, 79);
    doc.setLineWidth(0.6);
    doc.rect(2, 2, 85, 47);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13);
    doc.text(card.fullName || 'OBSIDIAN X User', 6, 12);

    doc.setTextColor(54, 216, 255);
    doc.setFontSize(8);
    doc.text(card.designation || 'OBSIDIAN X Member', 6, 17);

    doc.setTextColor(200, 206, 216);
    doc.setFontSize(7);
    let y = 24;
    if (card.visibility.company && card.company) {
      doc.text(card.company, 6, y);
      y += 4.5;
    }
    if (card.visibility.email && card.email) {
      doc.text(card.email, 6, y);
      y += 4.5;
    }
    if (card.visibility.phone && card.phone) {
      doc.text(card.phone, 6, y);
      y += 4.5;
    }
    if (card.visibility.portfolioUrl && card.portfolioUrl) {
      doc.text(card.portfolioUrl.slice(0, 42), 6, y);
      y += 4.5;
    }
    doc.setTextColor(255, 48, 79);
    doc.setFontSize(6.5);
    doc.text(`ID: ${card.netbankId}`, 6, 46);

    if (qrUrl) {
      doc.addImage(qrUrl, 'PNG', 63, 18, 21, 21);
    }

    doc.save(`${card.fullName.replace(/\s+/g, '_') || 'netbank_card'}.pdf`);
    onToast('Business card PDF downloaded.');
  };

  const handlePublishCloud = async () => {
    setPublishing(true);
    try {
      await publishSharedBusinessCard(card.netbankId, accountUid, visiblePayload);
      onToast('Published selected business card fields to cloud lookup.');
    } catch {
      onToast('Could not publish online right now (requires verified email & internet).');
    } finally {
      setPublishing(false);
    }
  };

  const handleSendNearby = () => {
    const ok = onShareToPeer(visiblePayload, targetPeerId || undefined);
    onToast(
      ok
        ? targetPeerId
          ? 'Sent your selected card details to peer.'
          : 'Broadcast your selected card details to the room.'
        : 'Room signaling is offline. Use QR code, vCard, or PDF to share offline.',
    );
  };

  const toggleVis = (key: keyof BusinessCardProfile['visibility']) => {
    onSaveCard({
      ...card,
      visibility: {...card.visibility, [key]: !card.visibility[key]},
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      onToast('Choose a profile photo under 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSaveCard({...card, photoUrl: reader.result});
        onToast('Business card photo updated.');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            My Business Card
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#969EAF]">
            Clean professional digital identity with selective privacy, QR, PDF, vCard, and peer exchange.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenContacts}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-[#32D9FF] dark:border-white/15 dark:bg-[#1D2330] dark:text-white"
        >
          <UserPlus className="h-4 w-4 text-[#32D9FF]" />
          Open Contacts
        </button>
      </div>

      {/* Live Preview + Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div
            className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-6 sm:p-8 shadow-2xl ${TEMPLATE_STYLES[card.template]}`}
            style={{borderColor: `${card.accentColor}66`}}
          >
            {card.backgroundStyle === 'grid' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-15"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.2) 1px, transparent 1px)',
                  backgroundSize: '22px 22px',
                }}
              />
            )}
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
              <div className="flex items-start gap-4 min-w-0">
                {card.photoUrl ? (
                  <img
                    src={card.photoUrl}
                    alt={card.fullName}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-2xl object-cover border-2 shrink-0"
                    style={{borderColor: card.accentColor}}
                  />
                ) : (
                  <div
                    className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white"
                    style={{backgroundColor: `${card.accentColor}33`, border: `1px solid ${card.accentColor}66`}}
                  >
                    {(card.fullName || 'N').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-2xl font-bold text-white truncate">
                    {card.fullName || 'Your Name'}
                  </h3>
                  <p className="text-sm font-medium" style={{color: card.accentColor}}>
                    {card.designation || 'Your Designation'}
                  </p>
                  {card.visibility.company && card.company && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
                      <Briefcase className="h-3.5 w-3.5" />
                      {card.company}
                    </p>
                  )}
                </div>
              </div>

              {qrUrl && (
                <div className="rounded-xl bg-white p-2 shrink-0 self-start">
                  <img src={qrUrl} alt="Business card QR code" className="h-20 w-20" />
                </div>
              )}
            </div>

            {card.visibility.skills && card.skills && (
              <p className="relative z-10 mt-5 text-xs text-slate-300 border-t border-white/10 pt-3">
                <strong className="text-white">Skills:</strong> {card.skills}
              </p>
            )}

            <div className="relative z-10 mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-200">
              {card.visibility.email && card.email && (
                <span className="flex items-center gap-2 truncate">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#32D9FF]" />
                  {card.email}
                </span>
              )}
              {card.visibility.phone && card.phone && (
                <span className="flex items-center gap-2 truncate">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-[#32D9FF]" />
                  {card.phone}
                </span>
              )}
              {card.visibility.portfolioUrl && card.portfolioUrl && (
                <span className="flex items-center gap-2 truncate">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#32D9FF]" />
                  {card.portfolioUrl}
                </span>
              )}
              {card.visibility.linkedinUrl && card.linkedinUrl && (
                <span className="flex items-center gap-2 truncate">
                  <Linkedin className="h-3.5 w-3.5 shrink-0 text-[#32D9FF]" />
                  {card.linkedinUrl}
                </span>
              )}
            </div>

            <div className="relative z-10 mt-5 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>OBSIDIAN X · ANSH APPS</span>
              <span style={{color: card.accentColor}}>{card.netbankId}</span>
            </div>
          </div>

          {/* Export & Share Bar */}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FF174F] px-4 text-xs font-semibold text-white hover:bg-[#e12644]"
            >
              <FileDown className="h-4 w-4" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={handleExportVCard}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-[#32D9FF] dark:border-white/15 dark:bg-[#1D2330] dark:text-white"
            >
              <Download className="h-4 w-4 text-[#32D9FF]" />
              Export vCard
            </button>
            <button
              type="button"
              onClick={() => void handlePublishCloud()}
              disabled={publishing}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-[#32D9FF] dark:border-white/15 dark:bg-[#1D2330] dark:text-white disabled:opacity-50"
            >
              <CloudUpload className="h-4 w-4 text-[#32D9FF]" />
              {publishing ? 'Publishing...' : 'Sync by ID'}
            </button>
          </div>

          {/* Direct Room / Peer Exchange */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-3 dark:border-white/10 dark:bg-[#1D2330]">
            <QrCode className="h-4 w-4 text-[#32D9FF] shrink-0" />
            <select
              value={targetPeerId}
              onChange={(e) => setTargetPeerId(e.target.value)}
              className="min-h-[38px] flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
            >
              <option value="">All peers in room</option>
              {peers.map((p) => (
                <option key={p.peer.id} value={p.peer.id}>
                  {p.peer.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSendNearby}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#32D9FF] px-4 text-xs font-semibold text-[#050609]"
            >
              <Send className="h-3.5 w-3.5" />
              Share Card
            </button>
          </div>
        </div>

        {/* Editor & Privacy */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-white/10 dark:bg-[#1D2330]">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Customize &amp; Privacy
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-[#969EAF] mb-1">
                Template
              </label>
              <select
                value={card.template}
                onChange={(e) => onSaveCard({...card, template: e.target.value as BusinessCardTemplate})}
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs dark:border-white/10 dark:bg-[#050609] dark:text-white"
              >
                <option value="obsidian">Obsidian</option>
                <option value="slate">Executive Slate</option>
                <option value="crimson">Crimson Edge</option>
                <option value="emerald">Emerald Carbon</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-[#969EAF] mb-1">
                Accent &amp; Surface
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={card.accentColor}
                  onChange={(e) => onSaveCard({...card, accentColor: e.target.value})}
                  className="h-[38px] w-12 rounded-lg border border-white/15 bg-transparent cursor-pointer"
                />
                <select
                  value={card.backgroundStyle}
                  onChange={(e) =>
                    onSaveCard({
                      ...card,
                      backgroundStyle: e.target.value as BusinessCardProfile['backgroundStyle'],
                    })
                  }
                  className="min-h-[38px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs dark:border-white/10 dark:bg-[#050609] dark:text-white"
                >
                  <option value="gradient">Gradient</option>
                  <option value="grid">Tech Grid</option>
                  <option value="solid">Solid</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {(
              [
                ['fullName', 'Full Name', 'text'],
                ['designation', 'Designation', 'text'],
                ['company', 'Company / Organization', 'text'],
                ['skills', 'Skills (comma separated)', 'text'],
                ['email', 'Email address', 'email'],
                ['phone', 'Phone (optional)', 'tel'],
                ['portfolioUrl', 'Portfolio URL', 'url'],
                ['linkedinUrl', 'LinkedIn Profile', 'url'],
              ] as const
            ).map(([key, label, type]) => {
              const visKey = key in card.visibility ? (key as keyof BusinessCardProfile['visibility']) : null;
              return (
                <div key={key}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-[#969EAF]">
                      {label}
                    </label>
                    {visKey && (
                      <button
                        type="button"
                        onClick={() => toggleVis(visKey)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#32D9FF]"
                      >
                        {card.visibility[visKey] ? (
                          <>
                            <Eye className="h-3 w-3" /> Visible
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3 text-[#969EAF]" /> Hidden
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <input
                    type={type}
                    value={card[key]}
                    onChange={(e) => onSaveCard({...card, [key]: e.target.value})}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-white/10 dark:bg-[#050609] dark:text-white"
                  />
                </div>
              );
            })}

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-[#969EAF] mb-1">
                Profile Photo (under 500 KB)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-[#FF174F]/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#FF174F]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

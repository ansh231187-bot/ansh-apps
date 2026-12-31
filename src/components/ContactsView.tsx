import React, {useMemo, useState} from 'react';
import {
  Download,
  Mail,
  Phone,
  Search,
  Star,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {SavedBusinessCardContact} from '../types';
import {fetchSharedBusinessCard} from '../services/authService';
import {formatRelativeTime, triggerSafeDownload} from '../utils/format';

interface ContactsViewProps {
  contacts: SavedBusinessCardContact[];
  onAddContact: (contact: SavedBusinessCardContact) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteContact: (id: string) => void;
  onToast: (msg: string) => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  contacts,
  onAddContact,
  onToggleFavorite,
  onDeleteContact,
  onToast,
}) => {
  const [query, setQuery] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [lookupId, setLookupId] = useState('');
  const [rawPaste, setRawPaste] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter((c) => {
      if (favOnly && !c.favorite) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        (c.company || '').toLowerCase().includes(q) ||
        (c.designation || '').toLowerCase().includes(q) ||
        c.netbankId.toLowerCase().includes(q)
      );
    });
  }, [contacts, query, favOnly]);

  const handleLookupById = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    setBusy(true);
    try {
      const data = await fetchSharedBusinessCard(lookupId.trim());
      if (!data) {
        onToast('No published business card found for that OBSIDIAN X ID.');
        return;
      }
      onAddContact({
        id: `bc-${String(data.netbankId || lookupId.trim())}`,
        netbankId: String(data.netbankId || lookupId.trim()).toUpperCase(),
        fullName: String(data.fullName || 'Contact'),
        designation: typeof data.designation === 'string' ? data.designation : undefined,
        company: typeof data.company === 'string' ? data.company : undefined,
        skills: typeof data.skills === 'string' ? data.skills : undefined,
        email: typeof data.email === 'string' ? data.email : undefined,
        phone: typeof data.phone === 'string' ? data.phone : undefined,
        portfolioUrl: typeof data.portfolioUrl === 'string' ? data.portfolioUrl : undefined,
        linkedinUrl: typeof data.linkedinUrl === 'string' ? data.linkedinUrl : undefined,
        favorite: false,
        receivedAt: Date.now(),
      });
      setLookupId('');
      onToast('Business card added to Contacts.');
    } catch {
      onToast('Lookup requires internet and a verified account.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportQrJson = () => {
    try {
      const parsed = JSON.parse(rawPaste.trim()) as Record<string, unknown>;
      if (!parsed.fullName) {
        onToast('Invalid card payload (missing fullName).');
        return;
      }
      onAddContact({
        id: String(parsed.id || `bc-${Date.now()}`),
        netbankId: String(parsed.netbankId || 'NB-LOCAL'),
        fullName: String(parsed.fullName),
        designation: typeof parsed.designation === 'string' ? parsed.designation : undefined,
        company: typeof parsed.company === 'string' ? parsed.company : undefined,
        skills: typeof parsed.skills === 'string' ? parsed.skills : undefined,
        email: typeof parsed.email === 'string' ? parsed.email : undefined,
        phone: typeof parsed.phone === 'string' ? parsed.phone : undefined,
        portfolioUrl: typeof parsed.portfolioUrl === 'string' ? parsed.portfolioUrl : undefined,
        linkedinUrl: typeof parsed.linkedinUrl === 'string' ? parsed.linkedinUrl : undefined,
        favorite: false,
        receivedAt: Date.now(),
      });
      setRawPaste('');
      onToast('Imported business card offline.');
    } catch {
      onToast('Paste valid business card QR JSON data.');
    }
  };

  const handleExportVCard = (c: SavedBusinessCardContact) => {
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${c.fullName}`,
      c.designation ? `TITLE:${c.designation}` : '',
      c.company ? `ORG:${c.company}` : '',
      c.email ? `EMAIL:${c.email}` : '',
      c.phone ? `TEL:${c.phone}` : '',
      c.portfolioUrl ? `URL:${c.portfolioUrl}` : '',
      `NOTE:OBSIDIAN X ID ${c.netbankId}`,
      'END:VCARD',
    ].filter(Boolean);
    triggerSafeDownload(
      new Blob([lines.join('\r\n')], {type: 'text/vcard'}),
      `${c.fullName.replace(/\s+/g, '_')}.vcf`,
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Contacts &amp; Exchanged Cards
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-[#969EAF]">
          Search, favourite, and export received business cards offline or online.
        </p>
      </div>

      {/* Add Card Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form
          onSubmit={(e) => void handleLookupById(e)}
          className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-white/10 dark:bg-[#1D2330]"
        >
          <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#32D9FF]" />
            Fetch Published Card by OBSIDIAN X ID
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value.toUpperCase())}
              placeholder="NB-XXXX-YYYY"
              className="min-h-[38px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs dark:border-white/10 dark:bg-[#050609] dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[38px] rounded-lg bg-[#32D9FF] px-4 text-xs font-semibold text-[#050609] disabled:opacity-50"
            >
              Fetch
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-white/10 dark:bg-[#1D2330]">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            Import Scanned QR Payload (Offline)
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={rawPaste}
              onChange={(e) => setRawPaste(e.target.value)}
              placeholder='Paste {"type":"netbank-card",...}'
              className="min-h-[38px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs dark:border-white/10 dark:bg-[#050609] dark:text-white"
            />
            <button
              type="button"
              onClick={handleImportQrJson}
              className="min-h-[38px] rounded-lg bg-[#FF174F] px-4 text-xs font-semibold text-white"
            >
              Import
            </button>
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#969EAF]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search contacts by name, company, or OBSIDIAN X ID..."
            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs dark:border-white/10 dark:bg-[#1D2330] dark:text-white"
          />
        </div>
        <button
          type="button"
          onClick={() => setFavOnly((v) => !v)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-4 text-xs font-semibold ${
            favOnly
              ? 'border-[#FF174F] bg-[#FF174F]/15 text-[#FF174F]'
              : 'border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-[#1D2330] dark:text-[#D3D8E1]'
          }`}
        >
          <Star className="h-3.5 w-3.5" />
          Favourites
        </button>
      </div>

      {/* Contact List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-white/10 dark:bg-[#1D2330]">
          <p className="text-sm font-medium text-slate-700 dark:text-[#D3D8E1]">
            No exchanged business cards yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#969EAF]">
            Share cards via My Business Card, import QR JSON offline, or fetch a published OBSIDIAN X ID.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 dark:border-white/10 dark:bg-[#1D2330]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                    {c.fullName}
                  </p>
                  <p className="text-xs text-[#32D9FF] truncate">
                    {c.designation || 'OBSIDIAN X Contact'}
                    {c.company ? ` · ${c.company}` : ''}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#969EAF]">
                    {c.netbankId} · Saved {formatRelativeTime(c.receivedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(c.id)}
                  aria-label="Toggle favourite"
                  className={`rounded-lg p-2 ${c.favorite ? 'text-amber-400' : 'text-[#969EAF] hover:text-white'}`}
                >
                  <Star className={`h-4 w-4 ${c.favorite ? 'fill-current' : ''}`} />
                </button>
              </div>

              <div className="space-y-1 text-xs text-slate-600 dark:text-[#D3D8E1]">
                {c.email && (
                  <p className="flex items-center gap-2 truncate">
                    <Mail className="h-3.5 w-3.5 text-[#32D9FF]" />
                    {c.email}
                  </p>
                )}
                {c.phone && (
                  <p className="flex items-center gap-2 truncate">
                    <Phone className="h-3.5 w-3.5 text-[#32D9FF]" />
                    {c.phone}
                  </p>
                )}
                {c.skills && <p className="text-[#969EAF]">Skills: {c.skills}</p>}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => handleExportVCard(c)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 dark:border-white/15 dark:text-[#D3D8E1]"
                >
                  <Download className="h-3.5 w-3.5" />
                  vCard
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteContact(c.id)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#FF174F]/35 px-3 text-xs font-medium text-[#FF174F]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

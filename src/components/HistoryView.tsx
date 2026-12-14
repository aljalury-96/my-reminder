import React, { useState } from 'react';
import {
  CheckCircle2,
  History,
  Phone,
  RotateCw,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import type { MessageHistory } from '../types';
import {
  FREQUENCY_LABELS,
  formatDateTimeId,
  formatPhoneDisplay,
} from '../utils/schedule';

interface HistoryViewProps {
  history: MessageHistory[];
  resendingId: string | null;
  onResend: (entry: MessageHistory) => Promise<void>;
  onDeleteEntry: (historyId: string) => Promise<void>;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  resendingId,
  onResend,
  onDeleteEntry,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'failed'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const sentCount = history.filter((h) => h.status === 'sent').length;
  const failedCount = history.filter((h) => h.status === 'failed').length;

  const filtered = history.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.message.toLowerCase().includes(q) ||
      item.targetName.toLowerCase().includes(q) ||
      item.targetIdentifier.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Proportional Left-Aligned Header + Right Filter Switcher */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1 text-left">
            <p className="text-xs font-medium text-emerald-700">Log Pengiriman Fonnte</p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Riwayat Pesan Terkirim
            </h1>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 w-full sm:w-72 shrink-0">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'sent', label: 'Terkirim' },
                { id: 'failed', label: 'Gagal' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 text-center ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Full-Width Bento Summary Row (Left-Aligned Metrics) */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs text-slate-500">Total Log</p>
            <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {history.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs text-slate-500">Terkirim</p>
            <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
              {sentCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs text-slate-500">Gagal</p>
            <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-rose-700 mt-1">
              {failedCount}
            </p>
          </div>
        </div>
      </section>

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari isi pesan, nama kontak, grup, atau nomor WhatsApp..."
          className="w-full min-h-[44px] rounded-xl border border-slate-200/80 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-6 flex items-start gap-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">Belum ada riwayat pengiriman</h2>
            <p className="text-xs text-slate-500 max-w-md leading-relaxed">
              Setiap pengingat yang dikirim melalui Fonnte oleh jadwal otomatis maupun tombol Kirim
              Sekarang akan tercatat di sini.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => {
            const isSent = entry.status === 'sent';
            const isResending = resendingId === entry.id;

            return (
              <article
                key={entry.id}
                className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      {entry.targetType === 'group' ? (
                        <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      <span className="font-semibold text-slate-900">{entry.targetName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {entry.targetType === 'number'
                          ? formatPhoneDisplay(entry.targetIdentifier)
                          : entry.targetIdentifier}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span>{formatDateTimeId(entry.sentAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{FREQUENCY_LABELS[entry.frequency]}</span>
                    </div>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
                      isSent ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {isSent ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <XCircle className="w-4 h-4" />
                    )}
                    <span>{isSent ? 'Terkirim' : 'Gagal'}</span>
                  </div>
                </div>

                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words bg-[#F7F8FA] rounded-xl p-3 border border-slate-100">
                  {entry.message}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-slate-600">{entry.detail}</p>
                    {entry.providerMessageId && (
                      <p className="font-mono text-slate-400 truncate">
                        ID Fonnte: {entry.providerMessageId}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isResending}
                      onClick={() => void onResend(entry)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-medium hover:bg-slate-200 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <RotateCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                      <span>{isResending ? 'Mengirim...' : 'Kirim Ulang'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteEntry(entry.id)}
                      aria-label="Hapus log riwayat"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

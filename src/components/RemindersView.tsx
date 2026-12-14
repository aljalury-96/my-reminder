import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUpRight,
  BellOff,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock,
  Pencil,
  Phone,
  Plus,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import type { FonnteSettings, Reminder } from '../types';
import {
  FREQUENCY_LABELS,
  formatCountdown,
  formatDateTimeId,
  formatPhoneDisplay,
  formatScheduleSummary,
} from '../utils/schedule';

interface RemindersViewProps {
  reminders: Reminder[];
  targetsCount: number;
  sentCount: number;
  userName: string;
  fonnteSettings: FonnteSettings | null;
  sendingId: string | null;
  onCreateNew: () => void;
  onEdit: (reminder: Reminder) => void;
  onToggleActive: (reminder: Reminder) => Promise<void>;
  onDelete: (reminderId: string) => Promise<void>;
  onSendNow: (reminder: Reminder) => Promise<void>;
  onOpenSettings: () => void;
}

function getGreetingAndDate(nowMs: number) {
  const date = new Date(nowMs);
  const hour = date.getHours();
  let greeting = 'Selamat Malam';
  if (hour >= 4 && hour < 11) greeting = 'Selamat Pagi';
  else if (hour >= 11 && hour < 15) greeting = 'Selamat Siang';
  else if (hour >= 15 && hour < 18) greeting = 'Selamat Sore';

  const dateText = date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const timeText = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return { greeting, dateText, timeText };
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminders,
  targetsCount,
  sentCount,
  userName,
  fonnteSettings,
  sendingId,
  onCreateNew,
  onEdit,
  onToggleActive,
  onDelete,
  onSendNow,
  onOpenSettings,
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const activeCount = reminders.filter((r) => r.isActive).length;
  const inactiveCount = reminders.length - activeCount;

  const filtered = reminders.filter((r) => {
    if (filter === 'active') return r.isActive;
    if (filter === 'inactive') return !r.isActive;
    return true;
  });

  const nextUpcoming = reminders
    .filter((r) => r.isActive && r.nextRunAt)
    .sort((a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime())[0];

  const hasFonnteToken = Boolean(fonnteSettings?.token);
  const { greeting, dateText, timeText } = getGreetingAndDate(nowMs);
  const displayGreetingName = userName.trim();

  return (
    <div className="space-y-6">
      {/* Left-Aligned Header Row with Right Primary CTA (No Duplicate Settings Button) */}
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 text-left min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <CalendarDays className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="capitalize">{dateText}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700">{timeText}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              {greeting}
              {displayGreetingName ? `, ${displayGreetingName}` : ''}
            </h1>
            <div className="text-xs text-slate-500">
              {hasFonnteToken ? (
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    Fonnte aktif
                    {fonnteSettings?.deviceNumber ? ` · ${fonnteSettings.deviceNumber}` : ''}
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-800 font-medium transition-colors"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Token Fonnte belum diatur</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 active:scale-[0.98] transition-all flex items-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Tulis Pengingat</span>
          </button>
        </div>

        {/* Clean Bento Summary Row (Left-Aligned Architectural Typography) */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs text-slate-500 truncate">Pengingat Aktif</p>
            <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {activeCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs text-slate-500 truncate">Kontak & Grup</p>
            <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {targetsCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-xs text-slate-500 truncate">Pesan Terkirim</p>
            <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
              {sentCount}
            </p>
          </div>
        </div>

        {/* Dynamic Next Scheduled Reminder Highlight Strip */}
        {nextUpcoming && (
          <div className="rounded-2xl bg-slate-900 text-white px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-sm">
            <div className="min-w-0 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-white/10 text-emerald-400 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="font-medium text-emerald-400">Jadwal terdekat</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate text-white font-medium">{nextUpcoming.targetName}</span>
                </div>
                <p className="text-xs text-slate-300 truncate mt-0.5">{nextUpcoming.message}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-200 shrink-0 pl-11 sm:pl-0">
              <span className="text-emerald-400 font-semibold">
                {formatCountdown(nextUpcoming.nextRunAt, nowMs)}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>{formatDateTimeId(nextUpcoming.nextRunAt)}</span>
            </div>
          </div>
        )}
      </motion.section>

      {/* Proportional Left-Right Toolbar & Equal-Width Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">Daftar Pengingat</h2>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 w-full sm:w-80">
          {(
            [
              { id: 'all', label: `Semua (${reminders.length})` },
              { id: 'active', label: `Aktif (${activeCount})` },
              { id: 'inactive', label: `Nonaktif (${inactiveCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 tabular-nums text-center ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Reminder Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-emerald-700 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-left">
              <h3 className="text-base font-semibold text-slate-900">
                {reminders.length === 0
                  ? 'Belum ada jadwal pengingat'
                  : 'Tidak ada pengingat pada filter ini'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                Ketik teks pengingat, tentukan hari dan jam pengiriman, lalu pilih nomor atau grup
                WhatsApp tujuan Anda.
              </p>
            </div>
          </div>
          {reminders.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-emerald-400" />
              <span>Buat Pengingat</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isSending = sendingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;
            const countdownText =
              item.isActive && item.nextRunAt ? formatCountdown(item.nextRunAt, nowMs) : '';

            return (
              <motion.article
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-2xl bg-white border p-5 space-y-4 transition-all shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
                  item.isActive
                    ? 'border-slate-200/80 hover:border-slate-300'
                    : 'border-slate-200/60 opacity-75'
                }`}
              >
                {/* Top row: Target & On/Off Switch */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      {item.targetType === 'group' ? (
                        <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      )}
                      <span className="font-semibold text-slate-900 truncate">
                        {item.targetName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums truncate text-slate-500">
                        {item.targetType === 'number'
                          ? formatPhoneDisplay(item.targetIdentifier)
                          : item.targetIdentifier}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span>{FREQUENCY_LABELS[item.frequency]}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {formatScheduleSummary({
                          frequency: item.frequency,
                          sendTime: item.sendTime,
                          sendDate: item.sendDate,
                          dayOfWeek: item.dayOfWeek,
                          dayOfMonth: item.dayOfMonth,
                        })}
                      </span>
                    </div>
                  </div>

                  {/* On/Off Toggle */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-medium text-slate-500">
                      {item.isActive ? 'On' : 'Off'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.isActive}
                      aria-label={`Ubah status pengingat ${item.targetName}`}
                      onClick={() => void onToggleActive(item)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        item.isActive ? 'bg-emerald-700' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                          item.isActive ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Message Content */}
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words bg-[#F7F8FA] rounded-xl p-3.5 border border-slate-100">
                  {item.message}
                </p>

                {/* Schedule status & live countdown */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {item.isActive ? (
                      <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    ) : (
                      <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">
                      {item.isActive && item.nextRunAt
                        ? `${countdownText} · ${formatDateTimeId(item.nextRunAt)}`
                        : 'Pengingat nonaktif'}
                    </span>
                  </div>
                  {item.lastSentAt && (
                    <span className="text-slate-400">
                      Terkirim: {formatDateTimeId(item.lastSentAt)}
                    </span>
                  )}
                </div>

                {/* Actions */}
                {isConfirmingDelete ? (
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-rose-700">
                      Hapus pengingat ini?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDelete(item.id);
                        }}
                        className="min-h-[40px] px-3 rounded-lg bg-rose-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
                      >
                        Ya, Hapus
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => void onSendNow(item)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-900 text-xs font-semibold hover:bg-slate-200 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{isSending ? 'Mengirim...' : 'Kirim Sekarang'}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Ubah</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Hapus pengingat ${item.targetName}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
};

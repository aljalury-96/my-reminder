import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Phone, Plus, RefreshCw, Users, X } from 'lucide-react';
import {
  VALIDATION_LIMITS,
  type FrequencyType,
  type Reminder,
  type TargetType,
  type WhatsAppTarget,
} from '../types';
import {
  HARI_INDONESIA,
  HARI_SINGKAT,
  computeNextRunIso,
  formatDateTimeId,
  formatPhoneDisplay,
  getTodayDateInput,
  normalizePhoneDigits,
} from '../utils/schedule';

interface ReminderModalProps {
  isOpen: boolean;
  editingReminder: Reminder | null;
  targets: WhatsAppTarget[];
  hasFonnteToken: boolean;
  onClose: () => void;
  onSave: (payload: {
    message: string;
    targetId: string;
    targetType: TargetType;
    targetName: string;
    targetIdentifier: string;
    frequency: FrequencyType;
    sendTime: string;
    sendDate: string;
    dayOfWeek: number;
    dayOfMonth: number;
    isActive: boolean;
    nextRunAt: string;
  }) => Promise<void>;
  onQuickCreateTarget: (payload: {
    type: TargetType;
    name: string;
    identifier: string;
    description: string;
    memberCount: number;
  }) => Promise<WhatsAppTarget | null>;
  onSyncFonnteGroups: () => Promise<void>;
}

const QUICK_TEMPLATES = [
  'Pengingat rapat tim dimulai 15 menit lagi.',
  'Jangan lupa minum obat dan istirahat cukup hari ini.',
  'Pengingat pembayaran tagihan bulanan sebelum jatuh tempo.',
];

export const ReminderModal: React.FC<ReminderModalProps> = ({
  isOpen,
  editingReminder,
  targets,
  hasFonnteToken,
  onClose,
  onSave,
  onQuickCreateTarget,
  onSyncFonnteGroups,
}) => {
  const [message, setMessage] = useState('');
  const [targetType, setTargetType] = useState<TargetType>('number');
  const [inputMode, setInputMode] = useState<'saved' | 'new'>('saved');
  const [selectedTargetId, setSelectedTargetId] = useState('');

  // Direct input fields (auto-saved to database when submitting reminder!)
  const [directIdentifier, setDirectIdentifier] = useState('');
  const [directName, setDirectName] = useState('');

  const [frequency, setFrequency] = useState<FrequencyType>('once');
  const [sendTime, setSendTime] = useState('08:00');
  const [sendDate, setSendDate] = useState(getTodayDateInput());
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncingGroups, setSyncingGroups] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setDirectIdentifier('');
    setDirectName('');

    if (editingReminder) {
      setMessage(editingReminder.message);
      setTargetType(editingReminder.targetType);
      setSelectedTargetId(editingReminder.targetId);
      setInputMode('saved');
      setFrequency(editingReminder.frequency);
      setSendTime(editingReminder.sendTime);
      setSendDate(editingReminder.sendDate || getTodayDateInput());
      setDayOfWeek(editingReminder.dayOfWeek);
      setDayOfMonth(editingReminder.dayOfMonth);
      setIsActive(editingReminder.isActive);
    } else {
      const now = new Date();
      const nextHour = String((now.getHours() + 1) % 24).padStart(2, '0');
      setMessage('');
      setFrequency('once');
      setSendTime(`${nextHour}:00`);
      setSendDate(getTodayDateInput());
      setDayOfWeek(now.getDay());
      setDayOfMonth(now.getDate());
      setIsActive(true);

      const numbers = targets.filter((t) => t.type === 'number');
      const groups = targets.filter((t) => t.type === 'group');
      if (numbers.length > 0) {
        setTargetType('number');
        setInputMode('saved');
        setSelectedTargetId(numbers[0].id);
      } else if (groups.length > 0) {
        setTargetType('group');
        setInputMode('saved');
        setSelectedTargetId(groups[0].id);
      } else {
        setTargetType('number');
        setInputMode('new');
        setSelectedTargetId('');
      }
    }
  }, [isOpen, editingReminder, targets]);

  if (!isOpen) return null;

  const filteredTargets = targets.filter((t) => t.type === targetType);
  const selectedTarget = filteredTargets.find((t) => t.id === selectedTargetId) || null;

  const previewNextRun = computeNextRunIso({
    frequency,
    sendTime,
    sendDate,
    dayOfWeek,
    dayOfMonth,
  });

  const handleTargetTypeSwitch = (nextType: TargetType) => {
    setTargetType(nextType);
    setDirectIdentifier('');
    setDirectName('');
    setError('');
    const matching = targets.filter((t) => t.type === nextType);
    if (matching.length > 0) {
      setInputMode('saved');
      setSelectedTargetId(matching[0].id);
    } else {
      setInputMode('new');
      setSelectedTargetId('');
    }
  };

  const handleSyncGroupsClick = async () => {
    setSyncingGroups(true);
    setError('');
    try {
      await onSyncFonnteGroups();
      setInputMode('saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil daftar grup dari Fonnte.');
    } finally {
      setSyncingGroups(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanMessage = message.trim();
    if (!cleanMessage) {
      setError('Teks pengingat wajib diisi.');
      return;
    }
    if (cleanMessage.length > VALIDATION_LIMITS.MESSAGE_MAX) {
      setError(`Teks pengingat maksimal ${VALIDATION_LIMITS.MESSAGE_MAX} karakter.`);
      return;
    }
    if (!VALIDATION_LIMITS.SEND_TIME_REGEX.test(sendTime)) {
      setError('Format jam kirim tidak valid (HH:mm).');
      return;
    }

    let resolvedTarget: WhatsAppTarget | null = selectedTarget;

    // If user typed a new number or Group ID directly, reuse if already in DB or auto-save to DB!
    if (inputMode === 'new' || !resolvedTarget) {
      const rawId = directIdentifier.trim();
      if (!rawId) {
        setError(
          targetType === 'number'
            ? 'Pilih nomor WhatsApp tersimpan atau ketik nomor WhatsApp tujuan.'
            : 'Pilih grup WhatsApp tersimpan atau ketik ID Grup WhatsApp tujuan.'
        );
        return;
      }

      const normalizedId =
        targetType === 'number'
          ? normalizePhoneDigits(rawId)
          : rawId.replace(/[^a-zA-Z0-9@._\-]/g, '');

      if (targetType === 'number' && (normalizedId.length < 8 || normalizedId.length > 20)) {
        setError('Nomor WhatsApp tidak valid (minimal 8 digit, contoh: 081234567890).');
        return;
      }
      if (targetType === 'group' && normalizedId.length < 6) {
        setError('ID Grup WhatsApp tidak valid (contoh: 120363042188910@g.us).');
        return;
      }

      // Check if this number or group ID already exists in database
      const existingMatch = targets.find(
        (t) =>
          t.type === targetType &&
          (t.identifier === normalizedId ||
            (targetType === 'number' &&
              normalizePhoneDigits(t.identifier) === normalizedId))
      );

      if (existingMatch) {
        resolvedTarget = existingMatch;
      } else {
        setSaving(true);
        const autoName =
          directName.trim() ||
          (targetType === 'number'
            ? formatPhoneDisplay(normalizedId)
            : `Grup ${normalizedId.slice(0, 12)}`);

        try {
          const created = await onQuickCreateTarget({
            type: targetType,
            name: autoName.slice(0, VALIDATION_LIMITS.TARGET_NAME_MAX),
            identifier: normalizedId.slice(0, VALIDATION_LIMITS.TARGET_IDENTIFIER_MAX),
            description:
              targetType === 'number'
                ? 'Nomor WhatsApp tersimpan otomatis'
                : 'Grup WhatsApp tersimpan otomatis',
            memberCount: targetType === 'group' ? 10 : 0,
          });
          if (!created) {
            setSaving(false);
            setError('Gagal menyimpan tujuan baru ke database.');
            return;
          }
          resolvedTarget = created;
        } catch (err) {
          setSaving(false);
          setError(err instanceof Error ? err.message : 'Gagal menyimpan tujuan baru.');
          return;
        }
      }
    }

    setSaving(true);
    try {
      await onSave({
        message: cleanMessage,
        targetId: resolvedTarget.id,
        targetType: resolvedTarget.type,
        targetName: resolvedTarget.name,
        targetIdentifier: resolvedTarget.identifier,
        frequency,
        sendTime,
        sendDate,
        dayOfWeek,
        dayOfMonth,
        isActive,
        nextRunAt: previewNextRun,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengingat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="pt-3 px-5 pb-3 border-b border-slate-200 shrink-0 bg-white">
          <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                {editingReminder ? 'Ubah Pengingat' : 'Tulis Pengingat Baru'}
              </h2>
              <p className="text-xs text-slate-500">
                Nomor atau ID grup baru otomatis tersimpan ke database pilihan.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup formulir pengingat"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* 1. Teks Pengingat */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="reminder-message" className="font-semibold text-slate-900">
                Isi Teks Pengingat
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {message.length}/{VALIDATION_LIMITS.MESSAGE_MAX}
              </span>
            </div>
            <textarea
              id="reminder-message"
              rows={3}
              maxLength={VALIDATION_LIMITS.MESSAGE_MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Contoh: Jangan lupa rapat tim pukul 14:00 WIB..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
            {!editingReminder && (
              <div className="flex flex-wrap gap-2">
                {QUICK_TEMPLATES.map((tpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setMessage(tpl)}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline py-0.5"
                  >
                    + Template {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 2. Tujuan WhatsApp (Nomor atau Grup) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">Tujuan WhatsApp</span>
              {targetType === 'group' && hasFonnteToken && (
                <button
                  type="button"
                  disabled={syncingGroups}
                  onClick={() => void handleSyncGroupsClick()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 min-h-[36px] px-2 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingGroups ? 'animate-spin' : ''}`} />
                  <span>{syncingGroups ? 'Mengambil Grup...' : 'Ambil Grup Fonnte'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => handleTargetTypeSwitch('number')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  targetType === 'number'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Phone className="w-4 h-4" />
                <span>Nomor WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => handleTargetTypeSwitch('group')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  targetType === 'group'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Grup WhatsApp</span>
              </button>
            </div>

            {/* Toggle between Saved list vs Type New (auto-saved) */}
            {filteredTargets.length > 0 && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-600">
                  {inputMode === 'saved'
                    ? `Pilih dari ${filteredTargets.length} tersimpan`
                    : targetType === 'number'
                    ? 'Ketik nomor baru (tersimpan otomatis)'
                    : 'Ketik ID grup baru (tersimpan otomatis)'}
                </span>
                <button
                  type="button"
                  onClick={() => setInputMode(inputMode === 'saved' ? 'new' : 'saved')}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 py-1 whitespace-nowrap shrink-0"
                >
                  {inputMode === 'saved' ? (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {targetType === 'number' ? 'Ketik Nomor Baru' : 'Ketik ID Grup Baru'}
                      </span>
                    </>
                  ) : (
                    <span>Pilih dari Tersimpan</span>
                  )}
                </button>
              </div>
            )}

            {inputMode === 'saved' && filteredTargets.length > 0 ? (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {filteredTargets.map((target) => {
                  const selected = target.id === selectedTargetId;
                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={() => setSelectedTargetId(target.id)}
                      className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                        selected
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {target.name}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-500 truncate">
                          {target.type === 'number'
                            ? formatPhoneDisplay(target.identifier)
                            : target.identifier}
                        </p>
                      </div>
                      {selected && (
                        <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="direct-target-id" className="text-xs font-semibold text-slate-700">
                    {targetType === 'number'
                      ? 'Nomor WhatsApp Tujuan'
                      : 'ID Grup WhatsApp Tujuan'}
                  </label>
                  <input
                    id="direct-target-id"
                    type="text"
                    maxLength={VALIDATION_LIMITS.TARGET_IDENTIFIER_MAX}
                    value={directIdentifier}
                    onChange={(e) => setDirectIdentifier(e.target.value)}
                    placeholder={
                      targetType === 'number'
                        ? 'Contoh: 081234567890 atau 6281234567890'
                        : 'Contoh: 120363042188910@g.us'
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-mono text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="direct-target-name" className="text-xs font-semibold text-slate-700">
                    {targetType === 'number'
                      ? 'Nama Kontak / Label (Opsional)'
                      : 'Nama Grup (Opsional)'}
                  </label>
                  <input
                    id="direct-target-name"
                    type="text"
                    maxLength={VALIDATION_LIMITS.TARGET_NAME_MAX}
                    value={directName}
                    onChange={(e) => setDirectName(e.target.value)}
                    placeholder={
                      targetType === 'number'
                        ? 'Contoh: Pak Budi / Nomor Pribadi'
                        : 'Contoh: Grup Tim Kerja'
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900"
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Saat pengingat disimpan, {targetType === 'number' ? 'nomor' : 'ID grup'} ini akan
                  otomatis masuk ke daftar pilihan database Anda.
                </p>
              </div>
            )}
          </div>

          {/* 3. Frekuensi Pengulangan */}
          <div className="space-y-2.5">
            <span className="text-sm font-semibold text-slate-900 block">
              Frekuensi Pengingat
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
              {(
                [
                  { id: 'once', label: 'Sekali saja' },
                  { id: 'weekly', label: 'Sepekan sekali' },
                  { id: 'monthly', label: 'Sebulan sekali' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFrequency(item.id)}
                  className={`min-h-[44px] px-2 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    frequency === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Hari / Tanggal & Jam Kirim */}
          <div className="space-y-3">
            {frequency === 'once' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="send-date" className="text-xs font-semibold text-slate-700">
                    Tanggal Kirim
                  </label>
                  <input
                    id="send-date"
                    type="date"
                    value={sendDate}
                    onChange={(e) => setSendDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="send-time" className="text-xs font-semibold text-slate-700">
                    Jam Kirim
                  </label>
                  <input
                    id="send-time"
                    type="time"
                    value={sendTime}
                    onChange={(e) => setSendTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900"
                  />
                </div>
              </div>
            )}

            {frequency === 'weekly' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 block">
                    Pilih Hari (Setiap Pekan)
                  </span>
                  <div className="grid grid-cols-7 gap-1">
                    {HARI_SINGKAT.map((shortDay, index) => (
                      <button
                        key={shortDay}
                        type="button"
                        onClick={() => setDayOfWeek(index)}
                        title={HARI_INDONESIA[index]}
                        className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                          dayOfWeek === index
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {shortDay}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="weekly-time" className="text-xs font-semibold text-slate-700">
                    Jam Kirim ({HARI_INDONESIA[dayOfWeek]})
                  </label>
                  <input
                    id="weekly-time"
                    type="time"
                    value={sendTime}
                    onChange={(e) => setSendTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900"
                  />
                </div>
              </div>
            )}

            {frequency === 'monthly' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="day-of-month" className="text-xs font-semibold text-slate-700">
                    Tanggal Setiap Bulan
                  </label>
                  <select
                    id="day-of-month"
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        Tanggal {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="monthly-time" className="text-xs font-semibold text-slate-700">
                    Jam Kirim
                  </label>
                  <input
                    id="monthly-time"
                    type="time"
                    value={sendTime}
                    onChange={(e) => setSendTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 5. Status On/Off & Ringkasan Jadwal */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">Aktifkan Pengingat</p>
              <p className="text-xs text-slate-600 truncate tabular-nums">
                Jadwal berikutnya: {formatDateTimeId(previewNextRun)}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive(!isActive)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                isActive ? 'bg-emerald-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-xs transition-transform ${
                  isActive ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="pt-1 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              {saving
                ? 'Menyimpan...'
                : editingReminder
                ? 'Simpan Perubahan'
                : 'Simpan Pengingat'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

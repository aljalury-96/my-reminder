import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  FolderKanban,
  Layers,
  Phone,
  Search,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import {
  VALIDATION_LIMITS,
  type TargetGroup,
  type TargetType,
  type WhatsAppTarget,
} from '../types';
import { formatPhoneDisplay } from '../utils/schedule';

export interface BulkDeliveryResultItem {
  targetId: string;
  targetName: string;
  targetType: TargetType;
  targetIdentifier: string;
  ok: boolean;
  detail: string;
}

interface BulkSendViewProps {
  targets: WhatsAppTarget[];
  targetGroups: TargetGroup[];
  hasFonnteToken: boolean;
  initialGroupId: string | null;
  onClearInitialGroup: () => void;
  onDispatchBatch: (payload: {
    recipients: WhatsAppTarget[];
    message: string;
    delayMs: number;
    onProgress: (completed: number, item: BulkDeliveryResultItem) => void;
  }) => Promise<BulkDeliveryResultItem[]>;
  onOpenGroupsTab: () => void;
  onOpenSettings: () => void;
}

const QUICK_BULK_TEMPLATES = [
  'Halo Bapak/Ibu, sekadar mengingatkan jadwal kegiatan kita hari ini. Terima kasih.',
  'Pengumuman penting: Mohon perhatiannya untuk informasi terbaru berikut ini.',
  'Selamat pagi, jangan lupa mengisi daftar hadir / konfirmasi kehadiran hari ini.',
];

export const BulkSendView: React.FC<BulkSendViewProps> = ({
  targets,
  targetGroups,
  hasFonnteToken,
  initialGroupId,
  onClearInitialGroup,
  onDispatchBatch,
  onOpenGroupsTab,
  onOpenSettings,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (!initialGroupId) return [];
    const grp = targetGroups.find((g) => g.id === initialGroupId);
    return grp ? grp.targetIds.filter((id) => targets.some((t) => t.id === id)) : [];
  });
  const [activeGroupId, setActiveGroupId] = useState<string | null>(initialGroupId);
  const [typeFilter, setTypeFilter] = useState<'all' | TargetType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [message, setMessage] = useState('');
  const [delaySeconds, setDelaySeconds] = useState<number>(2);
  const [sending, setSending] = useState(false);
  const [progressCount, setProgressCount] = useState(0);
  const [results, setResults] = useState<BulkDeliveryResultItem[]>([]);
  const [error, setError] = useState('');

  // Sync if user jumped from "Kirim ke Kelompok Ini" button
  React.useEffect(() => {
    if (!initialGroupId) return;
    const grp = targetGroups.find((g) => g.id === initialGroupId);
    if (grp) {
      const validIds = grp.targetIds.filter((id) => targets.some((t) => t.id === id));
      setSelectedIds(validIds);
      setActiveGroupId(grp.id);
    }
    onClearInitialGroup();
  }, [initialGroupId, targetGroups, targets, onClearInitialGroup]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const visibleTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return targets.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.identifier.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [targets, typeFilter, searchQuery]);

  const selectedTargets = useMemo(
    () => targets.filter((t) => selectedSet.has(t.id)),
    [targets, selectedSet]
  );

  const selectedNumbersCount = selectedTargets.filter((t) => t.type === 'number').length;
  const selectedGroupsCount = selectedTargets.filter((t) => t.type === 'group').length;

  const toggleTarget = (targetId: string) => {
    setActiveGroupId(null);
    setSelectedIds((prev) =>
      prev.includes(targetId) ? prev.filter((id) => id !== targetId) : [...prev, targetId]
    );
  };

  const applyTargetGroup = (group: TargetGroup) => {
    const validIds = group.targetIds.filter((id) => targets.some((t) => t.id === id));
    if (activeGroupId === group.id) {
      setActiveGroupId(null);
      setSelectedIds([]);
      return;
    }
    setActiveGroupId(group.id);
    setSelectedIds(validIds);
  };

  const handleSelectAllVisible = () => {
    setActiveGroupId(null);
    const merged = new Set(selectedIds);
    for (const item of visibleTargets) {
      merged.add(item.id);
    }
    setSelectedIds(Array.from(merged));
  };

  const handleClearSelection = () => {
    setActiveGroupId(null);
    setSelectedIds([]);
  };

  const handleSendBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!hasFonnteToken) {
      setError('Token Fonnte belum diatur. Silakan simpan Token di menu Pengaturan terlebih dahulu.');
      return;
    }
    if (selectedTargets.length === 0) {
      setError('Pilih minimal satu kontak atau grup WhatsApp tujuan.');
      return;
    }
    const cleanMessage = message.trim();
    if (!cleanMessage) {
      setError('Teks pesan wajib diisi.');
      return;
    }
    if (cleanMessage.length > VALIDATION_LIMITS.MESSAGE_MAX) {
      setError(`Teks pesan maksimal ${VALIDATION_LIMITS.MESSAGE_MAX} karakter.`);
      return;
    }

    setSending(true);
    setProgressCount(0);
    setResults([]);
    try {
      await onDispatchBatch({
        recipients: selectedTargets,
        message: cleanMessage,
        delayMs: delaySeconds * 1000,
        onProgress: (completed, item) => {
          setProgressCount(completed);
          setResults((prev) => [...prev, item]);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kendala saat mengirim pesan massal.');
    } finally {
      setSending(false);
    }
  };

  const sentSuccessCount = results.filter((r) => r.ok).length;
  const sentFailCount = results.filter((r) => !r.ok).length;

  return (
    <div className="space-y-6">
      {/* Proportional Left-Aligned Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 text-left">
          <p className="text-xs font-medium text-emerald-700">Siaran WhatsApp Multi-Tujuan</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Kirim ke Banyak Tujuan
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed max-w-xl">
            Pilih kelompok kontak/grup yang sudah Anda buat atau centang beberapa nomor pribadi dan grup WhatsApp sekaligus.
          </p>
        </div>

        <div className="shrink-0">
          {!hasFonnteToken ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Token Fonnte belum diatur</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 tabular-nums">
              <Layers className="w-4 h-4 text-emerald-700" />
              <span>
                {targets.length} tujuan · {targetGroups.length} kelompok
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Kelompok + Multi-Select Targets */}
        <section className="lg:col-span-6 rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {/* Quick Pick Kelompok */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-emerald-700" />
                <span>Pilih dari Kelompok</span>
              </h2>
              <button
                type="button"
                onClick={onOpenGroupsTab}
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline whitespace-nowrap shrink-0"
              >
                Atur Kelompok
              </button>
            </div>

            {targetGroups.length === 0 ? (
              <div className="rounded-xl bg-[#F7F8FA] border border-slate-200/70 p-3.5 text-xs text-slate-500 flex items-center justify-between gap-3">
                <span>Belum ada kelompok. Anda bisa membuat kelompok di menu Kontak & Grup.</span>
                <button
                  type="button"
                  onClick={onOpenGroupsTab}
                  className="text-xs font-semibold text-slate-900 hover:underline whitespace-nowrap shrink-0"
                >
                  Buat Kelompok
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {targetGroups.map((grp) => {
                  const isActive = activeGroupId === grp.id;
                  const memberCount = grp.targetIds.filter((id) =>
                    targets.some((t) => t.id === id)
                  ).length;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      disabled={sending}
                      onClick={() => applyTargetGroup(grp)}
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-[#F7F8FA] text-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{grp.name}</p>
                        <p
                          className={`text-[11px] tabular-nums ${
                            isActive ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {memberCount} tujuan
                        </p>
                      </div>
                      {isActive && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">
                Atau Pilih Manual ({selectedTargets.length} dipilih)
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  disabled={sending || visibleTargets.length === 0}
                  onClick={handleSelectAllVisible}
                  className="font-semibold text-emerald-700 hover:text-emerald-800 disabled:opacity-40"
                >
                  Pilih Semua
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleClearSelection}
                    className="font-medium text-slate-500 hover:text-slate-900 disabled:opacity-40"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Type Filter + Search */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
              {(
                [
                  { id: 'all', label: `Semua (${targets.length})` },
                  {
                    id: 'number',
                    label: `Nomor (${targets.filter((t) => t.type === 'number').length})`,
                  },
                  {
                    id: 'group',
                    label: `Grup (${targets.filter((t) => t.type === 'group').length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`min-h-[36px] px-2 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 tabular-nums ${
                    typeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama kontak, nomor, atau grup..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            {visibleTargets.length === 0 ? (
              <div className="rounded-xl bg-[#F7F8FA] border border-slate-200/70 p-4 text-xs text-slate-500 text-left">
                Tidak ada kontak atau grup WhatsApp yang cocok. Tambahkan tujuan di menu Kontak & Grup terlebih dahulu.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {visibleTargets.map((target) => {
                  const checked = selectedSet.has(target.id);
                  return (
                    <button
                      key={target.id}
                      type="button"
                      disabled={sending}
                      onClick={() => toggleTarget(target.id)}
                      className={`w-full min-h-[50px] px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                        checked
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200/80 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-slate-900 text-emerald-400'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {target.type === 'group' ? (
                            <Users className="w-4 h-4" />
                          ) : (
                            <Phone className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {target.name}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500 truncate">
                            {target.type === 'number'
                              ? formatPhoneDisplay(target.identifier)
                              : target.identifier}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Compose Message & Batch Dispatch */}
        <section className="lg:col-span-6 space-y-4">
          <form
            onSubmit={(e) => void handleSendBulk(e)}
            className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Tulis Pesan Siaran</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {message.length}/{VALIDATION_LIMITS.MESSAGE_MAX}
              </span>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                {error}
              </div>
            )}

            <textarea
              rows={5}
              maxLength={VALIDATION_LIMITS.MESSAGE_MAX}
              value={message}
              disabled={sending}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ketik pesan yang ingin dikirim ke banyak kontak dan grup sekaligus..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />

            <div className="flex flex-wrap gap-2">
              {QUICK_BULK_TEMPLATES.map((tpl, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={sending}
                  onClick={() => setMessage(tpl)}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline py-0.5"
                >
                  + Template {idx + 1}
                </button>
              ))}
            </div>

            {/* Jeda Pengiriman */}
            <div className="space-y-1.5">
              <label htmlFor="bulk-delay" className="text-xs font-semibold text-slate-700">
                Jeda Antar Pesan (Anti-Spam)
              </label>
              <select
                id="bulk-delay"
                value={delaySeconds}
                disabled={sending}
                onChange={(e) => setDelaySeconds(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-mono tabular-nums text-slate-900"
              >
                <option value={1}>1 detik per tujuan</option>
                <option value={2}>2 detik per tujuan (Disarankan)</option>
                <option value={3}>3 detik per tujuan</option>
                <option value={5}>5 detik per tujuan</option>
              </select>
            </div>

            {/* Summary Box */}
            <div className="rounded-xl bg-[#F7F8FA] border border-slate-200/70 p-3.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-600">Ringkasan Penerima</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {selectedNumbersCount} kontak · {selectedGroupsCount} grup
              </span>
            </div>

            <button
              type="submit"
              disabled={sending || selectedTargets.length === 0}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4 text-emerald-400" />
              <span>
                {sending
                  ? `Mengirim ${progressCount}/${selectedTargets.length}...`
                  : selectedTargets.length > 0
                  ? `Kirim ke ${selectedTargets.length} Tujuan`
                  : 'Pilih Tujuan Terlebih Dahulu'}
              </span>
            </button>
          </form>

          {/* Real-Time Delivery Results */}
          {results.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Hasil Pengiriman</h3>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  <span className="text-emerald-700 font-semibold">{sentSuccessCount} terkirim</span>
                  {sentFailCount > 0 && (
                    <>
                      <span> · </span>
                      <span className="text-rose-700 font-semibold">{sentFailCount} gagal</span>
                    </>
                  )}
                </span>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {results.map((item, idx) => (
                  <div
                    key={`${item.targetId}_${idx}`}
                    className="rounded-xl bg-[#F7F8FA] border border-slate-100 px-3 py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{item.targetName}</p>
                      <p className="text-slate-500 truncate">{item.detail}</p>
                    </div>
                    {item.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

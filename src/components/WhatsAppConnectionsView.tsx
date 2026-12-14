import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderKanban,
  Link2,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Unplug,
  Upload,
  Users,
} from 'lucide-react';
import {
  VALIDATION_LIMITS,
  type TargetGroup,
  type TargetType,
  type WhatsAppTarget,
} from '../types';
import {
  downloadWhatsAppTemplateExcel,
  parseWhatsAppExcelFile,
  type ParsedExcelTarget,
} from '../utils/excelImport';
import {
  buildWhatsAppLink,
  formatDateTimeId,
  formatPhoneDisplay,
  normalizePhoneDigits,
} from '../utils/schedule';

type ConnectionsTab = 'number' | 'group' | 'collection';

interface WhatsAppConnectionsViewProps {
  targets: WhatsAppTarget[];
  targetGroups: TargetGroup[];
  hasFonnteToken: boolean;
  initialSubTab?: ConnectionsTab | null;
  onClearInitialSubTab?: () => void;
  onAddTarget: (payload: {
    type: TargetType;
    name: string;
    identifier: string;
    description: string;
    memberCount: number;
  }) => Promise<WhatsAppTarget | null>;
  onBulkImportTargets: (rows: ParsedExcelTarget[]) => Promise<{
    addedCount: number;
    skippedDuplicateCount: number;
  }>;
  onToggleConnection: (target: WhatsAppTarget) => Promise<void>;
  onDeleteTarget: (targetId: string) => Promise<void>;
  onTestSend: (target: WhatsAppTarget) => Promise<void>;
  onSyncFonnteGroups: (refresh?: boolean) => Promise<void>;
  onSaveTargetGroup: (payload: {
    id?: string;
    name: string;
    description: string;
    targetIds: string[];
  }) => Promise<void>;
  onDeleteTargetGroup: (groupId: string) => Promise<void>;
  onOpenBulkWithGroup: (groupId: string) => void;
  testingTargetId: string | null;
}

export const WhatsAppConnectionsView: React.FC<WhatsAppConnectionsViewProps> = ({
  targets,
  targetGroups,
  hasFonnteToken,
  initialSubTab,
  onClearInitialSubTab,
  onAddTarget,
  onBulkImportTargets,
  onToggleConnection,
  onDeleteTarget,
  onTestSend,
  onSyncFonnteGroups,
  onSaveTargetGroup,
  onDeleteTargetGroup,
  onOpenBulkWithGroup,
  testingTargetId,
}) => {
  const [activeTab, setActiveTab] = useState<ConnectionsTab>(initialSubTab || 'number');
  const [searchQuery, setSearchQuery] = useState('');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [description, setDescription] = useState('');
  const [memberCount, setMemberCount] = useState('10');
  const [submitting, setSubmitting] = useState(false);
  const [syncingGroups, setSyncingGroups] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [excelFeedback, setExcelFeedback] = useState<{
    ok: boolean;
    text: string;
    warnings?: string[];
  } | null>(null);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // State for Kelompok (TargetGroup) creation & editing
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupMemberSearch, setGroupMemberSearch] = useState('');
  const [selectedGroupTargetIds, setSelectedGroupTargetIds] = useState<string[]>([]);
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!initialSubTab) return;
    setActiveTab(initialSubTab);
    onClearInitialSubTab?.();
  }, [initialSubTab, onClearInitialSubTab]);

  const numbers = targets.filter((t) => t.type === 'number');
  const groups = targets.filter((t) => t.type === 'group');
  const visibleTargets = (activeTab === 'number' ? numbers : groups).filter((t) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.identifier.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    );
  });

  const targetById = useMemo(() => {
    const map = new Map<string, WhatsAppTarget>();
    for (const t of targets) {
      map.set(t.id, t);
    }
    return map;
  }, [targets]);

  const filteredMemberCandidates = useMemo(() => {
    const q = groupMemberSearch.trim().toLowerCase();
    if (!q) return targets;
    return targets.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.identifier.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [targets, groupMemberSearch]);

  const visibleTargetGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return targetGroups;
    return targetGroups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q)
    );
  }, [targetGroups, searchQuery]);

  const handleSyncGroups = async (refresh: boolean) => {
    setSyncingGroups(true);
    setError('');
    try {
      await onSyncFonnteGroups(refresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyinkronkan grup WhatsApp.');
    } finally {
      setSyncingGroups(false);
    }
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportingExcel(true);
    setExcelFeedback(null);
    setError('');

    try {
      const parsed = await parseWhatsAppExcelFile(file);
      if (parsed.rows.length === 0) {
        setExcelFeedback({
          ok: false,
          text: 'Tidak ada baris valid yang ditemukan di file Excel tersebut.',
          warnings: parsed.invalidRows.slice(0, 5),
        });
        return;
      }

      const result = await onBulkImportTargets(parsed.rows);
      setExcelFeedback({
        ok: true,
        text: `Impor selesai: ${result.addedCount} kontak/grup baru tersimpan ke database${
          result.skippedDuplicateCount > 0
            ? `, ${result.skippedDuplicateCount} duplikat dilewati`
            : ''
        }.`,
        warnings: parsed.invalidRows.slice(0, 5),
      });
    } catch (err) {
      setExcelFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel.',
      });
    } finally {
      setImportingExcel(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'collection') return;
    setError('');

    const cleanName = name.trim();
    const rawId = identifier.trim();

    if (!cleanName || cleanName.length > VALIDATION_LIMITS.TARGET_NAME_MAX) {
      setError(
        activeTab === 'number'
          ? 'Nama kontak wajib diisi (maks 100 karakter).'
          : 'Nama grup wajib diisi (maks 100 karakter).'
      );
      return;
    }

    let finalIdentifier = rawId;
    if (activeTab === 'number') {
      const digits = normalizePhoneDigits(rawId);
      if (digits.length < 8 || digits.length > 20) {
        setError('Masukkan nomor WhatsApp yang valid (mis. 081234567890 atau 6281234567890).');
        return;
      }
      finalIdentifier = digits;
    } else {
      if (rawId.length < 6 || rawId.length > VALIDATION_LIMITS.TARGET_IDENTIFIER_MAX) {
        setError('Masukkan ID Grup WhatsApp yang valid (mis. 120363042188910@g.us).');
        return;
      }
    }

    setSubmitting(true);
    try {
      await onAddTarget({
        type: activeTab,
        name: cleanName,
        identifier: finalIdentifier,
        description: description.trim().slice(0, VALIDATION_LIMITS.TARGET_DESC_MAX),
        memberCount: activeTab === 'group' ? Math.max(1, Number(memberCount) || 1) : 0,
      });
      setName('');
      setIdentifier('');
      setDescription('');
      setMemberCount('10');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan tujuan WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleGroupMember = (targetId: string) => {
    setSelectedGroupTargetIds((prev) => {
      if (prev.includes(targetId)) {
        return prev.filter((id) => id !== targetId);
      }
      if (prev.length >= VALIDATION_LIMITS.GROUP_MAX_TARGETS) {
        setGroupError(`Maksimal ${VALIDATION_LIMITS.GROUP_MAX_TARGETS} tujuan dalam satu kelompok.`);
        return prev;
      }
      return [...prev, targetId];
    });
  };

  const startEditGroup = (group: TargetGroup) => {
    setEditingGroupId(group.id);
    setGroupName(group.name);
    setGroupDescription(group.description);
    setSelectedGroupTargetIds(group.targetIds.filter((id) => targetById.has(id)));
    setGroupError('');
  };

  const resetGroupForm = () => {
    setEditingGroupId(null);
    setGroupName('');
    setGroupDescription('');
    setSelectedGroupTargetIds([]);
    setGroupError('');
  };

  const handleGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupError('');

    const cleanName = groupName.trim();
    if (!cleanName || cleanName.length > VALIDATION_LIMITS.TARGET_NAME_MAX) {
      setGroupError('Nama kelompok wajib diisi (maks 100 karakter).');
      return;
    }

    const validIds = selectedGroupTargetIds
      .filter((id) => targetById.has(id))
      .slice(0, VALIDATION_LIMITS.GROUP_MAX_TARGETS);

    if (validIds.length === 0) {
      setGroupError('Pilih minimal satu nomor atau grup WhatsApp ke dalam kelompok.');
      return;
    }

    setSavingGroup(true);
    try {
      await onSaveTargetGroup({
        id: editingGroupId || undefined,
        name: cleanName,
        description: groupDescription.trim().slice(0, VALIDATION_LIMITS.TARGET_DESC_MAX),
        targetIds: validIds,
      });
      resetGroupForm();
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : 'Gagal menyimpan kelompok.');
    } finally {
      setSavingGroup(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Proportional Left-Aligned Header + 3-Tab Switcher */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1 text-left">
          <p className="text-xs font-medium text-emerald-700">Database Tujuan WhatsApp</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Kontak, Grup & Kelompok
          </h1>
          <p className="text-xs text-slate-500 tabular-nums">
            {numbers.length} nomor · {groups.length} grup WhatsApp · {targetGroups.length} kelompok siaran
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 w-full lg:w-[360px] shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('number');
              setError('');
            }}
            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 tabular-nums ${
              activeTab === 'number'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Nomor ({numbers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('group');
              setError('');
            }}
            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 tabular-nums ${
              activeTab === 'group'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Grup ({groups.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('collection');
              setGroupError('');
            }}
            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 tabular-nums ${
              activeTab === 'collection'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Kelompok ({targetGroups.length})</span>
          </button>
        </div>
      </section>

      {/* Excel Import & Template Card (Shown on Nomor & Grup tabs) */}
      {activeTab !== 'collection' && (
        <section className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-emerald-700 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Impor Kontak & ID Grup dari Excel
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Unduh template Excel (.xlsx) agar format kolom langsung terbaca, lalu unggah untuk
                  menyimpan banyak nomor dan ID grup ke database sekaligus.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={downloadWhatsAppTemplateExcel}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 text-emerald-700" />
                <span>Unduh Template Excel</span>
              </button>

              <button
                type="button"
                disabled={importingExcel}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>{importingExcel ? 'Mengimpor...' : 'Unggah File Excel'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleExcelFileSelected(e)}
                className="hidden"
              />
            </div>
          </div>

          {excelFeedback && (
            <div
              className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                excelFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <p className="font-semibold">{excelFeedback.text}</p>
              {excelFeedback.warnings && excelFeedback.warnings.length > 0 && (
                <ul className="list-disc list-inside text-[11px] space-y-0.5 opacity-90">
                  {excelFeedback.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {activeTab === 'collection' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Buat / Edit Kelompok */}
          <form
            onSubmit={(e) => void handleGroupSubmit(e)}
            className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900">
                  {editingGroupId ? 'Ubah Kelompok Tujuan' : 'Buat Kelompok Baru'}
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Kelompokkan beberapa kontak dan grup WhatsApp agar mudah dipilih sekaligus di menu Kirim Banyak.
                </p>
              </div>
              {editingGroupId && (
                <button
                  type="button"
                  onClick={resetGroupForm}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  Batal Edit
                </button>
              )}
            </div>

            {groupError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {groupError}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="grp-name" className="text-xs font-semibold text-slate-700">
                Nama Kelompok
              </label>
              <input
                id="grp-name"
                type="text"
                maxLength={VALIDATION_LIMITS.TARGET_NAME_MAX}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Contoh: Tim Kerja, Keluarga, atau Pelanggan"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="grp-desc" className="text-xs font-semibold text-slate-700">
                Keterangan (Opsional)
              </label>
              <input
                id="grp-desc"
                type="text"
                maxLength={VALIDATION_LIMITS.TARGET_DESC_MAX}
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
                placeholder="Catatan singkat kelompok ini..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Pilih Anggota ({selectedGroupTargetIds.length} dipilih)
                </span>
                {selectedGroupTargetIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedGroupTargetIds([])}
                    className="text-slate-500 hover:text-slate-900 font-medium"
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={groupMemberSearch}
                  onChange={(e) => setGroupMemberSearch(e.target.value)}
                  placeholder="Cari kontak atau grup..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F7F8FA] pl-9 pr-3 text-xs text-slate-900"
                />
              </div>

              {targets.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Tambahkan nomor atau grup WhatsApp terlebih dahulu sebelum membuat kelompok.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {filteredMemberCandidates.map((t) => {
                    const checked = selectedGroupTargetIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleGroupMember(t.id)}
                        className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                          checked
                            ? 'border-slate-900 bg-slate-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {t.type === 'group' ? (
                            <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          ) : (
                            <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">{t.name}</p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 truncate">
                              {t.type === 'number'
                                ? formatPhoneDisplay(t.identifier)
                                : t.identifier}
                            </p>
                          </div>
                        </div>
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 text-emerald-400" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={savingGroup}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <FolderKanban className="w-4 h-4 text-emerald-400" />
              <span>
                {savingGroup
                  ? 'Menyimpan...'
                  : editingGroupId
                  ? 'Simpan Perubahan Kelompok'
                  : 'Simpan Kelompok'}
              </span>
            </button>
          </form>

          {/* Daftar Kelompok Tersimpan */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama kelompok..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200/80 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            {visibleTargetGroups.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200/80 p-6 flex items-start gap-3.5 text-left">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <FolderKanban className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Belum ada kelompok tersimpan
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                    Buat kelompok di formulir sebelah untuk menggabungkan beberapa kontak dan grup WhatsApp agar lebih cepat saat mengirim ke banyak tujuan.
                  </p>
                </div>
              </div>
            ) : (
              visibleTargetGroups.map((group) => {
                const members = group.targetIds
                  .map((id) => targetById.get(id))
                  .filter((item): item is WhatsAppTarget => Boolean(item));
                const numCount = members.filter((m) => m.type === 'number').length;
                const grpCount = members.filter((m) => m.type === 'group').length;
                const isConfirmingDelete = confirmDeleteGroupId === group.id;

                return (
                  <div
                    key={group.id}
                    className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <FolderKanban className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {group.name}
                          </h3>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {numCount} kontak · {grpCount} grup WhatsApp
                          </p>
                          {group.description && (
                            <p className="text-xs text-slate-500 pt-0.5">{group.description}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {members.length > 0 && (
                      <p className="text-xs text-slate-600 bg-[#F7F8FA] rounded-xl px-3.5 py-2.5 border border-slate-100 leading-relaxed">
                        {members
                          .slice(0, 6)
                          .map((m) => m.name)
                          .join(' · ')}
                        {members.length > 6 ? ` · +${members.length - 6} lainnya` : ''}
                      </p>
                    )}

                    {isConfirmingDelete ? (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-rose-700">
                          Hapus kelompok ini?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGroupId(null)}
                            className="min-h-[40px] px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteGroupId(null);
                              void onDeleteTargetGroup(group.id);
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-rose-700 text-white text-xs font-medium"
                          >
                            Ya, Hapus
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenBulkWithGroup(group.id)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Send className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Kirim ke Kelompok Ini</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditGroup(group)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGroupId(group.id)}
                            aria-label={`Hapus kelompok ${group.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form tambah manual */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">
                {activeTab === 'number' ? 'Simpan Nomor Manual' : 'Simpan Grup Manual'}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {activeTab === 'number'
                  ? 'Tambahkan nomor WhatsApp baru agar langsung muncul di pilihan pengingat dan kirim banyak.'
                  : 'Tambahkan ID Grup WhatsApp secara manual atau sinkronkan langsung dari Fonnte.'}
              </p>
            </div>

            {activeTab === 'group' && hasFonnteToken && (
              <button
                type="button"
                disabled={syncingGroups}
                onClick={() => void handleSyncGroups(true)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-900 text-xs font-semibold hover:bg-slate-200 disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-4 h-4 text-emerald-700 ${syncingGroups ? 'animate-spin' : ''}`} />
                <span>{syncingGroups ? 'Mengambil Grup dari Fonnte...' : 'Ambil Grup WhatsApp dari Fonnte'}</span>
              </button>
            )}

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="wa-name" className="text-xs font-semibold text-slate-700">
                {activeTab === 'number' ? 'Nama Kontak' : 'Nama Grup WhatsApp'}
              </label>
              <input
                id="wa-name"
                type="text"
                maxLength={VALIDATION_LIMITS.TARGET_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={activeTab === 'number' ? 'Contoh: Pak Budi / Nomor Pribadi' : 'Contoh: Grup Keluarga'}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wa-identifier" className="text-xs font-semibold text-slate-700">
                {activeTab === 'number' ? 'Nomor WhatsApp' : 'ID Grup WhatsApp'}
              </label>
              <input
                id="wa-identifier"
                type="text"
                maxLength={VALIDATION_LIMITS.TARGET_IDENTIFIER_MAX}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={
                  activeTab === 'number'
                    ? 'Contoh: 081234567890 atau 6281234567890'
                    : 'Contoh: 120363042188910@g.us'
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            {activeTab === 'group' && (
              <div className="space-y-1.5">
                <label htmlFor="wa-members" className="text-xs font-semibold text-slate-700">
                  Perkiraan Jumlah Anggota
                </label>
                <input
                  id="wa-members"
                  type="number"
                  min={1}
                  max={10000}
                  value={memberCount}
                  onChange={(e) => setMemberCount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-mono tabular-nums text-slate-900"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="wa-desc" className="text-xs font-semibold text-slate-700">
                Catatan (Opsional)
              </label>
              <input
                id="wa-desc"
                type="text"
                maxLength={VALIDATION_LIMITS.TARGET_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Catatan singkat tujuan ini..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-emerald-400" />
              <span>
                {submitting
                  ? 'Menyimpan...'
                  : activeTab === 'number'
                  ? 'Simpan Nomor'
                  : 'Simpan Grup'}
              </span>
            </button>
          </form>

          {/* Daftar Nomor / Grup WhatsApp Terhubung */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'number'
                    ? 'Cari nama kontak atau nomor...'
                    : 'Cari nama grup atau ID grup...'
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200/80 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            {visibleTargets.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200/80 p-6 flex items-start gap-3.5 text-left">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  {activeTab === 'number' ? <Phone className="w-5 h-5" /> : <Users className="w-5 h-5" />}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {activeTab === 'number'
                      ? 'Belum ada Nomor WhatsApp tersimpan'
                      : 'Belum ada Grup WhatsApp tersimpan'}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                    {activeTab === 'number'
                      ? 'Impor lewat Excel, simpan lewat formulir, atau ketik langsung saat menulis pengingat.'
                      : 'Impor lewat Excel, ambil dari Fonnte, atau masukkan ID Grup secara manual.'}
                  </p>
                </div>
              </div>
            ) : (
              visibleTargets.map((target) => {
                const isTesting = testingTargetId === target.id;
                const isConfirming = confirmDeleteId === target.id;

                return (
                  <div
                    key={target.id}
                    className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-emerald-700 flex items-center justify-center shrink-0">
                          {target.type === 'number' ? (
                            <Phone className="w-5 h-5" />
                          ) : (
                            <Users className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {target.name}
                          </h3>
                          <p className="text-xs font-mono tabular-nums text-slate-600 truncate">
                            {target.type === 'number'
                              ? formatPhoneDisplay(target.identifier)
                              : target.identifier}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            {target.type === 'group' && (
                              <>
                                <span className="tabular-nums">{target.memberCount} anggota</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>Tersimpan {formatDateTimeId(target.verifiedAt)}</span>
                          </div>
                          {target.description && (
                            <p className="text-xs text-slate-500 pt-1">{target.description}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {target.isConnected ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aktif</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            <Unplug className="w-3.5 h-3.5" />
                            <span>Nonaktif</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {isConfirming ? (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-xs text-rose-700 font-medium">
                          Hapus dari database pilihan?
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
                              void onDeleteTarget(target.id);
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-rose-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isTesting}
                            onClick={() => void onTestSend(target)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 text-slate-900 text-xs font-semibold hover:bg-slate-200 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <Send className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{isTesting ? 'Mengirim...' : 'Uji Kirim Fonnte'}</span>
                          </button>

                          {target.type === 'number' && (
                            <a
                              href={buildWhatsAppLink(target.identifier)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Chat WA</span>
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void onToggleConnection(target)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>{target.isConnected ? 'Nonaktifkan' : 'Aktifkan'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(target.id)}
                            aria-label={`Hapus ${target.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

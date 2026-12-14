import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  Smartphone,
  UserPen,
  XCircle,
} from 'lucide-react';
import { VALIDATION_LIMITS, type FonnteSettings } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  userEmail: string;
  userName: string;
  settings: FonnteSettings | null;
  onSaveProfileName: (nextName: string) => Promise<void>;
  onSaveSettings: (payload: {
    token: string;
    countryCode: string;
  }) => Promise<{
    ok: boolean;
    detail: string;
  }>;
  onSignOut: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  userEmail,
  userName,
  settings,
  onSaveProfileName,
  onSaveSettings,
  onSignOut,
}) => {
  const [greetingName, setGreetingName] = useState(userName || '');
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [token, setToken] = useState('');
  const [countryCode, setCountryCode] = useState('62');
  const [showSecret, setShowSecret] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setGreetingName(userName || '');
  }, [userName]);

  useEffect(() => {
    if (!settings) return;
    setToken(settings.token);
    setCountryCode(settings.countryCode || '62');
  }, [settings]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameFeedback(null);

    const cleanName = greetingName.trim();
    if (!cleanName) {
      setNameFeedback({ ok: false, text: 'Nama sapaan tidak boleh kosong.' });
      return;
    }
    if (cleanName.length > VALIDATION_LIMITS.DISPLAY_NAME_MAX) {
      setNameFeedback({
        ok: false,
        text: `Nama sapaan maksimal ${VALIDATION_LIMITS.DISPLAY_NAME_MAX} karakter.`,
      });
      return;
    }

    setSavingName(true);
    try {
      await onSaveProfileName(cleanName);
      setNameFeedback({ ok: true, text: 'Nama sapaan halaman awal berhasil diperbarui.' });
    } catch (err) {
      setNameFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal memperbarui nama sapaan.',
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanToken = token.trim();
    const cleanCode = countryCode.replace(/[^\d]/g, '') || '62';

    if (!cleanToken) {
      setFeedback({ ok: false, text: 'Masukkan Token Perangkat Fonnte Anda.' });
      return;
    }
    if (!VALIDATION_LIMITS.COUNTRY_CODE_REGEX.test(cleanCode)) {
      setFeedback({ ok: false, text: 'Kode negara harus berupa angka (mis. 62).' });
      return;
    }

    setSaving(true);
    try {
      const result = await onSaveSettings({
        token: cleanToken.slice(0, VALIDATION_LIMITS.FONNTE_TOKEN_MAX),
        countryCode: cleanCode.slice(0, VALIDATION_LIMITS.COUNTRY_CODE_MAX),
      });
      setFeedback({ ok: result.ok, text: result.detail });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menyimpan Token Fonnte.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Proportional Left-Aligned Header + Right Status */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1 text-left">
          <p className="text-xs font-medium text-emerald-700">Integrasi & Profil Pengguna</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Pengaturan Aplikasi
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed max-w-xl">
            Atur Token Perangkat Fonnte cukup sekali saja serta ubah nama sapaan yang tampil di halaman awal.
          </p>
        </div>

        <div className="shrink-0">
          {settings?.isConnected ? (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Fonnte Terhubung
                {settings.deviceNumber ? ` · ${settings.deviceNumber}` : ''}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
              <KeyRound className="w-4 h-4 text-amber-600" />
              <span>Token Belum Diatur</span>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Form Nama Sapaan Pengguna */}
          <form
            onSubmit={(e) => void handleSaveName(e)}
            className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-emerald-700 flex items-center justify-center shrink-0">
                <UserPen className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-slate-900">Nama Sapaan Halaman Awal</h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Teks ini tampil setelah sapaan waktu di halaman Pengingat (mis. &ldquo;Selamat Pagi, {greetingName.trim() || 'Nama Anda'}&rdquo;).
                </p>
              </div>
            </div>

            {nameFeedback && (
              <div
                className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
                  nameFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {nameFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                )}
                <span>{nameFeedback.text}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="greeting-name"
                type="text"
                maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                value={greetingName}
                onChange={(e) => setGreetingName(e.target.value)}
                placeholder="Contoh: Nur atau Bapak Ahmad"
                aria-label="Nama sapaan halaman awal"
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
              <button
                type="submit"
                disabled={savingName}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4 text-emerald-400" />
                <span>{savingName ? 'Menyimpan...' : 'Simpan Nama'}</span>
              </button>
            </div>
          </form>

          {/* Form Token Fonnte */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="rounded-2xl bg-white border border-slate-200/80 p-6 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-slate-900">Token Perangkat Fonnte</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Ambil Device Token dari dashboard Fonnte pada menu Device, lalu tempel di bawah ini.
              </p>
            </div>

            {feedback && (
              <div
                className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                  feedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {feedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-700 mt-0.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="fonnte-token" className="text-xs font-semibold text-slate-700">
                  Token Fonnte
                </label>
                <button
                  type="button"
                  onClick={() => setShowSecret(!showSecret)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 flex items-center gap-1 py-1"
                >
                  {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showSecret ? 'Sembunyikan' : 'Tampilkan'}</span>
                </button>
              </div>
              <input
                id="fonnte-token"
                type={showSecret ? 'text' : 'password'}
                maxLength={VALIDATION_LIMITS.FONNTE_TOKEN_MAX}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Tempel Token Perangkat Fonnte Anda di sini"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fonnte-country" className="text-xs font-semibold text-slate-700">
                Kode Negara Default
              </label>
              <input
                id="fonnte-country"
                type="text"
                maxLength={VALIDATION_LIMITS.COUNTRY_CODE_MAX}
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="62"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-mono tabular-nums text-slate-900"
              />
              <p className="text-[11px] text-slate-500">
                Digunakan otomatis saat Anda mengetik nomor berawalan 08... (default: 62 untuk Indonesia).
              </p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{saving ? 'Memverifikasi Perangkat...' : 'Verifikasi & Simpan Token'}</span>
            </button>
          </form>
        </div>

        {/* Right column: Device Info, Account & Android PWA */}
        <div className="lg:col-span-5 space-y-4">
          {settings?.isConnected && (
            <div className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                <span>Status Perangkat WhatsApp</span>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-400">Nama Perangkat</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">
                    {settings.deviceName || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Nomor Terhubung</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {settings.deviceNumber || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Status</dt>
                  <dd className="font-semibold text-emerald-700 mt-0.5 capitalize">
                    {settings.deviceStatus || 'connect'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Kode Negara</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    +{settings.countryCode || '62'}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h2 className="text-base font-semibold text-slate-900">Akun & Aplikasi Android</h2>
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-slate-900">{userName || 'Pengguna'}</p>
              <p className="text-xs text-slate-500">{userEmail}</p>
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-200 text-rose-700 text-sm font-medium hover:bg-rose-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <h3 className="text-sm font-semibold text-slate-900">Cara Menghubungkan Fonnte</h3>
            <ol className="text-xs text-slate-500 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>Masuk ke dashboard Fonnte dan hubungkan nomor WhatsApp Anda lewat scan QR.</li>
              <li>Salin Token dari menu Device lalu simpan sekali di halaman ini.</li>
              <li>Setelah tersimpan, Anda dapat mengirim pengingat, mengirim pesan ke banyak tujuan, maupun mengambil daftar grup WhatsApp Anda secara langsung.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};

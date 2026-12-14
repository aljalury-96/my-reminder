import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  LogOut,
  RotateCcw,
  Settings,
  X,
  XCircle,
} from 'lucide-react';
import { resizeAvatarImage } from '../utils/imageResize';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountModalProps {
  isOpen: boolean;
  userName: string;
  userEmail: string;
  userInitial: string;
  photoUrl: string;
  onClose: () => void;
  onSavePhoto: (nextPhotoUrl: string) => Promise<void>;
  onOpenSettings: () => void;
  onSignOut: () => Promise<void>;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  userName,
  userEmail,
  userInitial,
  photoUrl,
  onClose,
  onSavePhoto,
  onOpenSettings,
  onSignOut,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeedback(null);
    setBusy(true);
    try {
      const dataUrl = await resizeAvatarImage(file);
      await onSavePhoto(dataUrl);
      setFeedback({ ok: true, text: 'Foto logo akun berhasil disimpan.' });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal memproses gambar logo.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetPhoto = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      await onSavePhoto('');
      setFeedback({ ok: true, text: 'Logo akun dikembalikan ke huruf inisial.' });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menghapus foto logo.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between border-b border-slate-800">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Informasi Akun Login
            </p>
            <h2 id="account-modal-title" className="text-base font-semibold text-white">
              Profil & Logo Akun
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela akun"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Avatar Preview & Account Identity */}
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-emerald-500/40 bg-emerald-600 text-white text-2xl font-bold flex items-center justify-center shrink-0 shadow-sm">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={userName || 'Logo akun'}
                  className="w-full h-full object-cover bg-white"
                />
              ) : (
                <span>{userInitial}</span>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-base font-semibold text-slate-900 truncate">
                {userName || 'Pengguna'}
              </p>
              <p className="text-xs text-slate-500 break-all">{userEmail}</p>
              <p className="text-[11px] text-emerald-700 font-medium">
                Akun Google Terverifikasi
              </p>
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
                feedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Custom Logo Photo Upload Controls */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-900">Foto / Logo Akun</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Unggah gambar atau logo kustom untuk menggantikan ikon huruf inisial ({userInitial}).
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.98] transition-all flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>{busy ? 'Menyimpan...' : photoUrl ? 'Ganti Foto Logo' : 'Upload Foto Logo'}</span>
              </button>

              {photoUrl && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResetPhoto()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Pakai Inisial</span>
                </button>
              )}
            </div>
          </div>

          {/* Install App, Quick Settings Link, Sign Out */}
          <div className="space-y-2.5 pt-1 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => {
                  onOpenSettings();
                  onClose();
                }}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-200/80 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5 text-slate-600" />
                <span>Pengaturan Aplikasi</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                void onSignOut();
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold hover:bg-rose-100 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar dari Akun</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { CheckCircle2, History, KeyRound, MessageSquare, Users } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { PWAInstallButton } from './PWAInstallButton';

export const AuthGate: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Pastikan pop-up tidak diblokir.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col justify-between">
      <header className="w-full bg-slate-900 text-white border-b border-slate-800 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-9 h-9 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-xs shrink-0">
              <img
                src="/assets/aistudio/bell_dd896346.png"
                alt="My Reminder"
                className="w-full h-full object-contain"
              />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              My Reminder
            </span>
          </div>
          <PWAInstallButton compact />
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-semibold text-emerald-700 tracking-wide">
            Pengingat WhatsApp Otomatis · Integrasi Fonnte API
          </p>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-slate-900 text-balance leading-tight">
            Kirim pengingat WhatsApp terjadwal ke nomor pribadi atau grup.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Atur isi pengingat, tentukan jadwal sekali, sepekan sekali, atau sebulan sekali, simpan
            nomor maupun ID grup WhatsApp ke database pilihan Anda, dan kirim otomatis lewat satu
            Token Fonnte.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <KeyRound className="w-5 h-5 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">Cukup Satu Token Fonnte</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Masukkan Token Fonnte sekali di Pengaturan untuk semua pengiriman terjadwal.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <Users className="w-5 h-5 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">Nomor & Grup Tersimpan</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Nomor, ID grup, maupun impor Excel otomatis tersimpan ke database untuk dipilih kembali.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <MessageSquare className="w-5 h-5 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">Jadwal Fleksibel & On/Off</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Atur hari, jam, serta sakelar On/Off kapan saja untuk setiap pengingat.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <History className="w-5 h-5 text-emerald-700" />
              <h2 className="text-sm font-semibold text-slate-900">Riwayat Pesan Terkirim</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Pantau status terkirim/gagal beserta ID pesan dari Fonnte secara real-time.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-3xl bg-white border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Masuk ke My Reminder</h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Masuk dengan akun Google untuk menyinkronkan jadwal pengingat, nomor WhatsApp, dan token Fonnte Anda.
              </p>
            </div>

            <div className="space-y-3 text-sm text-slate-600">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <span>Sinkronisasi daftar grup WhatsApp langsung dari Fonnte.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <span>Dapat dipasang di layar utama Android sebagai aplikasi mandiri.</span>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <span>{loading ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
            </button>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 text-xs text-slate-400 flex items-center justify-between">
        <span>My Reminder</span>
        <span>WhatsApp Scheduler · Fonnte API</span>
      </footer>
    </div>
  );
};

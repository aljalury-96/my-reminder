import type { FrequencyType } from '../types';

export const HARI_INDONESIA = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export const FREQUENCY_LABELS: Record<FrequencyType, string> = {
  once: 'Sekali saja',
  weekly: 'Sepekan sekali',
  monthly: 'Sebulan sekali',
};

export function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeNextRunIso(params: {
  frequency: FrequencyType;
  sendTime: string;
  sendDate: string;
  dayOfWeek: number;
  dayOfMonth: number;
  fromDate?: Date;
}): string {
  const now = params.fromDate || new Date();
  const [hourStr, minStr] = params.sendTime.split(':');
  const hour = Number(hourStr);
  const minute = Number(minStr);

  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return '';
  }

  if (params.frequency === 'once') {
    const [year, month, day] = (params.sendDate || getTodayDateInput()).split('-').map(Number);
    if (!year || !month || !day) return '';
    const scheduled = new Date(year, month - 1, day, hour, minute, 0, 0);
    return scheduled.toISOString();
  }

  if (params.frequency === 'weekly') {
    const next = new Date(now);
    next.setHours(hour, minute, 0, 0);
    const currentDay = next.getDay();
    let delta = (params.dayOfWeek - currentDay + 7) % 7;
    if (delta === 0 && next.getTime() <= now.getTime()) {
      delta = 7;
    }
    next.setDate(next.getDate() + delta);
    return next.toISOString();
  }

  // monthly
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  const desiredDay = Math.min(Math.max(params.dayOfMonth || 1, 1), 31);
  const daysInThisMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(desiredDay, daysInThisMonth));

  if (next.getTime() <= now.getTime()) {
    const nextMonth = new Date(next.getFullYear(), next.getMonth() + 1, 1, hour, minute, 0, 0);
    const daysInNextMonth = new Date(
      nextMonth.getFullYear(),
      nextMonth.getMonth() + 1,
      0
    ).getDate();
    nextMonth.setDate(Math.min(desiredDay, daysInNextMonth));
    return nextMonth.toISOString();
  }

  return next.toISOString();
}

export function formatScheduleSummary(params: {
  frequency: FrequencyType;
  sendTime: string;
  sendDate: string;
  dayOfWeek: number;
  dayOfMonth: number;
}): string {
  if (params.frequency === 'once') {
    if (!params.sendDate) return `Sekali · ${params.sendTime}`;
    const [y, m, d] = params.sendDate.split('-').map(Number);
    const dateObj = new Date(y, (m || 1) - 1, d || 1);
    const formatted = dateObj.toLocaleDateString('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `${formatted} · ${params.sendTime}`;
  }

  if (params.frequency === 'weekly') {
    const dayName = HARI_INDONESIA[params.dayOfWeek] || 'Senin';
    return `Setiap ${dayName} · ${params.sendTime}`;
  }

  return `Setiap tgl ${params.dayOfMonth} · ${params.sendTime}`;
}

export function formatCountdown(isoString: string, nowMs: number): string {
  if (!isoString) return '';
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) return '';
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'Segera dikirim';

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) return 'Dalam < 1 menit';
  if (totalMinutes < 60) return `Dalam ${totalMinutes} menit`;

  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    return remMinutes > 0 ? `Dalam ${totalHours} jam ${remMinutes} mnt` : `Dalam ${totalHours} jam`;
  }

  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `Dalam ${days} hari ${remHours} jam` : `Dalam ${days} hari`;
}

export function formatDateTimeId(isoString: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

export function formatPhoneDisplay(identifier: string): string {
  const digits = normalizePhoneDigits(identifier);
  if (!digits) return identifier;
  return `+${digits}`;
}

export function buildWhatsAppLink(identifier: string): string {
  const digits = normalizePhoneDigits(identifier);
  return `https://wa.me/${digits}`;
}

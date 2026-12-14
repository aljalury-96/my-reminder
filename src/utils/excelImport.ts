import * as XLSX from 'xlsx';
import { VALIDATION_LIMITS, type TargetType } from '../types';
import { normalizePhoneDigits } from './schedule';

export interface ParsedExcelTarget {
  type: TargetType;
  name: string;
  identifier: string;
  memberCount: number;
  description: string;
}

export interface ExcelParseResult {
  rows: ParsedExcelTarget[];
  invalidRows: string[];
}

export function downloadWhatsAppTemplateExcel(): void {
  const sampleRows = [
    {
      Tipe: 'nomor',
      Nama: 'Budi Santoso',
      Tujuan: '6281234567890',
      'Jumlah Anggota': 0,
      Catatan: 'Kontak kantor',
    },
    {
      Tipe: 'grup',
      Nama: 'Grup Tim Operasional',
      Tujuan: '120363042188910@g.us',
      'Jumlah Anggota': 24,
      Catatan: 'Grup koordinasi harian',
    },
  ];

  const guideRows = [
    {
      Kolom: 'Tipe',
      Isi: 'Isi dengan "nomor" untuk nomor WhatsApp pribadi, atau "grup" untuk grup WhatsApp.',
    },
    {
      Kolom: 'Nama',
      Isi: 'Nama kontak atau nama grup WhatsApp (maksimal 100 karakter).',
    },
    {
      Kolom: 'Tujuan',
      Isi: 'Nomor WhatsApp (mis. 081234567890 atau 6281234567890) atau ID Grup WhatsApp (mis. 120363042188910@g.us).',
    },
    {
      Kolom: 'Jumlah Anggota',
      Isi: 'Isi angka jumlah anggota untuk grup, atau 0 untuk nomor pribadi.',
    },
    {
      Kolom: 'Catatan',
      Isi: 'Keterangan singkat opsional (maksimal 200 karakter).',
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(sampleRows);
  wsData['!cols'] = [
    { wch: 12 },
    { wch: 28 },
    { wch: 28 },
    { wch: 18 },
    { wch: 30 },
  ];

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 20 }, { wch: 78 }];

  XLSX.utils.book_append_sheet(wb, wsData, 'Data Kontak & Grup');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk Pengisian');

  XLSX.writeFile(wb, 'template_kontak_grup_whatsapp.xlsx');
}

function getField(record: Record<string, unknown>, candidates: string[]): string {
  for (const key of Object.keys(record)) {
    const normalizedKey = key.trim().toLowerCase();
    if (candidates.includes(normalizedKey)) {
      const val = record[key];
      return val === undefined || val === null ? '' : String(val).trim();
    }
  }
  return '';
}

export async function parseWhatsAppExcelFile(file: File): Promise<ExcelParseResult> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file maksimal 5 MB.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel tidak memiliki sheet yang terbaca.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (rawObjects.length === 0) {
    throw new Error('Sheet Excel kosong. Gunakan template untuk mengisi kontak atau grup.');
  }

  const rows: ParsedExcelTarget[] = [];
  const invalidRows: string[] = [];

  rawObjects.slice(0, 250).forEach((record, index) => {
    const rowNum = index + 2;
    const rawType = getField(record, ['tipe', 'type', 'jenis']).toLowerCase();
    const rawName = getField(record, ['nama', 'name', 'label']);
    const rawIdentifier = getField(record, [
      'tujuan',
      'nomor',
      'id',
      'id grup',
      'identifier',
      'target',
      'whatsapp',
    ]);
    const rawMembers = getField(record, ['jumlah anggota', 'anggota', 'membercount', 'members']);
    const rawDesc = getField(record, ['catatan', 'deskripsi', 'description', 'note', 'keterangan']);

    if (!rawName && !rawIdentifier) {
      return; // Skip completely blank rows
    }

    let type: TargetType;
    if (rawType === 'grup' || rawType === 'group') {
      type = 'group';
    } else if (rawType === 'nomor' || rawType === 'number' || rawType === 'hp' || rawType === 'wa') {
      type = 'number';
    } else if (rawIdentifier.includes('@g.us')) {
      type = 'group';
    } else {
      type = 'number';
    }

    const cleanIdentifier =
      type === 'number'
        ? normalizePhoneDigits(rawIdentifier)
        : rawIdentifier.replace(/[^a-zA-Z0-9@._\-]/g, '');

    if (type === 'number' && (cleanIdentifier.length < 8 || cleanIdentifier.length > 20)) {
      invalidRows.push(`Baris ${rowNum}: Nomor WhatsApp "${rawIdentifier}" tidak valid.`);
      return;
    }

    if (type === 'group' && cleanIdentifier.length < 6) {
      invalidRows.push(`Baris ${rowNum}: ID Grup "${rawIdentifier}" tidak valid.`);
      return;
    }

    const finalName = (rawName || cleanIdentifier).slice(0, VALIDATION_LIMITS.TARGET_NAME_MAX);
    const parsedCount = Number(rawMembers);
    const memberCount =
      type === 'group'
        ? Number.isFinite(parsedCount) && parsedCount > 0
          ? Math.min(Math.round(parsedCount), 10000)
          : 10
        : 0;

    rows.push({
      type,
      name: finalName,
      identifier: cleanIdentifier.slice(0, VALIDATION_LIMITS.TARGET_IDENTIFIER_MAX),
      memberCount,
      description: rawDesc.slice(0, VALIDATION_LIMITS.TARGET_DESC_MAX),
    });
  });

  return { rows, invalidRows };
}

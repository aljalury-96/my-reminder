import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';

dotenv.config();

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const FONNTE_SEND_URL = 'https://api.fonnte.com/send';
const FONNTE_DEVICE_URL = 'https://api.fonnte.com/device';
const FONNTE_FETCH_GROUP_URL = 'https://api.fonnte.com/fetch-group';
const FONNTE_GET_GROUP_URL = 'https://api.fonnte.com/get-whatsapp-group';

function loadProjectId() {
  const envProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  if (envProjectId) {
    return envProjectId;
  }

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    fileURLToPath(new URL('../firebase-applet-config.json', import.meta.url)),
  ];

  for (const candidate of candidatePaths) {
    try {
      const raw = fs.readFileSync(candidate, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.projectId === 'string' && parsed.projectId) {
        return parsed.projectId;
      }
    } catch {
      // Try next candidate path
    }
  }

  return '';
}

const FIREBASE_PROJECT_ID = loadProjectId();

let cachedCerts = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts() {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Gagal mengambil sertifikat autentikasi Google.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = await resp.json();
  certsExpiresAt = now + maxAgeMs;
  return cachedCerts;
}

async function verifyFirebaseIdToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (!FIREBASE_PROJECT_ID) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    if (!payload.exp || payload.exp * 1000 <= Date.now()) return null;
    if (payload.email_verified !== true) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();

    const sig = Buffer.from(parts[2], 'base64url');
    const valid = verifier.verify(cert, sig);
    if (!valid) return null;

    return {
      uid: payload.sub,
      email: payload.email || '',
    };
  } catch {
    return null;
  }
}

function normalizeWhatsAppTarget(identifier, targetType) {
  const trimmed = String(identifier || '').trim();
  if (targetType === 'group') {
    return trimmed.replace(/[^a-zA-Z0-9@._\-]/g, '');
  }
  return trimmed.replace(/[^\d]/g, '');
}

function resolveFonnteToken(cfg) {
  return (cfg?.token || process.env.FONNTE_TOKEN || '').trim();
}

export async function sendViaFonnte(payload) {
  const token = resolveFonnteToken(payload?.fonnte);
  if (!token) {
    return {
      ok: false,
      statusCode: 400,
      messageId: '',
      detail: 'Token Fonnte belum diatur. Masukkan Token Fonnte di menu Pengaturan terlebih dahulu.',
    };
  }

  const target = normalizeWhatsAppTarget(payload.to, payload.targetType);
  if (!target || target.length < 6) {
    return {
      ok: false,
      statusCode: 400,
      messageId: '',
      detail: 'Nomor atau ID Grup WhatsApp tujuan tidak valid.',
    };
  }

  const message = String(payload.text || '').trim().slice(0, 2000);
  if (!message) {
    return {
      ok: false,
      statusCode: 400,
      messageId: '',
      detail: 'Teks pengingat tidak boleh kosong.',
    };
  }

  const countryCode = (payload?.fonnte?.countryCode || '62').replace(/[^\d]/g, '') || '62';

  try {
    const formBody = new URLSearchParams();
    formBody.set('target', target);
    formBody.set('message', message);
    if (payload.targetType === 'number') {
      formBody.set('countryCode', countryCode);
    }

    const response = await fetch(FONNTE_SEND_URL, {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: formBody.toString(),
    });

    const rawText = await response.text();
    let parsed = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {};
    }

    const isSuccess = response.ok && parsed.status === true;
    if (isSuccess) {
      let msgId = '';
      if (Array.isArray(parsed.id) && parsed.id.length > 0) {
        msgId = String(parsed.id[0]);
      } else if (typeof parsed.id === 'string' || typeof parsed.id === 'number') {
        msgId = String(parsed.id);
      }

      const detailText =
        typeof parsed.detail === 'string' && parsed.detail
          ? parsed.detail
          : 'Pesan WhatsApp berhasil diproses oleh Fonnte.';

      return {
        ok: true,
        statusCode: 200,
        messageId: msgId,
        detail: detailText,
      };
    }

    const reason =
      typeof parsed.reason === 'string'
        ? parsed.reason
        : typeof parsed.detail === 'string'
        ? parsed.detail
        : rawText.slice(0, 220) || `Fonnte merespons status ${response.status}`;

    return {
      ok: false,
      statusCode: response.ok ? 400 : response.status,
      messageId: '',
      detail: reason,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      messageId: '',
      detail:
        err instanceof Error
          ? `Gagal menghubungi server Fonnte: ${err.message}`
          : 'Gagal menghubungi server Fonnte.',
    };
  }
}

const userSchedules = new Map();
const pendingExecutions = new Map();

function computeNextRunIso(job, fromDate) {
  const [hourStr, minStr] = String(job.sendTime || '00:00').split(':');
  const hour = Number(hourStr);
  const minute = Number(minStr);

  if (job.frequency === 'weekly') {
    const next = new Date(fromDate);
    next.setSeconds(0, 0);
    next.setHours(hour, minute, 0, 0);
    const currentDay = next.getDay();
    let delta = (job.dayOfWeek - currentDay + 7) % 7;
    if (delta === 0 && next.getTime() <= fromDate.getTime()) {
      delta = 7;
    }
    next.setDate(next.getDate() + delta);
    return next.toISOString();
  }

  if (job.frequency === 'monthly') {
    const next = new Date(fromDate);
    next.setSeconds(0, 0);
    next.setHours(hour, minute, 0, 0);
    const desiredDay = Math.min(Math.max(job.dayOfMonth, 1), 31);
    const daysInMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(desiredDay, daysInMonth));
    if (next.getTime() <= fromDate.getTime()) {
      const nextMonth = new Date(next.getFullYear(), next.getMonth() + 1, 1, hour, minute, 0, 0);
      const daysInNext = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
      nextMonth.setDate(Math.min(desiredDay, daysInNext));
      return nextMonth.toISOString();
    }
    return next.toISOString();
  }

  return '';
}

let schedulerTickRunning = false;

export async function runSchedulerTick() {
  if (schedulerTickRunning) return;
  schedulerTickRunning = true;
  try {
    const now = new Date();
    for (const [uid, entry] of userSchedules.entries()) {
      for (const job of entry.jobs) {
        if (!job.nextRunAt) continue;
        const runTime = new Date(job.nextRunAt);
        if (Number.isNaN(runTime.getTime()) || runTime.getTime() > now.getTime()) {
          continue;
        }

        const result = await sendViaFonnte({
          to: job.targetIdentifier,
          text: job.message,
          targetType: job.targetType,
          fonnte: entry.fonnte,
        });

        const nextIso =
          job.frequency === 'once' ? '' : computeNextRunIso(job, new Date(now.getTime() + 60_000));
        job.nextRunAt = nextIso;

        const execLog = {
          reminderId: job.id,
          message: job.message,
          targetType: job.targetType,
          targetName: job.targetName,
          targetIdentifier: job.targetIdentifier,
          frequency: job.frequency,
          status: result.ok ? 'sent' : 'failed',
          providerMessageId: result.messageId,
          detail: result.detail,
          sentAt: now.toISOString(),
          nextRunAt: nextIso,
          deactivate: job.frequency === 'once',
        };

        const list = pendingExecutions.get(uid) || [];
        list.push(execLog);
        pendingExecutions.set(uid, list.slice(-50));
      }
    }
  } finally {
    schedulerTickRunning = false;
  }
}

export function registerApiRoutes(app) {
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      projectConfigured: Boolean(FIREBASE_PROJECT_ID),
      runtime: process.env.VERCEL ? 'vercel-node' : 'node',
    });
  });

  app.use('/api', async (req, res, next) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({
        ok: false,
        detail: 'Sesi autentikasi tidak valid. Silakan masuk ulang dengan akun Google.',
      });
      return;
    }
    req.authUser = user;
    next();
  });

  app.post('/api/fonnte/verify', async (req, res) => {
    const body = req.body || {};
    const token = resolveFonnteToken(body);
    if (!token || token.length < 8) {
      res.status(400).json({
        ok: false,
        detail: 'Token Fonnte wajib diisi dengan benar.',
      });
      return;
    }

    try {
      const response = await fetch(FONNTE_DEVICE_URL, {
        method: 'POST',
        headers: {
          Authorization: token,
          Accept: 'application/json',
        },
      });
      const rawText = await response.text();
      let parsed = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {};
      }

      if (response.ok && parsed.status === true) {
        const deviceName = typeof parsed.name === 'string' ? parsed.name : 'Perangkat Fonnte';
        const deviceNumber = typeof parsed.device === 'string' ? parsed.device : '';
        const deviceStatus =
          typeof parsed.device_status === 'string' ? parsed.device_status : 'connect';

        res.json({
          ok: true,
          deviceName,
          deviceNumber,
          deviceStatus,
          detail:
            deviceStatus === 'connect'
              ? `Token valid! Perangkat "${deviceName}" (${deviceNumber}) terhubung.`
              : `Token valid, namun status perangkat saat ini "${deviceStatus}". Pastikan WhatsApp sudah di-scan di dashboard Fonnte.`,
        });
        return;
      }

      const reason =
        typeof parsed.reason === 'string'
          ? parsed.reason
          : 'Token Fonnte tidak valid atau ditolak oleh server Fonnte.';
      res.status(400).json({
        ok: false,
        detail: reason,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        detail:
          err instanceof Error
            ? `Gagal menghubungi server Fonnte: ${err.message}`
            : 'Gagal menghubungi server Fonnte.',
      });
    }
  });

  app.post('/api/fonnte/groups', async (req, res) => {
    const body = req.body || {};
    const token = resolveFonnteToken(body);
    if (!token) {
      res.status(400).json({
        ok: false,
        groups: [],
        detail: 'Token Fonnte belum diatur. Simpan Token Fonnte di Pengaturan terlebih dahulu.',
      });
      return;
    }

    try {
      if (body.refresh) {
        await fetch(FONNTE_FETCH_GROUP_URL, {
          method: 'POST',
          headers: {
            Authorization: token,
            Accept: 'application/json',
          },
        });
      }

      const response = await fetch(FONNTE_GET_GROUP_URL, {
        method: 'POST',
        headers: {
          Authorization: token,
          Accept: 'application/json',
        },
      });

      const rawText = await response.text();
      let parsed = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {};
      }

      if (response.ok && parsed.status === true && Array.isArray(parsed.data)) {
        const groups = parsed.data
          .filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string')
          .map((g) => ({
            id: String(g.id),
            name: String(g.name),
          }));

        res.json({
          ok: true,
          groups,
          detail: `Berhasil memuat ${groups.length} grup WhatsApp dari akun Fonnte.`,
        });
        return;
      }

      const reason =
        typeof parsed.reason === 'string'
          ? parsed.reason
          : 'Gagal mengambil daftar grup WhatsApp dari Fonnte. Pastikan perangkat WhatsApp berstatus Connect.';
      res.status(400).json({
        ok: false,
        groups: [],
        detail: reason,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        groups: [],
        detail:
          err instanceof Error
            ? `Gagal menghubungi Fonnte: ${err.message}`
            : 'Gagal menghubungi Fonnte.',
      });
    }
  });

  app.post('/api/fonnte/send', async (req, res) => {
    const body = req.body;
    if (!body || typeof body.to !== 'string' || typeof body.text !== 'string') {
      res.status(400).json({
        ok: false,
        messageId: '',
        detail: 'Parameter tujuan dan teks pesan wajib diisi.',
      });
      return;
    }

    const targetType = body.targetType === 'group' ? 'group' : 'number';
    const result = await sendViaFonnte({
      to: body.to,
      text: body.text,
      targetType,
      fonnte: body.fonnte,
    });

    res.status(result.ok ? 200 : result.statusCode).json(result);
  });

  app.post('/api/scheduler/sync', (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ ok: false });
      return;
    }
    const body = req.body || {};
    const jobs = Array.isArray(body.jobs) ? body.jobs.slice(0, 100) : [];
    userSchedules.set(authUser.uid, {
      fonnte: body.fonnte || {},
      jobs,
    });
    res.json({ ok: true, syncedCount: jobs.length });
  });

  app.get('/api/scheduler/executions', (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ ok: false, executions: [] });
      return;
    }
    const items = pendingExecutions.get(authUser.uid) || [];
    pendingExecutions.set(authUser.uid, []);
    res.json({ ok: true, executions: items });
  });
}

export function createApiApp() {
  const app = express();
  registerApiRoutes(app);
  return app;
}

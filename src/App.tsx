import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BellRing,
  CheckCircle2,
  History,
  MessageSquare,
  Send,
  Settings,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { AuthGate } from './components/AuthGate';
import { BulkSendView, type BulkDeliveryResultItem } from './components/BulkSendView';
import { HistoryView } from './components/HistoryView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReminderModal } from './components/ReminderModal';
import { RemindersView } from './components/RemindersView';
import { SettingsView } from './components/SettingsView';
import { WhatsAppConnectionsView } from './components/WhatsAppConnectionsView';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  VALIDATION_LIMITS,
  type AppTab,
  type FonnteSettings,
  type FrequencyType,
  type MessageHistory,
  type Reminder,
  type TargetGroup,
  type TargetType,
  type WhatsAppTarget,
} from './types';
import type { ParsedExcelTarget } from './utils/excelImport';
import { computeNextRunIso } from './utils/schedule';

interface ToastMessage {
  ok: boolean;
  text: string;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('reminders');

  const [customDisplayName, setCustomDisplayName] = useState<string>('');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string>('');
  const [fonnteSettings, setFonnteSettings] = useState<FonnteSettings | null>(null);
  const [targets, setTargets] = useState<WhatsAppTarget[]>([]);
  const [targetGroups, setTargetGroups] = useState<TargetGroup[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [history, setHistory] = useState<MessageHistory[]>([]);

  const [whatsappSubTab, setWhatsappSubTab] = useState<'number' | 'group' | 'collection' | null>(null);
  const [bulkInitialGroupId, setBulkInitialGroupId] = useState<string | null>(null);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);
  const [testingTargetId, setTestingTargetId] = useState<string | null>(null);
  const [resendingHistoryId, setResendingHistoryId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const isOnline = useOnlineStatus();
  const processingDueIds = useRef<Set<string>>(new Set());

  const showToast = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 1. Auth readiness gate & parent user profile initialization
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCustomDisplayName('');
        setCustomPhotoUrl('');
        setIsAccountModalOpen(false);
        setFonnteSettings(null);
        setTargets([]);
        setTargetGroups([]);
        setReminders([]);
        setHistory([]);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid || '';

  useEffect(() => {
    if (!authReady || !user) return;
    const userRef = doc(db, 'users', user.uid);
    void (async () => {
      try {
        const snap = await getDoc(userRef);
        const safeName = (user.displayName || user.email?.split('@')[0] || 'Pengguna').slice(0, 120);
        const safeEmail = (user.email || 'user@example.com').slice(0, 254);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: user.uid,
            displayName: safeName,
            email: safeEmail,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
      }
    })();
  }, [authReady, user]);

  // 2. Live Firestore listeners (gated on authReady + uid, strictly scoped & bounded)
  useEffect(() => {
    if (!authReady || !uid) return;

    const userDocRef = doc(db, 'users', uid);
    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { displayName?: string; photoUrl?: string };
          if (data.displayName) {
            setCustomDisplayName(data.displayName);
          }
          setCustomPhotoUrl(data.photoUrl || '');
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }
    );

    const settingsPath = `users/${uid}/settings`;
    const settingsDocRef = doc(db, settingsPath, 'fonnte');
    const unsubSettings = onSnapshot(
      settingsDocRef,
      (snap) => {
        if (snap.exists()) {
          setFonnteSettings(snap.data() as FonnteSettings);
        } else {
          setFonnteSettings(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `${settingsPath}/fonnte`);
      }
    );

    const targetsPath = `users/${uid}/whatsappTargets`;
    const targetsQuery = query(
      collection(db, targetsPath),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubTargets = onSnapshot(
      targetsQuery,
      (snapshot) => {
        const docs = [...snapshot.docs].sort((a, b) => {
          const ta = (a.data().createdAt?.toMillis?.() as number) || 0;
          const tb = (b.data().createdAt?.toMillis?.() as number) || 0;
          return tb - ta;
        });
        const rows: WhatsAppTarget[] = docs.map((d) => ({
          ...(d.data() as Omit<WhatsAppTarget, 'id'>),
          id: d.id,
        }));
        setTargets(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, targetsPath);
      }
    );

    const groupsPath = `users/${uid}/targetGroups`;
    const groupsQuery = query(
      collection(db, groupsPath),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubGroups = onSnapshot(
      groupsQuery,
      (snapshot) => {
        const docs = [...snapshot.docs].sort((a, b) => {
          const ta = (a.data().createdAt?.toMillis?.() as number) || 0;
          const tb = (b.data().createdAt?.toMillis?.() as number) || 0;
          return tb - ta;
        });
        const rows: TargetGroup[] = docs.map((d) => ({
          ...(d.data() as Omit<TargetGroup, 'id'>),
          id: d.id,
        }));
        setTargetGroups(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, groupsPath);
      }
    );

    const remindersPath = `users/${uid}/reminders`;
    const remindersQuery = query(
      collection(db, remindersPath),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubReminders = onSnapshot(
      remindersQuery,
      (snapshot) => {
        const docs = [...snapshot.docs].sort((a, b) => {
          const ta = (a.data().createdAt?.toMillis?.() as number) || 0;
          const tb = (b.data().createdAt?.toMillis?.() as number) || 0;
          return tb - ta;
        });
        const rows: Reminder[] = docs.map((d) => ({
          ...(d.data() as Omit<Reminder, 'id'>),
          id: d.id,
        }));
        setReminders(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, remindersPath);
      }
    );

    const historyPath = `users/${uid}/history`;
    const historyQuery = query(
      collection(db, historyPath),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubHistory = onSnapshot(
      historyQuery,
      (snapshot) => {
        const docs = [...snapshot.docs].sort((a, b) => {
          const ta = (a.data().createdAt?.toMillis?.() as number) || 0;
          const tb = (b.data().createdAt?.toMillis?.() as number) || 0;
          return tb - ta;
        });
        const rows: MessageHistory[] = docs.map((d) => ({
          ...(d.data() as Omit<MessageHistory, 'id'>),
          id: d.id,
        }));
        setHistory(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, historyPath);
      }
    );

    return () => {
      unsubProfile();
      unsubSettings();
      unsubTargets();
      unsubGroups();
      unsubReminders();
      unsubHistory();
    };
  }, [authReady, uid]);

  // Helper: record a sent/failed history item in Firestore
  const logHistoryEntry = useCallback(
    async (entry: Omit<MessageHistory, 'id' | 'ownerId'>) => {
      if (!uid) return;
      const historyId = generateId('hist');
      const path = `users/${uid}/history/${historyId}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          reminderId: entry.reminderId,
          message: entry.message.slice(0, 2000),
          targetType: entry.targetType,
          targetName: entry.targetName.slice(0, 100),
          targetIdentifier: entry.targetIdentifier.slice(0, 128),
          frequency: entry.frequency,
          status: entry.status,
          providerMessageId: entry.providerMessageId.slice(0, 128),
          detail: entry.detail.slice(0, 500),
          sentAt: entry.sentAt.slice(0, 64),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  // Helper: dispatch via Express -> Fonnte API
  const dispatchViaFonnte = useCallback(
    async (params: {
      to: string;
      text: string;
      targetType: TargetType;
    }): Promise<{ ok: boolean; messageId: string; detail: string }> => {
      if (!user) {
        return { ok: false, messageId: '', detail: 'Pengguna belum masuk.' };
      }
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/fonnte/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          to: params.to,
          text: params.text,
          targetType: params.targetType,
          fonnte: fonnteSettings
            ? {
                token: fonnteSettings.token,
                countryCode: fonnteSettings.countryCode,
              }
            : undefined,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        messageId?: string;
        detail?: string;
      };
      return {
        ok: Boolean(data.ok),
        messageId: data.messageId || '',
        detail: data.detail || 'Tidak ada respons dari Fonnte.',
      };
    },
    [user, fonnteSettings]
  );

  // Sync active schedules with server & run client-side due check
  useEffect(() => {
    if (!authReady || !user) return;
    const syncToServer = async () => {
      try {
        const idToken = await user.getIdToken();
        const activeJobs = reminders
          .filter((r) => r.isActive && r.nextRunAt)
          .map((r) => ({
            id: r.id,
            message: r.message,
            targetType: r.targetType,
            targetName: r.targetName,
            targetIdentifier: r.targetIdentifier,
            frequency: r.frequency,
            sendTime: r.sendTime,
            sendDate: r.sendDate,
            dayOfWeek: r.dayOfWeek,
            dayOfMonth: r.dayOfMonth,
            nextRunAt: r.nextRunAt,
          }));

        await fetch('/api/scheduler/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            fonnte: fonnteSettings
              ? {
                  token: fonnteSettings.token,
                  countryCode: fonnteSettings.countryCode,
                }
              : {},
            jobs: activeJobs,
          }),
        });
      } catch {
        // Ignore transient offline sync errors
      }
    };

    void syncToServer();
  }, [authReady, user, reminders, fonnteSettings]);

  // Poll server executions + check due client reminders every 15s
  useEffect(() => {
    if (!authReady || !user || !uid) return;

    const tick = async () => {
      // 1. Drain any background executions processed by server.ts
      try {
        const idToken = await user.getIdToken();
        const execResp = await fetch('/api/scheduler/executions', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (execResp.ok) {
          const execData = (await execResp.json()) as {
            executions?: Array<{
              reminderId: string;
              message: string;
              targetType: TargetType;
              targetName: string;
              targetIdentifier: string;
              frequency: FrequencyType;
              status: 'sent' | 'failed';
              providerMessageId: string;
              detail: string;
              sentAt: string;
              nextRunAt: string;
              deactivate: boolean;
            }>;
          };
          for (const item of execData.executions || []) {
            await logHistoryEntry({
              reminderId: item.reminderId,
              message: item.message,
              targetType: item.targetType,
              targetName: item.targetName,
              targetIdentifier: item.targetIdentifier,
              frequency: item.frequency,
              status: item.status,
              providerMessageId: item.providerMessageId,
              detail: item.detail,
              sentAt: item.sentAt,
            });
            const remRef = doc(db, `users/${uid}/reminders/${item.reminderId}`);
            try {
              await updateDoc(remRef, {
                lastSentAt: item.sentAt,
                nextRunAt: item.nextRunAt,
                isActive: !item.deactivate,
                updatedAt: serverTimestamp(),
              });
            } catch {
              // Reminder might have been deleted
            }
          }
        }
      } catch {
        // Ignore network polling hiccups
      }

      // 2. Client fallback check for due reminders
      const now = new Date();
      for (const rem of reminders) {
        if (!rem.isActive || !rem.nextRunAt) continue;
        if (processingDueIds.current.has(rem.id)) continue;
        const dueDate = new Date(rem.nextRunAt);
        if (Number.isNaN(dueDate.getTime()) || dueDate.getTime() > now.getTime()) continue;

        processingDueIds.current.add(rem.id);
        try {
          const result = await dispatchViaFonnte({
            to: rem.targetIdentifier,
            text: rem.message,
            targetType: rem.targetType,
          });
          const sentAtIso = new Date().toISOString();
          const nextIso =
            rem.frequency === 'once'
              ? ''
              : computeNextRunIso({
                  frequency: rem.frequency,
                  sendTime: rem.sendTime,
                  sendDate: rem.sendDate,
                  dayOfWeek: rem.dayOfWeek,
                  dayOfMonth: rem.dayOfMonth,
                  fromDate: new Date(Date.now() + 60_000),
                });

          await logHistoryEntry({
            reminderId: rem.id,
            message: rem.message,
            targetType: rem.targetType,
            targetName: rem.targetName,
            targetIdentifier: rem.targetIdentifier,
            frequency: rem.frequency,
            status: result.ok ? 'sent' : 'failed',
            providerMessageId: result.messageId,
            detail: result.detail,
            sentAt: sentAtIso,
          });

          await updateDoc(doc(db, `users/${uid}/reminders/${rem.id}`), {
            lastSentAt: sentAtIso,
            nextRunAt: nextIso,
            isActive: rem.frequency !== 'once',
            updatedAt: serverTimestamp(),
          });
        } finally {
          processingDueIds.current.delete(rem.id);
        }
      }
    };

    const timer = window.setInterval(() => {
      void tick();
    }, 15_000);

    return () => window.clearInterval(timer);
  }, [authReady, user, uid, reminders, dispatchViaFonnte, logHistoryEntry]);

  // Handlers: WhatsApp Targets
  const handleAddTarget = async (payload: {
    type: TargetType;
    name: string;
    identifier: string;
    description: string;
    memberCount: number;
  }): Promise<WhatsAppTarget | null> => {
    if (!uid) return null;
    const id = generateId(payload.type === 'group' ? 'grp' : 'num');
    const verifiedAt = new Date().toISOString();
    const path = `users/${uid}/whatsappTargets/${id}`;
    try {
      await setDoc(doc(db, path), {
        ownerId: uid,
        type: payload.type,
        name: payload.name,
        identifier: payload.identifier,
        description: payload.description,
        memberCount: payload.memberCount,
        isConnected: true,
        verifiedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(
        true,
        payload.type === 'group'
          ? `Grup "${payload.name}" disimpan ke database.`
          : `Nomor "${payload.name}" disimpan ke database.`
      );
      return {
        id,
        ownerId: uid,
        type: payload.type,
        name: payload.name,
        identifier: payload.identifier,
        description: payload.description,
        memberCount: payload.memberCount,
        isConnected: true,
        verifiedAt,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleBulkImportTargets = async (
    rows: ParsedExcelTarget[]
  ): Promise<{ addedCount: number; skippedDuplicateCount: number }> => {
    if (!uid) return { addedCount: 0, skippedDuplicateCount: 0 };

    const existingKeys = new Set(
      targets.map((t) => `${t.type}:${t.identifier.toLowerCase()}`)
    );

    const toAdd: ParsedExcelTarget[] = [];
    let skippedDuplicateCount = 0;

    for (const row of rows) {
      const key = `${row.type}:${row.identifier.toLowerCase()}`;
      if (existingKeys.has(key)) {
        skippedDuplicateCount += 1;
        continue;
      }
      existingKeys.add(key);
      toAdd.push(row);
    }

    if (toAdd.length === 0) {
      showToast(true, 'Semua kontak & grup dari Excel sudah ada di database.');
      return { addedCount: 0, skippedDuplicateCount };
    }

    const verifiedAt = new Date().toISOString();
    const batch = writeBatch(db);

    for (const item of toAdd) {
      const id = generateId(item.type === 'group' ? 'grp' : 'num');
      const docRef = doc(db, `users/${uid}/whatsappTargets/${id}`);
      batch.set(docRef, {
        ownerId: uid,
        type: item.type,
        name: item.name,
        identifier: item.identifier,
        description: item.description || 'Diimpor dari Excel',
        memberCount: item.memberCount,
        isConnected: true,
        verifiedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      showToast(true, `Berhasil menyimpan ${toAdd.length} kontak/grup dari Excel.`);
      return { addedCount: toAdd.length, skippedDuplicateCount };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/whatsappTargets`);
    }
  };

  const handleSyncFonnteGroups = async (refresh = true) => {
    if (!user || !uid) return;
    if (!fonnteSettings?.token) {
      showToast(false, 'Simpan Token Fonnte di Pengaturan terlebih dahulu.');
      return;
    }

    const idToken = await user.getIdToken();
    const resp = await fetch('/api/fonnte/groups', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        token: fonnteSettings.token,
        refresh,
      }),
    });

    const data = (await resp.json()) as {
      ok?: boolean;
      groups?: Array<{ id: string; name: string }>;
      detail?: string;
    };

    if (!resp.ok || !data.ok) {
      showToast(false, data.detail || 'Gagal mengambil grup WhatsApp dari Fonnte.');
      return;
    }

    const existingIds = new Set(
      targets.filter((t) => t.type === 'group').map((t) => t.identifier)
    );
    let added = 0;

    for (const grp of data.groups || []) {
      if (existingIds.has(grp.id)) continue;
      const targetId = generateId('grp');
      const path = `users/${uid}/whatsappTargets/${targetId}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          type: 'group',
          name: grp.name.slice(0, 100),
          identifier: grp.id.slice(0, 128),
          description: 'Disinkronkan dari Fonnte',
          memberCount: 10,
          isConnected: true,
          verifiedAt: new Date().toISOString(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        added += 1;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }

    showToast(
      true,
      added > 0
        ? `Berhasil menambahkan ${added} grup WhatsApp baru dari Fonnte.`
        : 'Semua grup WhatsApp dari Fonnte sudah tersimpan di database.'
    );
  };

  const handleToggleTargetConnection = async (target: WhatsAppTarget) => {
    if (!uid) return;
    const path = `users/${uid}/whatsappTargets/${target.id}`;
    const nextConnected = !target.isConnected;
    try {
      await updateDoc(doc(db, path), {
        isConnected: nextConnected,
        verifiedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      showToast(
        true,
        nextConnected
          ? `"${target.name}" diaktifkan kembali.`
          : `"${target.name}" dinonaktifkan.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteTarget = async (targetId: string) => {
    if (!uid) return;
    const path = `users/${uid}/whatsappTargets/${targetId}`;
    try {
      await deleteDoc(doc(db, path));
      showToast(true, 'Tujuan WhatsApp dihapus dari database.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleTestSendTarget = async (target: WhatsAppTarget) => {
    setTestingTargetId(target.id);
    try {
      const testMessage = `Halo ${target.name}, ini pesan uji koneksi dari My Reminder melalui Fonnte.`;
      const res = await dispatchViaFonnte({
        to: target.identifier,
        text: testMessage,
        targetType: target.type,
      });
      await logHistoryEntry({
        reminderId: target.id,
        message: testMessage,
        targetType: target.type,
        targetName: target.name,
        targetIdentifier: target.identifier,
        frequency: 'once',
        status: res.ok ? 'sent' : 'failed',
        providerMessageId: res.messageId,
        detail: res.detail,
        sentAt: new Date().toISOString(),
      });
      showToast(res.ok, res.detail);
    } finally {
      setTestingTargetId(null);
    }
  };

  // Handlers: Reminders
  const handleSaveReminder = async (payload: {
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
  }) => {
    if (!uid) return;
    if (editingReminder) {
      const path = `users/${uid}/reminders/${editingReminder.id}`;
      try {
        await updateDoc(doc(db, path), {
          message: payload.message,
          targetId: payload.targetId,
          targetType: payload.targetType,
          targetName: payload.targetName,
          targetIdentifier: payload.targetIdentifier,
          frequency: payload.frequency,
          sendTime: payload.sendTime,
          sendDate: payload.sendDate,
          dayOfWeek: payload.dayOfWeek,
          dayOfMonth: payload.dayOfMonth,
          isActive: payload.isActive,
          nextRunAt: payload.nextRunAt,
          updatedAt: serverTimestamp(),
        });
        showToast(true, 'Pengingat berhasil diperbarui.');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    } else {
      const id = generateId('rem');
      const path = `users/${uid}/reminders/${id}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          message: payload.message,
          targetId: payload.targetId,
          targetType: payload.targetType,
          targetName: payload.targetName,
          targetIdentifier: payload.targetIdentifier,
          frequency: payload.frequency,
          sendTime: payload.sendTime,
          sendDate: payload.sendDate,
          dayOfWeek: payload.dayOfWeek,
          dayOfMonth: payload.dayOfMonth,
          isActive: payload.isActive,
          lastSentAt: '',
          nextRunAt: payload.nextRunAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(true, 'Pengingat baru disimpan.');
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
  };

  const handleToggleReminderActive = async (reminder: Reminder) => {
    if (!uid) return;
    const path = `users/${uid}/reminders/${reminder.id}`;
    const nextActive = !reminder.isActive;
    try {
      await updateDoc(doc(db, path), {
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      });
      showToast(
        true,
        nextActive ? 'Pengingat diaktifkan (On).' : 'Pengingat dinonaktifkan (Off).'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleDeleteReminder = async (reminderId: string) => {
    if (!uid) return;
    const path = `users/${uid}/reminders/${reminderId}`;
    try {
      await deleteDoc(doc(db, path));
      showToast(true, 'Pengingat dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSendReminderNow = async (reminder: Reminder) => {
    if (!uid) return;
    setSendingReminderId(reminder.id);
    try {
      const result = await dispatchViaFonnte({
        to: reminder.targetIdentifier,
        text: reminder.message,
        targetType: reminder.targetType,
      });
      const sentAtIso = new Date().toISOString();
      await logHistoryEntry({
        reminderId: reminder.id,
        message: reminder.message,
        targetType: reminder.targetType,
        targetName: reminder.targetName,
        targetIdentifier: reminder.targetIdentifier,
        frequency: reminder.frequency,
        status: result.ok ? 'sent' : 'failed',
        providerMessageId: result.messageId,
        detail: result.detail,
        sentAt: sentAtIso,
      });

      const nextIso =
        reminder.frequency === 'once'
          ? reminder.nextRunAt
          : computeNextRunIso({
              frequency: reminder.frequency,
              sendTime: reminder.sendTime,
              sendDate: reminder.sendDate,
              dayOfWeek: reminder.dayOfWeek,
              dayOfMonth: reminder.dayOfMonth,
              fromDate: new Date(Date.now() + 60_000),
            });

      await updateDoc(doc(db, `users/${uid}/reminders/${reminder.id}`), {
        lastSentAt: sentAtIso,
        nextRunAt: nextIso,
        isActive: reminder.isActive,
        updatedAt: serverTimestamp(),
      });

      showToast(result.ok, result.detail);
    } finally {
      setSendingReminderId(null);
    }
  };

  // Handlers: History
  const handleResendHistory = async (entry: MessageHistory) => {
    setResendingHistoryId(entry.id);
    try {
      const result = await dispatchViaFonnte({
        to: entry.targetIdentifier,
        text: entry.message,
        targetType: entry.targetType,
      });
      await logHistoryEntry({
        reminderId: entry.reminderId,
        message: entry.message,
        targetType: entry.targetType,
        targetName: entry.targetName,
        targetIdentifier: entry.targetIdentifier,
        frequency: entry.frequency,
        status: result.ok ? 'sent' : 'failed',
        providerMessageId: result.messageId,
        detail: result.detail,
        sentAt: new Date().toISOString(),
      });
      showToast(result.ok, result.detail);
    } finally {
      setResendingHistoryId(null);
    }
  };

  const handleDeleteHistory = async (historyId: string) => {
    if (!uid) return;
    const path = `users/${uid}/history/${historyId}`;
    try {
      await deleteDoc(doc(db, path));
      showToast(true, 'Log riwayat dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  // Handlers: User Greeting Name & Custom Avatar Photo
  const handleSaveProfileName = async (nextName: string) => {
    if (!uid) return;
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, path), {
        displayName: nextName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setCustomDisplayName(nextName.slice(0, 120));
      showToast(true, `Nama sapaan diubah menjadi "${nextName}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleSaveProfilePhoto = async (nextPhotoUrl: string) => {
    if (!uid) return;
    const path = `users/${uid}`;
    const boundedPhoto = nextPhotoUrl.slice(0, VALIDATION_LIMITS.PHOTO_URL_MAX);
    try {
      await updateDoc(doc(db, path), {
        photoUrl: boundedPhoto,
        updatedAt: serverTimestamp(),
      });
      setCustomPhotoUrl(boundedPhoto);
      showToast(
        true,
        boundedPhoto ? 'Foto logo akun berhasil diperbarui.' : 'Logo akun dikembalikan ke inisial.'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  // Handlers: Target Groups (Kelompok Kontak & Grup)
  const handleSaveTargetGroup = async (payload: {
    id?: string;
    name: string;
    description: string;
    targetIds: string[];
  }) => {
    if (!uid) return;
    if (payload.id) {
      const path = `users/${uid}/targetGroups/${payload.id}`;
      try {
        await updateDoc(doc(db, path), {
          name: payload.name.slice(0, 100),
          description: payload.description.slice(0, 200),
          targetIds: payload.targetIds.slice(0, 100),
          updatedAt: serverTimestamp(),
        });
        showToast(true, `Kelompok "${payload.name}" diperbarui.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    } else {
      const id = generateId('tgrp');
      const path = `users/${uid}/targetGroups/${id}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          name: payload.name.slice(0, 100),
          description: payload.description.slice(0, 200),
          targetIds: payload.targetIds.slice(0, 100),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(true, `Kelompok "${payload.name}" disimpan.`);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    }
  };

  const handleDeleteTargetGroup = async (groupId: string) => {
    if (!uid) return;
    const path = `users/${uid}/targetGroups/${groupId}`;
    try {
      await deleteDoc(doc(db, path));
      showToast(true, 'Kelompok dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  // Handlers: Bulk Multi-Target Dispatch (Kirim Banyak)
  const handleBulkDispatch = async (payload: {
    recipients: WhatsAppTarget[];
    message: string;
    delayMs: number;
    onProgress: (completed: number, item: BulkDeliveryResultItem) => void;
  }): Promise<BulkDeliveryResultItem[]> => {
    const bulkId = generateId('bulk');
    const results: BulkDeliveryResultItem[] = [];

    for (let i = 0; i < payload.recipients.length; i += 1) {
      const recipient = payload.recipients[i];
      const res = await dispatchViaFonnte({
        to: recipient.identifier,
        text: payload.message,
        targetType: recipient.type,
      });

      await logHistoryEntry({
        reminderId: bulkId,
        message: payload.message,
        targetType: recipient.type,
        targetName: recipient.name,
        targetIdentifier: recipient.identifier,
        frequency: 'once',
        status: res.ok ? 'sent' : 'failed',
        providerMessageId: res.messageId,
        detail: res.detail,
        sentAt: new Date().toISOString(),
      });

      const item: BulkDeliveryResultItem = {
        targetId: recipient.id,
        targetName: recipient.name,
        targetType: recipient.type,
        targetIdentifier: recipient.identifier,
        ok: res.ok,
        detail: res.detail,
      };
      results.push(item);
      payload.onProgress(i + 1, item);

      if (i < payload.recipients.length - 1 && payload.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, payload.delayMs));
      }
    }

    const okCount = results.filter((r) => r.ok).length;
    showToast(
      okCount > 0,
      `Kirim banyak selesai: ${okCount} dari ${results.length} tujuan terkirim.`
    );
    return results;
  };

  // Handlers: Fonnte Settings (single token saved once)
  const handleSaveSettings = async (payload: {
    token: string;
    countryCode: string;
  }): Promise<{ ok: boolean; detail: string }> => {
    if (!user || !uid) {
      return { ok: false, detail: 'Pengguna belum masuk.' };
    }

    const idToken = await user.getIdToken();
    const verifyResp = await fetch('/api/fonnte/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });

    const verifyData = (await verifyResp.json()) as {
      ok?: boolean;
      deviceName?: string;
      deviceNumber?: string;
      deviceStatus?: string;
      detail?: string;
    };

    if (!verifyResp.ok || !verifyData.ok) {
      return {
        ok: false,
        detail: verifyData.detail || 'Token Fonnte tidak valid.',
      };
    }

    const path = `users/${uid}/settings/fonnte`;
    const settingsRef = doc(db, path);
    try {
      const existing = await getDoc(settingsRef);
      const docData = {
        token: payload.token,
        countryCode: payload.countryCode,
        deviceName: (verifyData.deviceName || 'Perangkat Fonnte').slice(0, 120),
        deviceNumber: (verifyData.deviceNumber || '').slice(0, 32),
        deviceStatus: (verifyData.deviceStatus || 'connect').slice(0, 40),
        isConnected: true,
        updatedAt: serverTimestamp(),
      };

      if (existing.exists()) {
        await updateDoc(settingsRef, docData);
      } else {
        await setDoc(settingsRef, {
          ownerId: uid,
          ...docData,
          createdAt: serverTimestamp(),
        });
      }
      showToast(true, 'Token Fonnte berhasil diverifikasi dan disimpan.');
      return {
        ok: true,
        detail: verifyData.detail || 'Token Fonnte berhasil diverifikasi dan disimpan.',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Memuat My Reminder...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  // 5 navigation items so 'Pengingat' sits squarely in the center (index 2 of 5)
  const navItems: Array<{
    id: AppTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'bulk', label: 'Kirim Banyak', mobileLabel: 'Kirim Banyak', icon: Send },
    { id: 'whatsapp', label: 'Kontak & Grup', mobileLabel: 'Kontak', icon: MessageSquare },
    { id: 'reminders', label: 'Pengingat', mobileLabel: 'Pengingat', icon: BellRing },
    { id: 'history', label: 'Riwayat', mobileLabel: 'Riwayat', icon: History },
    { id: 'settings', label: 'Pengaturan', mobileLabel: 'Pengaturan', icon: Settings },
  ];

  const activeRemindersCount = reminders.filter((r) => r.isActive).length;
  const sentMessagesCount = history.filter((h) => h.status === 'sent').length;
  const resolvedUserName =
    customDisplayName || user.displayName || user.email?.split('@')[0] || '';
  const userInitial = (resolvedUserName || user.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 pb-24 md:pb-0">
      {/* Mobile Top Bar (56px height, cohesive obsidian-slate header & custom account avatar trigger) */}
      <header className="md:hidden sticky top-0 z-30 h-[56px] bg-slate-900 text-white border-b border-slate-800 shadow-sm px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-xs shrink-0">
            <img
              src="/assets/aistudio/bell_dd896346.png"
              alt="My Reminder"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-display text-base font-semibold tracking-tight text-white">
            My Reminder
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsAccountModalOpen(true)}
          aria-label="Buka informasi akun login dan logo"
          className="w-9 h-9 rounded-full overflow-hidden bg-emerald-600 border-2 border-emerald-400/80 text-xs font-bold text-white flex items-center justify-center hover:border-emerald-300 hover:bg-emerald-500 transition-all shadow-xs shrink-0"
        >
          {customPhotoUrl ? (
            <img
              src={customPhotoUrl}
              alt={resolvedUserName || 'Logo akun'}
              className="w-full h-full object-cover bg-white"
            />
          ) : (
            <span>{userInitial}</span>
          )}
        </button>
      </header>

      {/* Desktop + Mobile Container */}
      <div className="max-w-7xl mx-auto md:flex md:min-h-screen">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden md:flex md:flex-col md:w-64 shrink-0 border-r border-slate-200/80 bg-white justify-between sticky top-0 h-screen overflow-hidden">
          <div className="flex flex-col min-h-0">
            <div className="bg-slate-900 text-white px-5 py-4 border-b border-slate-800 flex items-center gap-2.5 whitespace-nowrap shrink-0">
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

            <nav className="p-4 space-y-2 overflow-y-auto" aria-label="Menu utama">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-between transition-all whitespace-nowrap shrink-0 border ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-slate-100 text-slate-700 border-slate-200/80 hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-200'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-emerald-700'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'reminders' && activeRemindersCount > 0 && (
                      <span
                        className={`text-xs font-mono tabular-nums font-semibold ${
                          active ? 'text-emerald-100' : 'text-emerald-700'
                        }`}
                      >
                        {activeRemindersCount}
                      </span>
                    )}
                    {item.id === 'whatsapp' && targets.length > 0 && (
                      <span
                        className={`text-xs font-mono tabular-nums font-semibold ${
                          active ? 'text-emerald-100' : 'text-slate-600'
                        }`}
                      >
                        {targets.length}
                      </span>
                    )}
                    {item.id === 'history' && history.length > 0 && (
                      <span
                        className={`text-xs font-mono tabular-nums font-semibold ${
                          active ? 'text-emerald-100' : 'text-slate-600'
                        }`}
                      >
                        {history.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="p-4 space-y-3 border-t border-slate-200/80 bg-slate-50/80">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setIsAccountModalOpen(true)}
              aria-label="Buka informasi akun login dan logo"
              className="w-full rounded-xl bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 p-2.5 flex items-center gap-2.5 text-left transition-colors"
            >
              <div className="w-9 h-9 rounded-full overflow-hidden bg-emerald-600 border border-emerald-500 text-xs font-bold text-white flex items-center justify-center shrink-0">
                {customPhotoUrl ? (
                  <img
                    src={customPhotoUrl}
                    alt={resolvedUserName || 'Logo akun'}
                    className="w-full h-full object-cover bg-white"
                  />
                ) : (
                  <span>{userInitial}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {resolvedUserName || 'Akun Pengguna'}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
              </div>
            </button>
          </div>
        </aside>

        {/* Main Content Workspace (Centered Symmetrically) */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <div className="max-w-5xl mx-auto">
            {!isOnline && (
              <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Koneksi terputus. Menampilkan data tersimpan lokal hingga online kembali.</span>
              </div>
            )}

            {toast && (
              <div
                role="status"
                className={`mb-4 rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
                  toast.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  {toast.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                  )}
                  <span>{toast.text}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label="Tutup notifikasi"
                  className="p-1 rounded-lg hover:bg-black/5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {activeTab === 'bulk' && (
              <BulkSendView
                targets={targets}
                targetGroups={targetGroups}
                hasFonnteToken={Boolean(fonnteSettings?.token)}
                initialGroupId={bulkInitialGroupId}
                onClearInitialGroup={() => setBulkInitialGroupId(null)}
                onDispatchBatch={handleBulkDispatch}
                onOpenGroupsTab={() => {
                  setWhatsappSubTab('collection');
                  setActiveTab('whatsapp');
                }}
                onOpenSettings={() => setActiveTab('settings')}
              />
            )}

            {activeTab === 'reminders' && (
              <RemindersView
                reminders={reminders}
                targetsCount={targets.length}
                sentCount={sentMessagesCount}
                userName={resolvedUserName}
                fonnteSettings={fonnteSettings}
                sendingId={sendingReminderId}
                onCreateNew={() => {
                  setEditingReminder(null);
                  setIsModalOpen(true);
                }}
                onEdit={(rem) => {
                  setEditingReminder(rem);
                  setIsModalOpen(true);
                }}
                onToggleActive={handleToggleReminderActive}
                onDelete={handleDeleteReminder}
                onSendNow={handleSendReminderNow}
                onOpenSettings={() => setActiveTab('settings')}
              />
            )}

            {activeTab === 'whatsapp' && (
              <WhatsAppConnectionsView
                targets={targets}
                targetGroups={targetGroups}
                hasFonnteToken={Boolean(fonnteSettings?.token)}
                initialSubTab={whatsappSubTab}
                onClearInitialSubTab={() => setWhatsappSubTab(null)}
                onAddTarget={handleAddTarget}
                onBulkImportTargets={handleBulkImportTargets}
                onToggleConnection={handleToggleTargetConnection}
                onDeleteTarget={handleDeleteTarget}
                onTestSend={handleTestSendTarget}
                onSyncFonnteGroups={handleSyncFonnteGroups}
                onSaveTargetGroup={handleSaveTargetGroup}
                onDeleteTargetGroup={handleDeleteTargetGroup}
                onOpenBulkWithGroup={(groupId) => {
                  setBulkInitialGroupId(groupId);
                  setActiveTab('bulk');
                }}
                testingTargetId={testingTargetId}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                history={history}
                resendingId={resendingHistoryId}
                onResend={handleResendHistory}
                onDeleteEntry={handleDeleteHistory}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                userName={resolvedUserName}
                settings={fonnteSettings}
                onSaveProfileName={handleSaveProfileName}
                onSaveSettings={handleSaveSettings}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (64px height, 5 styled menu buttons) */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-slate-900 border-t border-slate-800 px-2 py-1.5 grid grid-cols-5 gap-1.5 items-center shadow-[0_-4px_16px_rgba(15,23,42,0.18)]"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] h-full rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 transition-all ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-emerald-400'}`} />
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Account Info & Custom Logo Modal */}
      <AccountModal
        isOpen={isAccountModalOpen}
        userName={resolvedUserName}
        userEmail={user.email || ''}
        userInitial={userInitial}
        photoUrl={customPhotoUrl}
        onClose={() => setIsAccountModalOpen(false)}
        onSavePhoto={handleSaveProfilePhoto}
        onOpenSettings={() => setActiveTab('settings')}
        onSignOut={() => signOut(auth)}
      />

      {/* Bottom Sheet / Modal for creating & editing reminders */}
      <ReminderModal
        isOpen={isModalOpen}
        editingReminder={editingReminder}
        targets={targets}
        hasFonnteToken={Boolean(fonnteSettings?.token)}
        onClose={() => {
          setIsModalOpen(false);
          setEditingReminder(null);
        }}
        onSave={handleSaveReminder}
        onQuickCreateTarget={handleAddTarget}
        onSyncFonnteGroups={() => handleSyncFonnteGroups(true)}
      />
    </div>
  );
}

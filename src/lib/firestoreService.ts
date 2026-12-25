import {
  collection,
  doc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  updateDoc,
  deleteDoc,
  writeBatch,
  runTransaction,
  serverTimestamp,
  increment,
  Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  LIMITS,
  stripUndefined,
  truncateText,
  type JournalMode,
  type JournalMood,
  type InteractionRole,
} from '../shared/validation';

export interface JournalRecord {
  id: string;
  ownerId: string;
  title: string;
  mode: JournalMode;
  mood?: JournalMood;
  summary?: string;
  lastMessagePreview?: string;
  messageCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface InteractionRecord {
  id: string;
  ownerId: string;
  journalId: string;
  role: InteractionRole;
  content: string;
  mode: JournalMode;
  model?: string;
  createdAt: Date | null;
}

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate();
  }
  return null;
}

function makeDocId(prefix: string): string {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '')
    : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`.slice(0, LIMITS.idMax);
}

const inFlightProfileSync = new Map<string, Promise<void>>();

export function ensureUserProfile(user: User): Promise<void> {
  if (!user.email) return Promise.resolve();

  const existingPromise = inFlightProfileSync.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  const safePhoto =
    user.photoURL && user.photoURL.startsWith('https://')
      ? user.photoURL.slice(0, LIMITS.photoURLMax)
      : undefined;

  const baseFields = stripUndefined({
    displayName: truncateText(user.displayName || user.email.split('@')[0] || 'Writer', LIMITS.displayNameMax),
    email: user.email.slice(0, LIMITS.emailMax),
    photoURL: safePhoto,
  });

  const syncPromise = (async () => {
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          tx.set(
            ref,
            stripUndefined({
              uid: user.uid,
              ...baseFields,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          );
        } else {
          const existingData = snap.data();
          const nameChanged = existingData.displayName !== baseFields.displayName;
          const emailChanged = existingData.email !== baseFields.email;
          const photoChanged = (existingData.photoURL ?? undefined) !== baseFields.photoURL;

          if (nameChanged || emailChanged || photoChanged) {
            tx.update(ref, {
              ...baseFields,
              updatedAt: serverTimestamp(),
            });
          }
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    } finally {
      inFlightProfileSync.delete(user.uid);
    }
  })();

  inFlightProfileSync.set(user.uid, syncPromise);
  return syncPromise;
}

export async function listUserJournals(userId: string): Promise<JournalRecord[]> {
  const path = `users/${userId}/journals`;
  try {
    const q = query(
      collection(db, 'users', userId, 'journals'),
      where('ownerId', '==', userId),
      orderBy('updatedAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? userId),
        title: String(d.title ?? 'Untitled Entry'),
        mode: (d.mode as JournalMode) ?? 'reflect',
        mood: d.mood as JournalMood | undefined,
        summary: typeof d.summary === 'string' ? d.summary : undefined,
        lastMessagePreview: typeof d.lastMessagePreview === 'string' ? d.lastMessagePreview : undefined,
        messageCount: typeof d.messageCount === 'number' ? d.messageCount : 0,
        createdAt: toDateOrNull(d.createdAt),
        updatedAt: toDateOrNull(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listJournalInteractions(
  userId: string,
  journalId: string,
): Promise<InteractionRecord[]> {
  const path = `users/${userId}/journals/${journalId}/interactions`;
  try {
    const q = query(
      collection(db, 'users', userId, 'journals', journalId, 'interactions'),
      where('ownerId', '==', userId),
      orderBy('createdAt', 'asc'),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? userId),
        journalId: String(d.journalId ?? journalId),
        role: (d.role as InteractionRole) ?? 'user',
        content: String(d.content ?? ''),
        mode: (d.mode as JournalMode) ?? 'reflect',
        model: typeof d.model === 'string' ? d.model : undefined,
        createdAt: toDateOrNull(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface PersistTurnParams {
  userId: string;
  journalId: string | null;
  isNewJournal: boolean;
  title: string;
  mode: JournalMode;
  mood?: JournalMood;
  userContent: string;
  assistantContent: string;
  model: string;
}

export interface PersistTurnResult {
  journalId: string;
  userInteractionId: string;
  assistantInteractionId: string;
}

/**
 * Atomically persists both the user prompt and the Gemini response together
 * with the parent journal record (new or updated) so no orphaned or partial
 * records can be committed.
 */
export async function persistConversationTurn(
  params: PersistTurnParams,
): Promise<PersistTurnResult> {
  const targetJournalId = params.journalId || makeDocId('jrn');
  const userInteractionId = makeDocId('u');
  const assistantInteractionId = makeDocId('a');
  const batchPath = `users/${params.userId}/journals/${targetJournalId}`;

  const journalRef = doc(db, 'users', params.userId, 'journals', targetJournalId);
  const userMsgRef = doc(
    db,
    'users',
    params.userId,
    'journals',
    targetJournalId,
    'interactions',
    userInteractionId,
  );
  const assistantMsgRef = doc(
    db,
    'users',
    params.userId,
    'journals',
    targetJournalId,
    'interactions',
    assistantInteractionId,
  );

  const safeTitle = truncateText(params.title || 'Untitled Reflection', LIMITS.titleMax);
  const safeUserContent = params.userContent.trim().slice(0, LIMITS.contentMax);
  const safeAssistantContent = params.assistantContent.trim().slice(0, LIMITS.contentMax);
  const safePreview = truncateText(safeUserContent.replace(/\s+/g, ' '), LIMITS.previewMax);
  const safeModel = truncateText(params.model || 'gemini-helium', LIMITS.modelMax);

  try {
    const batch = writeBatch(db);

    if (params.isNewJournal) {
      batch.set(
        journalRef,
        stripUndefined({
          ownerId: params.userId,
          title: safeTitle,
          mode: params.mode,
          mood: params.mood,
          lastMessagePreview: safePreview,
          messageCount: 2,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      batch.update(journalRef, {
        messageCount: increment(2),
        lastMessagePreview: safePreview,
        mode: params.mode,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(
      userMsgRef,
      stripUndefined({
        ownerId: params.userId,
        journalId: targetJournalId,
        role: 'user',
        content: safeUserContent,
        mode: params.mode,
        createdAt: serverTimestamp(),
      }),
    );

    batch.set(
      assistantMsgRef,
      stripUndefined({
        ownerId: params.userId,
        journalId: targetJournalId,
        role: 'assistant',
        content: safeAssistantContent,
        mode: params.mode,
        model: safeModel,
        createdAt: serverTimestamp(),
      }),
    );

    await batch.commit();
    return { journalId: targetJournalId, userInteractionId, assistantInteractionId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchPath);
  }
}

export async function updateJournalMetadata(
  userId: string,
  journalId: string,
  updates: { title: string; mode: JournalMode; mood?: JournalMood },
): Promise<void> {
  const path = `users/${userId}/journals/${journalId}`;
  try {
    const ref = doc(db, 'users', userId, 'journals', journalId);
    const payload = stripUndefined({
      title: truncateText(updates.title || 'Untitled Reflection', LIMITS.titleMax),
      mode: updates.mode,
      mood: updates.mood,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveJournalSummary(
  userId: string,
  journalId: string,
  summary: string,
): Promise<void> {
  const path = `users/${userId}/journals/${journalId}`;
  try {
    const ref = doc(db, 'users', userId, 'journals', journalId);
    await updateDoc(ref, {
      summary: truncateText(summary, LIMITS.summaryMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJournalWithInteractions(
  userId: string,
  journalId: string,
): Promise<void> {
  const path = `users/${userId}/journals/${journalId}`;
  try {
    const q = query(
      collection(db, 'users', userId, 'journals', journalId, 'interactions'),
      where('ownerId', '==', userId),
      limit(450),
    );
    const snap = await getDocs(q);

    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    batch.delete(doc(db, 'users', userId, 'journals', journalId));
    await batch.commit();

    // Ensure journal doc removed cleanly if more than 450 interactions existed
    if (snap.size === 450) {
      await deleteDoc(doc(db, 'users', userId, 'journals', journalId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

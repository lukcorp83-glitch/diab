import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const DRY_RUN = process.env.DRY_RUN !== 'false';
const GUEST_INACTIVE_DAYS = Number(process.env.GUEST_INACTIVE_DAYS || 60);
const USER_INACTIVE_DAYS = Number(process.env.USER_INACTIVE_DAYS || 730);
const DELETE_REGULAR_USERS = process.env.DELETE_REGULAR_USERS === 'true';
const SYNC_CODE_TTL_HOURS = Number(process.env.SYNC_CODE_TTL_HOURS || 24);
const MAX_DELETE_PER_RUN = Number(process.env.MAX_DELETE_PER_RUN || 50);

function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new Error('Brak zmiennej FIREBASE_SERVICE_ACCOUNT (JSON klucza serwisowego Firebase).');
  }
  return JSON.parse(raw);
}

function getLastActivityMs(user) {
  const dates = [
    user.metadata?.creationTime,
    user.metadata?.lastSignInTime,
    user.metadata?.lastRefreshTime,
  ]
    .filter(Boolean)
    .map((d) => new Date(d).getTime())
    .filter((ts) => Number.isFinite(ts) && ts > 0);

  return dates.length > 0 ? Math.max(...dates) : Date.now();
}

async function cleanupExpiredSyncCodes(db) {
  const cutoffMs = Date.now() - SYNC_CODE_TTL_HOURS * 60 * 60 * 1000;
  const now = Date.now();
  const snapshot = await db.collection('syncCodes').get();

  let expiredCount = 0;
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data() || {};
    const expiresAtMs = data.expiresAt?.toMillis ? data.expiresAt.toMillis() : null;
    const createdAtMs = typeof data.createdAt === 'number' ? data.createdAt : null;

    const isExpired =
      (expiresAtMs !== null && expiresAtMs < now) ||
      (expiresAtMs === null && createdAtMs !== null && createdAtMs < cutoffMs);

    if (isExpired) {
      expiredCount++;
      if (!DRY_RUN) {
        await docSnap.ref.delete();
      }
    }
  }
  console.log(`[syncCodes] ${DRY_RUN ? 'Do usunięcia (DRY_RUN)' : 'Usunięto'}: ${expiredCount}`);
}

async function main() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    console.log('Pominięto — brak sekretu FIREBASE_SERVICE_ACCOUNT.');
    return;
  }
  const serviceAccount = getServiceAccount();
  initializeApp({
    credential: cert(serviceAccount),
  });

  const auth = getAuth();
  const db = getFirestore();
  const now = Date.now();

  const guestCutoffMs = now - GUEST_INACTIVE_DAYS * 24 * 60 * 60 * 1000;
  const userCutoffMs = now - USER_INACTIVE_DAYS * 24 * 60 * 60 * 1000;

  let nextPageToken;
  let totalUsers = 0;
  const candidates = [];

  do {
    const listResult = await auth.listUsers(1000, nextPageToken);
    totalUsers += listResult.users.length;

    for (const user of listResult.users) {
      const isGuest = !user.providerData || user.providerData.length === 0;
      const lastActivityMs = getLastActivityMs(user);
      const inactiveDays = Math.floor((now - lastActivityMs) / (24 * 60 * 60 * 1000));

      if (isGuest && lastActivityMs < guestCutoffMs) {
        candidates.push({
          uid: user.uid,
          type: 'guest',
          inactiveDays,
          lastActivity: new Date(lastActivityMs).toISOString(),
        });
      } else if (!isGuest && DELETE_REGULAR_USERS && lastActivityMs < userCutoffMs) {
        candidates.push({
          uid: user.uid,
          type: 'regular',
          inactiveDays,
          lastActivity: new Date(lastActivityMs).toISOString(),
        });
      }
    }

    nextPageToken = listResult.pageToken;
  } while (nextPageToken);

  console.log(
    `[Audit] Przeskanowano kont: ${totalUsers}, zakwalifikowano: ${candidates.length} (DRY_RUN=${DRY_RUN}, GUEST_DAYS=${GUEST_INACTIVE_DAYS}, DELETE_REGULAR=${DELETE_REGULAR_USERS})`
  );

  for (const c of candidates) {
    console.log(` - ${c.type.toUpperCase()} uid=${c.uid} | nieaktywne od ${c.inactiveDays} dni (${c.lastActivity})`);
  }

  // Sortuj od najstarszych nieaktywnych, aby bezpieczne paczki czyściły najpierw najstarsze konta gości
  candidates.sort((a, b) => b.inactiveDays - a.inactiveDays);

  const batch = candidates.slice(0, MAX_DELETE_PER_RUN);
  if (candidates.length > MAX_DELETE_PER_RUN) {
    console.log(
      `[Batch] Zakwalifikowano ${candidates.length} kont (> MAX_DELETE_PER_RUN=${MAX_DELETE_PER_RUN}). W tym uruchomieniu przetwarzam paczkę ${batch.length} najstarszych.`
    );
  }

  if (!DRY_RUN) {
    for (const c of batch) {
      await db.recursiveDelete(db.collection('users').doc(c.uid));
      await db.collection('fcm_tokens').doc(c.uid).delete().catch(() => {});
      await auth.deleteUser(c.uid);
      console.log(`[Deleted] ${c.type} uid=${c.uid}`);
    }
  }

  await cleanupExpiredSyncCodes(db);
  console.log('Zakończono pomyślnie.');
}

main().catch((err) => {
  console.error('Błąd skryptu czyszczącego:', err);
  process.exit(1);
});

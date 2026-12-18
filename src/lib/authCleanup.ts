import { deleteUser, signOut, User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs } from 'firebase/firestore';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { auth, db } from './firebase';
import { dbService } from '../services/databaseService';

const USER_SUBCOLLECTIONS = [
  'logs',
  'shortcuts',
  'customProducts',
  'notifications',
  'achievements',
  'trainings',
  'cloudPackages',
  'linkRequests',
];

const USER_SUBDOCS = [
  'settings/profile',
  'settings/nightscout',
  'pet/status',
  'achievements/stats',
];

/**
 * Usuwa wszystkie dane użytkownika z Firestore, lokalnej bazy SQLite,
 * SecureStorage oraz pamięci przeglądarki (RODO — prawo do usunięcia danych).
 */
export async function purgeUserCloudAndLocalData(
  uid: string,
  currentUser: User | null,
): Promise<void> {
  const userDocPath = `users/${uid}`;

  for (const collName of USER_SUBCOLLECTIONS) {
    try {
      const collRef = collection(db, userDocPath, collName);
      const snapshot = await getDocs(collRef);
      for (const d of snapshot.docs) {
        await deleteDoc(doc(db, userDocPath, collName, d.id));
      }
    } catch {}
  }

  for (const docPath of USER_SUBDOCS) {
    await deleteDoc(doc(db, userDocPath, ...docPath.split('/'))).catch(() => {});
  }

  await deleteDoc(doc(db, 'fcm_tokens', uid)).catch(() => {});
  await deleteDoc(doc(db, 'users', uid)).catch(() => {});

  await dbService.clearUserData();

  try {
    await SecureStoragePlugin.remove({ key: 'gemini_api_key' });
  } catch {}

  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {}

  if (currentUser) {
    try {
      await deleteUser(currentUser);
    } catch (e) {
      console.warn('Could not delete auth user:', e);
    }
  }
}

/**
 * Wylogowuje bieżącego użytkownika. Dla tymczasowych kont Gościa (Anonymous Auth)
 * automatycznie usuwa porzucone dane i anonimowe konto, aby nie zostawiać
 * osieroconych rekordów w bazie.
 */
export async function logoutWithGuestCleanup(): Promise<void> {
  const currentUser = auth.currentUser;
  if (currentUser?.isAnonymous) {
    await purgeUserCloudAndLocalData(currentUser.uid, currentUser);
  }
  try {
    await signOut(auth);
  } catch {}
}

import {
  deleteFirebaseAuthUser,
  firestoreDeleteDoc,
  firestoreListCollection,
  listAllFirebaseAuthUsers,
} from '../music/firebaseAdmin';
import { isRecordAdmin, parseCustomAttributes } from './adminAuth';

function toIso(val) {
  if (!val) return '';
  const str = String(val);
  if (/^\d{10,13}$/.test(str)) {
    const num = Number(str);
    const ms = str.length === 10 ? num * 1000 : num;
    return new Date(ms).toISOString();
  }
  const parsed = Date.parse(str);
  return Number.isNaN(parsed) ? str : new Date(parsed).toISOString();
}

export function normalizeMergedUser(authUser, userDoc) {
  const uid = authUser?.localId || userDoc?.uid || userDoc?.id || '';
  const claims = parseCustomAttributes(authUser?.customAttributes);
  const providersFromAuth = Array.isArray(authUser?.providerUserInfo)
    ? authUser.providerUserInfo.map((p) => p.providerId).filter(Boolean)
    : [];
  const providersFromDoc = Array.isArray(userDoc?.linkedProviders)
    ? userDoc.linkedProviders
    : userDoc?.providerId
      ? [userDoc.providerId]
      : [];
  const providers = Array.from(new Set([...providersFromAuth, ...providersFromDoc].filter(Boolean)));

  const displayName =
    userDoc?.displayName ||
    authUser?.displayName ||
    (authUser?.email ? authUser.email.split('@')[0] : '') ||
    'Listener';

  const isAdmin = isRecordAdmin(authUser, userDoc) || Boolean(claims.admin === true || userDoc?.isAdmin === true || userDoc?.role === 'admin');
  const banned = Boolean(authUser?.disabled || userDoc?.banned === true);

  return {
    uid,
    email: authUser?.email || userDoc?.email || '',
    phoneNumber: authUser?.phoneNumber || userDoc?.phoneNumber || '',
    displayName,
    avatarLetter:
      userDoc?.avatarLetter ||
      (displayName ? displayName.trim().charAt(0).toUpperCase() : 'U'),
    photoURL: userDoc?.photoURL || authUser?.photoUrl || '',
    emailVerified: Boolean(authUser?.emailVerified),
    disabled: Boolean(authUser?.disabled),
    banned,
    banReason: userDoc?.banReason || '',
    bannedAt: userDoc?.bannedAt || '',
    isAdmin,
    role: isAdmin ? 'admin' : 'user',
    twoFactorEnabled: Boolean(userDoc?.twoFactorEnabled),
    onboardingCompleted: Boolean(userDoc?.onboardingCompleted),
    profileCompleted: Boolean(userDoc?.profileCompleted),
    preferredLanguage: userDoc?.preferredLanguage || 'hindi',
    preferredLanguages: Array.isArray(userDoc?.preferredLanguages) ? userDoc.preferredLanguages : [],
    selectedArtistsCount: Array.isArray(userDoc?.selectedArtists) ? userDoc.selectedArtists.length : 0,
    gender: userDoc?.gender || '',
    dob: userDoc?.dob || null,
    providers,
    createdAt: toIso(authUser?.createdAt || userDoc?.createdAt),
    lastSignInAt: toIso(authUser?.lastLoginAt || userDoc?.updatedAt),
    updatedAt: toIso(userDoc?.updatedAt || authUser?.lastLoginAt || authUser?.createdAt),
    hasAuthAccount: Boolean(authUser?.localId),
    hasProfileDoc: Boolean(userDoc?.id || userDoc?.uid),
  };
}

export async function fetchMergedUsers() {
  const [authUsers, profileDocs] = await Promise.all([
    listAllFirebaseAuthUsers(1000).catch(() => []),
    firestoreListCollection('users', { maxDocs: 1000 }).catch(() => []),
  ]);

  const authMap = new Map();
  for (const au of authUsers) {
    if (au?.localId) authMap.set(au.localId, au);
  }

  const docMap = new Map();
  for (const docItem of profileDocs) {
    const id = docItem?.uid || docItem?.id;
    if (id) docMap.set(id, docItem);
  }

  const allIds = Array.from(new Set([...authMap.keys(), ...docMap.keys()]));
  const merged = allIds.map((uid) => normalizeMergedUser(authMap.get(uid) || null, docMap.get(uid) || null));

  merged.sort((a, b) => String(b.lastSignInAt || b.createdAt || '').localeCompare(String(a.lastSignInAt || a.createdAt || '')));
  return merged;
}

const USER_SUBCOLLECTIONS = [
  'musicFavorites',
  'musicPlaylists',
  'musicRecentlyPlayed',
  'musicFollowedArtists',
  'musicSettings',
];

export async function fetchUserLibraryDetails(uid) {
  const [favorites, playlists, recentlyPlayed, followedArtists, settingsDocs, deviceDocs, concerns] = await Promise.all([
    firestoreListCollection(`users/${uid}/musicFavorites`, { maxDocs: 200 }).catch(() => []),
    firestoreListCollection(`users/${uid}/musicPlaylists`, { maxDocs: 100 }).catch(() => []),
    firestoreListCollection(`users/${uid}/musicRecentlyPlayed`, { maxDocs: 50 }).catch(() => []),
    firestoreListCollection(`users/${uid}/musicFollowedArtists`, { maxDocs: 200 }).catch(() => []),
    firestoreListCollection(`users/${uid}/musicSettings`, { maxDocs: 10 }).catch(() => []),
    firestoreListCollection('fcmNotificationTokens', { maxDocs: 300 }).catch(() => []),
    firestoreListCollection('privacyConcerns', { maxDocs: 200 }).catch(() => []),
  ]);

  const userDevices = deviceDocs.filter((d) => d?.uid === uid);
  const userConcerns = concerns.filter((c) => c?.uid === uid);

  return {
    favoritesCount: favorites.length,
    favorites: favorites.slice(0, 20),
    playlistsCount: playlists.length,
    playlists: playlists.slice(0, 20),
    recentlyPlayedCount: recentlyPlayed.length,
    recentlyPlayed: recentlyPlayed
      .sort((a, b) => String(b.playedAt || '').localeCompare(String(a.playedAt || '')))
      .slice(0, 15),
    followedArtistsCount: followedArtists.length,
    followedArtists: followedArtists.slice(0, 30),
    musicSettings: settingsDocs[0] || null,
    devices: userDevices,
    concerns: userConcerns,
  };
}

export async function deleteUserDataCompletely(uid) {
  const subDeletes = [];
  for (const subCol of USER_SUBCOLLECTIONS) {
    const docs = await firestoreListCollection(`users/${uid}/${subCol}`, { maxDocs: 500 }).catch(() => []);
    for (const d of docs) {
      if (d?.id) {
        subDeletes.push(firestoreDeleteDoc(`users/${uid}/${subCol}/${d.id}`).catch(() => false));
      }
    }
  }

  const allTokens = await firestoreListCollection('fcmNotificationTokens', { maxDocs: 500 }).catch(() => []);
  for (const t of allTokens) {
    if (t?.uid === uid && (t?.tokenHash || t?.id)) {
      subDeletes.push(firestoreDeleteDoc(`fcmNotificationTokens/${t.tokenHash || t.id}`).catch(() => false));
    }
  }

  await Promise.all(subDeletes);
  await firestoreDeleteDoc(`users/${uid}`).catch(() => false);
  await deleteFirebaseAuthUser(uid).catch((err) => {
    const msg = String(err?.message || '');
    if (!msg.includes('USER_NOT_FOUND')) throw err;
  });
}

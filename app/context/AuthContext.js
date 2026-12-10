"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  FacebookAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  linkWithRedirect,
  OAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  unlink,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { deleteDoc, doc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { getUserProfile, saveUserProfile } from '../lib/music/firestoreClient';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

function formatAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'This email address is already linked to an account.';
    case 'auth/weak-password':
      return 'Password is too weak. Please choose at least 8 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled yet in Firebase Authentication settings.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service.';
    case 'auth/requires-recent-login':
      return 'For your security, please re-authenticate or confirm your current password before doing this.';
    case 'auth/provider-already-linked':
      return 'This sign-in provider is already linked to your account.';
    case 'auth/credential-already-in-use':
      return 'This credential is already linked to another account.';
    case 'auth/no-such-provider':
      return 'That sign-in method is not currently linked to your account.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

const TWA_ENV_STORAGE_KEY = 'gs_twa_env_v1';

function detectAndroidTwa() {
  if (typeof window === 'undefined') return false;
  try {
    if (document.referrer?.startsWith('android-app://')) {
      window.localStorage.setItem(TWA_ENV_STORAGE_KEY, '1');
      return true;
    }
    return window.localStorage.getItem(TWA_ENV_STORAGE_KEY) === '1';
  } catch {
    return Boolean(document.referrer?.startsWith('android-app://'));
  }
}

async function runPopupWithTwaRedirect(runPopup, runRedirect) {
  if (detectAndroidTwa()) {
    await runRedirect();
    return { redirecting: true, result: null };
  }
  try {
    const result = await runPopup();
    return { redirecting: false, result };
  } catch (popupErr) {
    const code = popupErr?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await runRedirect();
      return { redirecting: true, result: null };
    }
    throw popupErr;
  }
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [, setAuthTick] = useState(0);
  const [isConfigured] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isFirebaseConfigured();
  });

  const loadProfileForUser = useCallback(async (fbUser) => {
    if (!fbUser?.uid) {
      setUserProfile(null);
      return null;
    }
    let profile = await getUserProfile(fbUser.uid);
    if (!profile) {
      profile = await saveUserProfile(fbUser.uid, {
        uid: fbUser.uid,
        email: fbUser.email || '',
        phoneNumber: fbUser.phoneNumber || '',
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Music Listener',
        photoURL: fbUser.photoURL || '',
        providerId: fbUser.providerData?.[0]?.providerId || 'password',
        profileCompleted: false,
        onboardingCompleted: false,
        createdAt: new Date().toISOString(),
      });
    }
    setUserProfile(profile);
    return profile;
  }, []);

  useEffect(() => {
    if (!auth) {
      setCurrentUser(null);
      setUserProfile(null);
      setLoading(false);
      return undefined;
    }

    // Complete pending OAuth redirect logins (used in Android TWA / mobile standalone mode)
    getRedirectResult(auth)
      .then(async (cred) => {
        if (!cred?.user) return;
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.removeItem(`gs_2fa_verified_${cred.user.uid}`);
          } catch {}
        }
        const saved = await saveUserProfile(cred.user.uid, {
          linkedProviders: cred.user.providerData.map((p) => p.providerId),
          photoURL: cred.user.photoURL || undefined,
        });
        setUserProfile(saved);
        setAuthTick((n) => n + 1);
      })
      .catch(() => {
        // Ignore stale or empty redirect state
      });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        setCurrentUser(fbUser);
        await loadProfileForUser(fbUser);
      } else {
        setCurrentUser(null);
        setUserProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [loadProfileForUser]);

  const refreshUserProfile = useCallback(async () => {
    if (!auth?.currentUser) return null;
    const p = await getUserProfile(auth.currentUser.uid);
    setUserProfile(p);
    return p;
  }, []);

  const updateUserProfile = useCallback(async (patch = {}) => {
    if (!auth?.currentUser) return null;
    const fbUser = auth.currentUser;
    if (patch.displayName || patch.photoURL) {
      await updateProfile(fbUser, {
        displayName: patch.displayName ?? fbUser.displayName ?? undefined,
        photoURL: patch.photoURL ?? fbUser.photoURL ?? undefined,
      }).catch(() => {});
    }
    const saved = await saveUserProfile(fbUser.uid, patch);
    setUserProfile(saved);
    return saved;
  }, []);

  const signInWithEmail = useCallback(async (email, password) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(`gs_2fa_verified_${cred.user.uid}`);
        } catch {}
      }
      const profile = await loadProfileForUser(cred.user);
      return { user: cred.user, profile };
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [loadProfileForUser]);

  const signUpWithEmail = useCallback(
    async ({
      email,
      password,
      displayName,
      dob = null,
      gender = '',
      marketingOptOut = false,
      shareData = false,
      twoFactorEnabled = false,
    }) => {
      if (!auth) throw new Error('Firebase Authentication is not configured.');
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = (displayName || '').trim() || email.split('@')[0];
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
        const profile = await saveUserProfile(cred.user.uid, {
          uid: cred.user.uid,
          email: cred.user.email || email.trim(),
          displayName: cleanName,
          photoURL: cred.user.photoURL || '',
          dob,
          gender,
          marketingOptOut: Boolean(marketingOptOut),
          shareData: Boolean(shareData),
          twoFactorEnabled: Boolean(twoFactorEnabled),
          providerId: 'password',
          profileCompleted: true,
          onboardingCompleted: false,
          createdAt: new Date().toISOString(),
        });
        if (twoFactorEnabled && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              `gs_2fa_verified_${cred.user.uid}`,
              cred.user.metadata?.lastSignInTime || 'verified'
            );
          } catch {}
        }
        setUserProfile(profile);
        return { user: cred.user, profile };
      } catch (err) {
        throw new Error(formatAuthError(err));
      }
    },
    []
  );

  const signInWithProvider = useCallback(
    async (providerName) => {
      if (!auth) throw new Error('Firebase Authentication is not configured.');
      try {
        let provider;
        if (providerName === 'google') {
          provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
        } else if (providerName === 'facebook') {
          provider = new FacebookAuthProvider();
        } else if (providerName === 'apple') {
          provider = new OAuthProvider('apple.com');
        } else {
          throw new Error('Unsupported sign-in provider.');
        }
        const authFlow = await runPopupWithTwaRedirect(
          () => signInWithPopup(auth, provider),
          () => signInWithRedirect(auth, provider)
        );
        if (authFlow.redirecting) return { redirecting: true };
        const cred = authFlow.result;
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.removeItem(`gs_2fa_verified_${cred.user.uid}`);
          } catch {}
        }
        const existing = await getUserProfile(cred.user.uid);
        const profile =
          existing ||
          (await saveUserProfile(cred.user.uid, {
            uid: cred.user.uid,
            email: cred.user.email || '',
            displayName: cred.user.displayName || cred.user.email?.split('@')[0] || 'Music Listener',
            photoURL: cred.user.photoURL || '',
            providerId: cred.user.providerData?.[0]?.providerId || providerName,
            profileCompleted: false,
            onboardingCompleted: false,
            createdAt: new Date().toISOString(),
          }));
        setUserProfile(profile);
        return { user: cred.user, profile };
      } catch (err) {
        throw new Error(formatAuthError(err));
      }
    },
    []
  );

  const createRecaptchaVerifier = useCallback((containerId) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    return new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  }, []);

  const sendPhoneOtp = useCallback(async (phoneNumber, appVerifier) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    try {
      return await signInWithPhoneNumber(auth, phoneNumber.trim(), appVerifier);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const sendPasswordReset = useCallback(async (email) => {
    if (!auth) throw new Error('Firebase Authentication is not configured.');
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  /** Re-authenticates current user via password credential or Google popup when required. */
  const ensureRecentAuth = useCallback(async (currentPassword = '') => {
    const fbUser = auth?.currentUser;
    if (!fbUser) throw new Error('You must be signed in.');
    const providers = (fbUser.providerData || []).map((p) => p.providerId);
    if (providers.includes('password') && currentPassword) {
      const targetEmail = fbUser.email || userProfile?.email || '';
      if (!targetEmail) throw new Error('Account email is missing for re-authentication.');
      const cred = EmailAuthProvider.credential(targetEmail, currentPassword);
      await reauthenticateWithCredential(fbUser, cred);
      return;
    }
    if (providers.includes('google.com') && !currentPassword) {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const authFlow = await runPopupWithTwaRedirect(
        () => reauthenticateWithPopup(fbUser, provider),
        () => reauthenticateWithRedirect(fbUser, provider)
      );
      if (authFlow.redirecting) return { redirecting: true };
    }
  }, [userProfile?.email]);

  const linkGoogleAccount = useCallback(async () => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const authFlow = await runPopupWithTwaRedirect(
        () => linkWithPopup(auth.currentUser, provider),
        () => linkWithRedirect(auth.currentUser, provider)
      );
      if (authFlow.redirecting) return { redirecting: true };
      const res = authFlow.result;
      const saved = await saveUserProfile(res.user.uid, {
        linkedProviders: res.user.providerData.map((p) => p.providerId),
        photoURL: res.user.photoURL || userProfile?.photoURL || '',
      });
      setUserProfile(saved);
      setAuthTick((n) => n + 1);
      return res.user;
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [userProfile?.photoURL]);

  const linkEmailPassword = useCallback(async (emailInput, newPassword) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const targetEmail = (emailInput || auth.currentUser.email || userProfile?.email || '').trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    if (!newPassword || newPassword.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    try {
      const cred = EmailAuthProvider.credential(targetEmail, newPassword);
      const res = await linkWithCredential(auth.currentUser, cred);
      const saved = await saveUserProfile(res.user.uid, {
        email: targetEmail,
        linkedProviders: res.user.providerData.map((p) => p.providerId),
      });
      setUserProfile(saved);
      setAuthTick((n) => n + 1);
      return res.user;
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [userProfile?.email]);

  const unlinkProvider = useCallback(async (providerId) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const providers = auth.currentUser.providerData || [];
    if (providers.length <= 1) {
      throw new Error('You must keep at least one sign-in method connected to your account.');
    }
    try {
      const updatedUser = await unlink(auth.currentUser, providerId);
      const saved = await saveUserProfile(updatedUser.uid, {
        linkedProviders: updatedUser.providerData.map((p) => p.providerId),
      });
      setUserProfile(saved);
      setAuthTick((n) => n + 1);
      return updatedUser;
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    if (auth.currentUser.emailVerified) {
      return { alreadyVerified: true };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { alreadyVerified: false };
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, []);

  const reloadCurrentUser = useCallback(async () => {
    if (!auth?.currentUser) return null;
    await auth.currentUser.reload();
    setCurrentUser(auth.currentUser);
    setAuthTick((n) => n + 1);
    if (auth.currentUser.email) {
      const saved = await saveUserProfile(auth.currentUser.uid, {
        email: auth.currentUser.email,
        emailVerified: Boolean(auth.currentUser.emailVerified),
        linkedProviders: (auth.currentUser.providerData || []).map((p) => p.providerId),
      });
      setUserProfile(saved);
    }
    return auth.currentUser;
  }, []);

  const changeUserPassword = useCallback(async ({ currentPassword = '', newPassword }) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters.');
    }
    try {
      await ensureRecentAuth(currentPassword);
      await updatePassword(auth.currentUser, newPassword);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [ensureRecentAuth]);

  const changeUserEmail = useCallback(async ({ currentPassword = '', newEmail }) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const trimmed = (newEmail || '').trim();
    if (!trimmed || !trimmed.includes('@')) {
      throw new Error('Please enter a valid new email address.');
    }
    try {
      await ensureRecentAuth(currentPassword);
      await verifyBeforeUpdateEmail(auth.currentUser, trimmed);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [ensureRecentAuth]);

  const deleteUserAccount = useCallback(async ({ currentPassword = '' } = {}) => {
    if (!auth?.currentUser) throw new Error('Please log in first.');
    const uid = auth.currentUser.uid;
    try {
      await ensureRecentAuth(currentPassword);
      if (db) {
        await deleteDoc(doc(db, 'users', uid)).catch(() => {});
      }
      await deleteUser(auth.currentUser);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(`gs_user_profile_${uid}`);
        window.localStorage.removeItem(`gs_2fa_verified_${uid}`);
      }
      setCurrentUser(null);
      setUserProfile(null);
    } catch (err) {
      throw new Error(formatAuthError(err));
    }
  }, [ensureRecentAuth]);

  const logout = useCallback(async () => {
    if (!auth) return;
    const uid = auth.currentUser?.uid;
    if (uid && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(`gs_2fa_verified_${uid}`);
      } catch {}
    }
    await signOut(auth);
    setCurrentUser(null);
    setUserProfile(null);
  }, []);

  const value = {
    currentUser,
    userProfile,
    loading,
    isConfigured,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle: () => signInWithProvider('google'),
    signInWithFacebook: () => signInWithProvider('facebook'),
    signInWithApple: () => signInWithProvider('apple'),
    createRecaptchaVerifier,
    sendPhoneOtp,
    sendPasswordReset,
    updateUserProfile,
    refreshUserProfile,
    linkGoogleAccount,
    linkEmailPassword,
    unlinkProvider,
    sendVerificationEmail,
    reloadCurrentUser,
    changeUserPassword,
    changeUserEmail,
    deleteUserAccount,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

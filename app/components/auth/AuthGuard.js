"use client";

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../music/BrandLogo';

export default function AuthGuard({ children, requireOnboarding = true }) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const { currentUser, userProfile, loading, logout } = useAuth();

  const needsLogin = !loading && !currentUser;
  const isBanned = !loading && Boolean(currentUser) && Boolean(userProfile?.banned);
  const twoFactorSessionMatch = (() => {
    if (!currentUser || typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem(`gs_2fa_verified_${currentUser.uid}`);
      if (!saved) return false;
      const signInStamp = currentUser.metadata?.lastSignInTime || 'verified';
      return saved === signInStamp || saved === 'verified';
    } catch {
      return false;
    }
  })();
  const needs2FA =
    !loading &&
    Boolean(currentUser) &&
    Boolean(userProfile?.twoFactorEnabled) &&
    !twoFactorSessionMatch;
  const needsOnboarding =
    !loading &&
    Boolean(currentUser) &&
    !needs2FA &&
    requireOnboarding &&
    userProfile !== null &&
    !userProfile.onboardingCompleted;

  useEffect(() => {
    if (loading) return;
    if (!currentUser) {
      const target = pathname && pathname !== '/login' && pathname !== '/signup' ? pathname : '/musics';
      router.replace(`/signup?redirect=${encodeURIComponent(target)}`);
      return;
    }
    if (isBanned) return;
    if (needs2FA && pathname !== '/login') {
      const target = pathname && pathname !== '/login' && pathname !== '/signup' ? pathname : '/musics';
      router.replace(`/login?redirect=${encodeURIComponent(target)}`);
      return;
    }
    if (needsOnboarding && pathname !== '/preferences') {
      router.replace('/preferences');
    }
  }, [loading, currentUser, needs2FA, needsOnboarding, pathname, router]);

  if (isBanned) {
    return (
      <div className="min-h-screen bg-[#121212] text-white flex flex-col items-center justify-center px-6">
        <div className="max-w-md w-full border-t border-b border-white/15 py-8 space-y-4">
          <BrandLogo size={42} />
          <h1 className="text-xl font-bold text-white">Account Suspended</h1>
          <p className="text-sm text-neutral-400">
            Your access to GaneshSpace Music has been suspended by an administrator.
          </p>
          {userProfile?.banReason && (
            <p className="text-xs text-rose-400 border-l-2 border-rose-500 pl-3 py-1">
              Reason: {userProfile.banReason}
            </p>
          )}
          <button
            type="button"
            onClick={() => logout?.()}
            className="px-4 py-2 bg-white text-black text-xs font-bold hover:bg-neutral-200 transition cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (loading || needsLogin || needs2FA || needsOnboarding) {
    return (
      <div className="min-h-screen bg-[#121212] text-white flex flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center gap-4">
          <BrandLogo size={54} />

          <span className="text-base font-bold tracking-tight text-white">
            GaneshSpace <span className="text-[#1ed760]">Music</span>
          </span>

          <div className="w-40 h-[2px] bg-white/10 overflow-hidden mt-1">
            <div className="h-full w-16 bg-[#1ed760] animate-gs-bar" />
          </div>

          <p className="text-xs text-neutral-400 font-normal">
            {needsLogin
              ? 'Redirecting to sign up...'
              : needs2FA
                ? 'Two-factor verification required...'
                : needsOnboarding
                  ? 'Preparing your preferences...'
                  : 'Loading your GaneshSpace account...'}
          </p>
        </div>
      </div>
    );
  }

  return children;
}

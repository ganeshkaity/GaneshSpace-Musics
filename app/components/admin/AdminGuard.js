"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { adminFetch } from '../../lib/admin/adminClient';
import BrandLogo from '../music/BrandLogo';

export default function AdminGuard({ children }) {
  const router = useRouter();
  const pathname = usePathname() || '/admin';
  const { currentUser, loading, logout } = useAuth();
  const [status, setStatus] = useState('checking'); // checking | allowed | denied
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (loading) return;
    if (!currentUser) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    let active = true;
    setStatus('checking');
    setErrorMsg('');

    adminFetch('/api/admin/me')
      .then(() => {
        if (!active) return;
        setStatus('allowed');
      })
      .catch((err) => {
        if (!active) return;
        setStatus('denied');
        setErrorMsg(err?.message || 'Admin permission required.');
      });

    return () => {
      active = false;
    };
  }, [loading, currentUser, pathname, router]);

  if (loading || !currentUser || status === 'checking') {
    return (
      <div className="min-h-screen bg-[#0c0c0c] text-white flex flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center gap-3">
          <BrandLogo size={42} />
          <p className="text-sm font-semibold text-white">
            GaneshSpace <span className="text-[#1ed760]">Admin</span>
          </p>
          <p className="text-xs text-neutral-400">Verifying administrator session...</p>
        </div>
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <div className="min-h-screen bg-[#0c0c0c] text-white flex flex-col items-center justify-center px-6">
        <div className="w-full max-w-md border-t border-b border-white/15 py-8 space-y-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={32} />
            <span className="text-sm font-bold text-white">
              GaneshSpace <span className="text-[#1ed760]">Admin</span>
            </span>
          </div>
          <h1 className="text-xl font-bold text-white">403 — Access Denied</h1>
          <p className="text-sm text-neutral-400 leading-relaxed">
            {errorMsg || 'This account does not hold administrator privileges.'}
          </p>
          {currentUser?.email && (
            <p className="text-xs text-neutral-500">
              Signed in as <span className="text-neutral-200">{currentUser.email}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/musics"
              className="px-4 py-2 bg-[#1ed760] text-black text-xs font-bold hover:bg-[#1fdf64] transition"
            >
              Return to Music
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout?.();
                router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
              }}
              className="px-4 py-2 border border-white/20 text-white text-xs font-semibold hover:border-white transition cursor-pointer"
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

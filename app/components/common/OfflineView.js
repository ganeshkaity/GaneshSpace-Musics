"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Library, RefreshCw, WifiOff } from 'lucide-react';
import BrandLogo from '../music/BrandLogo';

/**
 * Editorial containerless "You are offline" view used by both `/offline` and runtime offline detection.
 */
export default function OfflineView({ mode = 'page', onRetry = null, onDismiss = null }) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [restored, setRestored] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const handleRetry = useCallback(async () => {
    setChecking(true);
    setStatusNote('');
    try {
      const res = await fetch('/manifest.json', { cache: 'no-store' });
      if (res.ok || (typeof navigator !== 'undefined' && navigator.onLine)) {
        setRestored(true);
        setStatusNote('Connection restored. Returning to music...');
        if (onRetry) {
          onRetry();
          return;
        }
        setTimeout(() => {
          router.replace('/musics');
        }, 450);
        return;
      }
      setStatusNote('Still offline. Please check your Wi-Fi or mobile data.');
    } catch {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        if (onRetry) {
          onRetry();
          return;
        }
        window.location.href = '/musics';
        return;
      }
      setStatusNote('Still offline. Please check your Wi-Fi or mobile data.');
    } finally {
      setChecking(false);
    }
  }, [onRetry, router]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = () => {
      setRestored(true);
      setStatusNote('You are back online.');
      if (mode === 'page') {
        setTimeout(() => {
          router.replace('/musics');
        }, 500);
      } else if (onRetry) {
        onRetry();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [mode, onRetry, router]);

  return (
    <div
      className={`${
        mode === 'overlay'
          ? 'fixed inset-0 z-[190] overflow-y-auto'
          : 'min-h-screen'
      } bg-[#121212] text-white flex flex-col justify-between px-5 sm:px-8 py-6 sm:py-8`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(30, 215, 96, 0.14) 0%, rgba(16, 40, 26, 0.08) 45%, transparent 80%)',
      }}
    >
      {/* Top Minimal Brand Row */}
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={32} />
          <span className="text-base font-black tracking-tight text-white">
            GaneshSpace <span className="text-[#1ed760]">Music</span>
          </span>
        </div>

        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
          {restored ? 'Online' : 'Offline Mode'}
        </span>
      </header>

      {/* Center Editorial Content (No Card Box, No Capsule Buttons) */}
      <main className="max-w-xl w-full mx-auto my-auto py-12 flex flex-col items-start text-left space-y-6">
        <div className="inline-flex items-center gap-3 text-[#1ed760]">
          {restored ? (
            <CheckCircle2 size={38} className="animate-pulse" />
          ) : (
            <WifiOff size={38} />
          )}
          <span className="text-xs font-black uppercase tracking-[0.16em]">
            {restored ? 'Connected' : 'No Internet Connection'}
          </span>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
            {restored ? 'Back online.' : 'You are offline.'}
          </h1>
          <p className="text-sm sm:text-base text-neutral-300 leading-relaxed max-w-md">
            {restored
              ? 'Your internet connection is back. Resuming GaneshSpace Music...'
              : 'It looks like your device lost its internet connection. Turn Wi-Fi or mobile data back on and retry to stream tracks and lyrics.'}
          </p>
        </div>

        {statusNote && (
          <p
            className={`text-xs font-semibold border-l-2 pl-3 py-0.5 ${
              restored ? 'border-[#1ed760] text-[#1ed760]' : 'border-amber-400 text-amber-300'
            }`}
          >
            {statusNote}
          </p>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleRetry}
            disabled={checking}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-sm font-bold transition active:scale-[0.98] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={15} className={checking ? 'animate-spin' : ''} />
            <span>{checking ? 'Checking...' : 'Try Again'}</span>
          </button>

          {mode === 'page' ? (
            <Link
              href="/musics/library"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-white/20 hover:border-white/40 hover:bg-white/[0.06] text-white text-sm font-semibold transition"
            >
              <Library size={15} />
              <span>Your Library</span>
            </Link>
          ) : (
            onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-white/20 hover:border-white/40 hover:bg-white/[0.06] text-white text-sm font-semibold transition cursor-pointer"
              >
                <span>Stay on Screen</span>
              </button>
            )
          )}
        </div>
      </main>

      {/* Subtle Footer Hint */}
      <footer className="max-w-3xl w-full mx-auto border-t border-white/10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-500">
        <span>Streaming, recommendations, and account sync require an active network connection.</span>
        <span className="font-mono text-neutral-600">GS Music</span>
      </footer>
    </div>
  );
}

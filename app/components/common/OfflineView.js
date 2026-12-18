"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Library, RefreshCw, WifiOff } from 'lucide-react';
import BrandLogo from '../music/BrandLogo';
import { MemoryBeatGame, TempoRunGame } from './OfflineMiniGames';

/**
 * Flat, containerless, gradient-free "You are offline" view with 2 built-in mini-games.
 * Used by both `/offline` and runtime offline detection (`OfflineRuntime`).
 */
export default function OfflineView({ mode = 'page', onRetry = null, onDismiss = null }) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [restored, setRestored] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [activeGame, setActiveGame] = useState('tempo'); // 'tempo' | 'memory'

  const verifyOnline = useCallback(async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      // Hit /api/auth/settings because the service worker explicitly bypasses /api/ routes
      // (avoiding false positives from cached /manifest.json).
      const res = await fetch(`/api/auth/settings?_ping=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller?.signal,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }, []);

  const handleRetry = useCallback(async () => {
    setChecking(true);
    setStatusNote('');
    const online = await verifyOnline();
    if (online) {
      setRestored(true);
      setStatusNote('Connection restored. Returning to music...');
      if (onRetry) {
        onRetry();
      } else {
        setTimeout(() => {
          router.replace('/musics');
        }, 400);
      }
      setChecking(false);
      return;
    }
    setStatusNote('Still offline. Check your Wi-Fi or mobile data and try again.');
    setChecking(false);
  }, [onRetry, router, verifyOnline]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = async () => {
      const reallyOnline = await verifyOnline();
      if (!reallyOnline) return;
      setRestored(true);
      setStatusNote('Connection restored.');
      if (mode === 'page') {
        setTimeout(() => {
          router.replace('/musics');
        }, 450);
      } else if (onRetry) {
        onRetry();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [mode, onRetry, router, verifyOnline]);

  return (
    <div
      className={`${
        mode === 'overlay'
          ? 'fixed inset-0 z-[190] overflow-y-auto'
          : 'min-h-screen'
      } bg-[#121212] text-white flex flex-col justify-between px-5 sm:px-8 py-5 sm:py-8`}
    >
      {/* Minimal Top Brand Header (Single Hairline Bottom Rule) */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo size={28} />
          <span className="text-sm sm:text-base font-black tracking-tight text-white">
            GaneshSpace <span className="text-[#1ed760]">Music</span>
          </span>
        </div>

        <span
          className={`font-mono text-[11px] font-bold uppercase tracking-[0.14em] ${
            restored ? 'text-[#1ed760]' : 'text-neutral-500'
          }`}
        >
          {restored ? 'ONLINE' : 'OFFLINE'}
        </span>
      </header>

      {/* Main Split Editorial Layout — Zero Cards, Zero Gradients, Zero Pills */}
      <main className="max-w-5xl w-full mx-auto my-auto py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left: Status & Actions */}
        <section className="lg:col-span-5 flex flex-col items-start text-left space-y-5">
          <div className="inline-flex items-center gap-2.5 text-[#1ed760]">
            <WifiOff size={20} strokeWidth={2.2} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
              {restored ? 'CONNECTED' : 'NO CONNECTION'}
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-[1.04]">
              {restored ? 'Back online.' : 'You are offline.'}
            </h1>
            <p className="text-sm sm:text-[15px] text-neutral-400 leading-relaxed max-w-sm">
              {restored
                ? 'Network is back. Opening GaneshSpace Music.'
                : 'No internet connection right now. Reconnect to stream tracks and lyrics, or pass the time below.'}
            </p>
          </div>

          {statusNote && (
            <p
              className={`text-xs font-medium border-l-2 pl-3 py-0.5 ${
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
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-[#1ed760] hover:bg-[#1fdf64] text-[#0a0a0a] text-sm font-bold transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={15} className={checking ? 'animate-spin' : ''} />
              <span>{checking ? 'Checking...' : 'Try Again'}</span>
            </button>

            {mode === 'page' ? (
              <Link
                href="/musics/library"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-white/20 hover:border-white/45 text-neutral-200 hover:text-white text-sm font-semibold transition"
              >
                <Library size={15} />
                <span>Library</span>
              </Link>
            ) : (
              onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded border border-white/20 hover:border-white/45 text-neutral-200 hover:text-white text-sm font-semibold transition cursor-pointer"
                >
                  <span>Dismiss</span>
                </button>
              )
            )}
          </div>

          {/* Flat Underline Game Switcher */}
          <div className="w-full pt-5 border-t border-white/10">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500 mb-3">
              While offline
            </p>
            <div className="flex items-center gap-6 border-b border-white/10">
              <button
                type="button"
                onClick={() => setActiveGame('tempo')}
                className={`pb-2.5 text-xs font-bold tracking-wide border-b-2 transition cursor-pointer ${
                  activeGame === 'tempo'
                    ? 'border-[#1ed760] text-white'
                    : 'border-transparent text-neutral-500 hover:text-neutral-300'
                }`}
              >
                <span className="font-mono text-[11px] opacity-60 mr-1.5">01</span>
                Tempo Run
              </button>
              <button
                type="button"
                onClick={() => setActiveGame('memory')}
                className={`pb-2.5 text-xs font-bold tracking-wide border-b-2 transition cursor-pointer ${
                  activeGame === 'memory'
                    ? 'border-[#1ed760] text-white'
                    : 'border-transparent text-neutral-500 hover:text-neutral-300'
                }`}
              >
                <span className="font-mono text-[11px] opacity-60 mr-1.5">02</span>
                Memory Beat
              </button>
            </div>
          </div>
        </section>

        {/* Right: Active Mini Game (Directly on #121212 Canvas) */}
        <section className="lg:col-span-7 w-full lg:border-l lg:border-white/10 lg:pl-10">
          {activeGame === 'tempo' ? <TempoRunGame /> : <MemoryBeatGame />}
        </section>
      </main>

      {/* Minimal Footer Rule */}
      <footer className="max-w-5xl w-full mx-auto border-t border-white/10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-500">
        <span>Streaming, search, and account sync resume automatically when online.</span>
        <span className="font-mono text-[11px] text-neutral-600">GS MUSIC</span>
      </footer>
    </div>
  );
}

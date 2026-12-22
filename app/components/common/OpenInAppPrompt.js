"use client";

import React, { useEffect, useState } from 'react';
import { ExternalLink, Smartphone } from 'lucide-react';
import BrandLogo from '../music/BrandLogo';

const DISMISS_KEY = 'gs_open_in_app_dismissed_v1';
const APP_PACKAGE = 'com.ganeshspace.musics';
const FALLBACK_RELEASES_URL = 'https://github.com/ganeshkaity/GaneshSpace-Musics/releases/latest';

function isAndroidPhoneBrowser() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isMobile = /Mobile/i.test(ua) || window.innerWidth <= 900;
  if (!isAndroid || !isMobile) return false;

  // Never show inside Capacitor native app, Android WebView, or installed TWA/PWA standalone mode
  if (window.Capacitor?.isNativePlatform?.()) return false;
  if (document.referrer && document.referrer.startsWith('android-app://')) return false;
  if (window.matchMedia?.('(display-mode: standalone)')?.matches) return false;
  if (navigator.standalone === true) return false;

  return true;
}

export default function OpenInAppPrompt() {
  const [visible, setVisible] = useState(false);
  const [apkUrl, setApkUrl] = useState(FALLBACK_RELEASES_URL);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!isAndroidPhoneBrowser()) return undefined;

    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === '1') return undefined;
    } catch {}

    // Fetch latest APK download URL silently for fallback if the app isn't installed yet
    fetch('/api/auth/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const url = d?.settings?.apkDownloadUrl || d?.apkDownloadUrl || '';
        if (typeof url === 'string' && url.startsWith('http')) {
          setApkUrl(url);
        }
      })
      .catch(() => {});

    const timer = setTimeout(() => setVisible(true), 450);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!visible || typeof document === 'undefined') return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [visible]);

  if (!visible) return null;

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {}
    setVisible(false);
  };

  const handleOpenInApp = () => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {}
    const host = window.location.host || 'ganeshspacemusics.vercel.app';
    const pathAndQuery = `${window.location.pathname || '/musics'}${window.location.search || ''}`;
    const fallbackEncoded = encodeURIComponent(apkUrl || FALLBACK_RELEASES_URL);
    // Android Chrome intent URL: opens com.ganeshspace.musics directly if installed, else redirects to APK download
    const intentUrl = `intent://${host}${pathAndQuery}#Intent;scheme=https;package=${APP_PACKAGE};S.browser_fallback_url=${fallbackEncoded};end`;
    setVisible(false);
    window.location.href = intentUrl;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Open in GaneshSpace Music App"
      className="fixed inset-0 z-[270] bg-[#121212] text-white flex flex-col items-center justify-between px-6 py-10 overflow-y-auto overscroll-contain no-scrollbar"
      style={{
        background:
          'radial-gradient(ellipse 90% 45% at 50% 0%, rgba(30, 215, 96, 0.18) 0%, rgba(18, 18, 18, 0) 70%), #121212',
      }}
    >
      <div className="h-4 shrink-0" aria-hidden="true" />

      <div className="w-full max-w-sm flex flex-col items-center text-center my-auto space-y-6">
        <div className="relative flex items-center justify-center">
          <div className="w-24 h-24 rounded-3xl bg-[#1a1a1a] border border-white/10 shadow-[0_18px_50px_rgba(0,0,0,0.65)] flex items-center justify-center">
            <BrandLogo size={58} />
          </div>
          <span
            className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full bg-[#1ed760] text-[#0a0a0a] flex items-center justify-center shadow-lg"
            aria-hidden="true"
          >
            <Smartphone size={16} strokeWidth={2.5} />
          </span>
        </div>

        <div className="space-y-2.5 pt-2">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Open in <span className="text-[#1ed760]">GS Music</span>
          </h2>
          <p className="text-sm sm:text-[15px] text-neutral-300 leading-relaxed max-w-xs mx-auto">
            Get uninterrupted screen-off playback, lock-screen controls, native push alerts, and a
            faster experience in the Android app.
          </p>
        </div>

        <div className="w-full max-w-[260px] flex flex-col items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleOpenInApp}
            className="w-full px-6 py-3.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-[#0a0a0a] text-sm font-bold transition cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <ExternalLink size={16} />
            <span>Open in App</span>
          </button>

          <button
            type="button"
            onClick={dismiss}
            className="px-6 py-2.5 text-sm font-semibold text-white/90 hover:text-white transition cursor-pointer"
          >
            Continue in browser
          </button>
        </div>
      </div>

      <p className="max-w-xs text-center text-xs text-neutral-400 leading-relaxed pt-8 shrink-0">
        Don&apos;t have the app yet? Tapping <strong className="text-white">Open in App</strong>{' '}
        will take you straight to the latest download.
      </p>
    </div>
  );
}

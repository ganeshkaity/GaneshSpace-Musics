"use client";

import React, { useEffect, useState } from 'react';
import { readAndSyncTwaMeta } from './TwaUpdateGate';

export const OPEN_BATTERY_MODAL_EVENT = 'gs_open_battery_modal';
export const BATTERY_SETTINGS_INTENT_URL =
  'intent://battery-settings#Intent;scheme=gsmusic;package=com.ganeshspace.musics;end';

export function buildOpenInTwaIntentUrl(path = '/') {
  if (typeof window === 'undefined') {
    return `intent://ganeshspacemusics.vercel.app${path}#Intent;scheme=https;package=com.ganeshspace.musics;end`;
  }
  const host = window.location.host || 'ganeshspacemusics.vercel.app';
  const safePath = path.startsWith('/') ? path : `/${path}`;
  return `intent://${host}${safePath}#Intent;scheme=https;package=com.ganeshspace.musics;end`;
}

export function openBackgroundActivityModal() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(OPEN_BATTERY_MODAL_EVENT));
}

export function isMobileUserAgent() {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

export function isAndroidUserAgent() {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export function isRunningInStandaloneOrTwa() {
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem('gs_is_twa_v1') === '1') return true;
    if (
      typeof document !== 'undefined' &&
      document.referrer?.startsWith('android-app://com.ganeshspace.musics')
    ) {
      return true;
    }
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
        window.matchMedia?.('(display-mode: minimal-ui)').matches ||
        window.matchMedia?.('(display-mode: fullscreen)').matches ||
        window.navigator?.standalone === true
    );
  } catch {
    return false;
  }
}

/**
 * Shared hook that exposes:
 * - isTwa: running inside the Android TWA wrapper
 * - isBatteryRestricted: TWA reported battery optimization is restricting background playback
 * - isAndroidBrowser: running in a regular Android browser (not TWA / standalone)
 * - isTwaInstalled: getInstalledRelatedApps() confirmed com.ganeshspace.musics is installed
 */
export function useTwaEnvironment() {
  const [env, setEnv] = useState({
    ready: false,
    isTwa: false,
    isBatteryRestricted: false,
    isAndroidBrowser: false,
    isTwaInstalled: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let active = true;
    let detectedTwaInstalled = false;

    const compute = () => {
      const meta = readAndSyncTwaMeta();
      const standalone = isRunningInStandaloneOrTwa();
      const isTwa = Boolean(meta.isTwa);
      const isAndroid = isAndroidUserAgent();
      const isAndroidBrowser = isAndroid && !isTwa && !standalone;

      if (!active) return;
      setEnv({
        ready: true,
        isTwa,
        isBatteryRestricted: isTwa && meta.batteryStatus === 'restricted',
        isAndroidBrowser,
        isTwaInstalled: detectedTwaInstalled,
      });
    };

    compute();

    if (
      isAndroidUserAgent() &&
      typeof navigator !== 'undefined' &&
      typeof navigator.getInstalledRelatedApps === 'function'
    ) {
      navigator
        .getInstalledRelatedApps()
        .then((apps) => {
          if (!active || !Array.isArray(apps)) return;
          const found = apps.some(
            (app) => app?.id === 'com.ganeshspace.musics' || app?.platform === 'play'
          );
          if (found) {
            detectedTwaInstalled = true;
            compute();
          }
        })
        .catch(() => {});
    }

    const onTwaUpdate = () => compute();
    window.addEventListener('gs_twa_status_updated', onTwaUpdate);
    return () => {
      active = false;
      window.removeEventListener('gs_twa_status_updated', onTwaUpdate);
    };
  }, []);

  return env;
}

/**
 * Global full-screen "Allow Background Playback" consent modal matching
 * LauncherActivity.java's flat #121212 / #1ed760 design.
 * Opened via openBackgroundActivityModal() from player or profile warnings.
 */
export default function BackgroundActivityModal() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_BATTERY_MODAL_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_BATTERY_MODAL_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Allow Background Playback"
      className="fixed inset-0 z-[290] bg-[#121212] text-white flex flex-col justify-between px-6 py-8 overflow-y-auto"
    >
      {/* Top quiet animated equalizer bars in #1ed760 */}
      <div className="flex-1 flex items-center justify-start max-w-md w-full mx-auto min-h-[120px]">
        <div className="flex items-end gap-1.5 h-12" aria-hidden="true">
          {[0.45, 0.9, 0.65, 1, 0.55, 0.85, 0.5].map((scale, idx) => (
            <span
              key={idx}
              className="w-1.5 rounded-sm bg-[#1ed760] gs-eq-bar"
              style={{
                height: `${Math.round(scale * 42)}px`,
                animationDelay: `${idx * 0.14}s`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Bottom flat content block (zero boxes, zero gradients, zero pills) */}
      <div className="max-w-md w-full mx-auto flex flex-col space-y-4">
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1ed760]">
            Background Playback
          </p>
          <h2 className="text-[26px] sm:text-3xl font-bold tracking-tight text-white leading-[1.08]">
            Allow Background Playback
          </h2>
          <p className="text-[15px] text-neutral-300 leading-relaxed">
            Allowing background activity helps GS Music continue playing music in the
            background and reduces playback interruptions when the screen turns off.
          </p>
        </div>

        <div className="border-t border-white/10 pt-4 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
            Steps
          </p>
          <p className="text-[13px] font-semibold text-white">
            App Info → Battery Usage → Allow Background Activity
          </p>
          <p className="text-xs text-neutral-400 leading-relaxed">
            Tap Open Settings, follow the path above, then return to GS Music.
          </p>
        </div>

        <div className="pt-3 flex flex-col gap-2">
          <a
            href={BATTERY_SETTINGS_INTENT_URL}
            onClick={() => setOpen(false)}
            className="w-full h-12 rounded-md bg-[#1ed760] hover:bg-[#1fdf64] active:scale-[0.99] text-[#0a0a0a] text-[15px] font-bold inline-flex items-center justify-center transition"
          >
            Open Settings
          </a>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-full h-11 text-sm font-medium text-neutral-300 hover:text-white transition cursor-pointer"
          >
            Later
          </button>
        </div>
      </div>

      <style jsx>{`
        .gs-eq-bar {
          transform-origin: bottom;
          animation: gsEqPulse 1.15s ease-in-out infinite;
        }
        @keyframes gsEqPulse {
          0%,
          100% {
            transform: scaleY(0.35);
            opacity: 0.65;
          }
          50% {
            transform: scaleY(1);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
}

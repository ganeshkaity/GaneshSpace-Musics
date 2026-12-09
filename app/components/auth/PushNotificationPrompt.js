"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Loader2, Music2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getCookieConsentState } from './CookieConsentBanner';
import {
  getPushConsentState,
  registerDeviceForPush,
  setPushConsentState,
  subscribeForegroundPush,
} from '../../lib/notifications/fcmClient';

const HEARTBEAT_STORAGE_KEY = 'gs_push_last_heartbeat_at';
const HEARTBEAT_INTERVAL_MS = 15 * 60 * 1000;

export default function PushNotificationPrompt() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || '';

  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return undefined;

    let showTimer = null;

    const evaluatePrompt = () => {
      const cookieConsent = getCookieConsentState();
      if (!cookieConsent) {
        setVisible(false);
        return;
      }

      const pushConsent = getPushConsentState();
      if (Notification.permission === 'granted') {
        if (!pushConsent || pushConsent.status !== 'granted') {
          registerDeviceForPush({ uid }).catch(() => {});
        }
        setVisible(false);
        return;
      }

      if (Notification.permission === 'denied' || pushConsent) {
        setVisible(false);
        return;
      }

      if (showTimer) clearTimeout(showTimer);
      showTimer = setTimeout(() => {
        setVisible(true);
      }, 750);
    };

    evaluatePrompt();

    const onCookieUpdated = () => evaluatePrompt();
    const onPushUpdated = () => evaluatePrompt();

    window.addEventListener('gs_cookie_consent_updated', onCookieUpdated);
    window.addEventListener('gs_push_consent_updated', onPushUpdated);
    return () => {
      if (showTimer) clearTimeout(showTimer);
      window.removeEventListener('gs_cookie_consent_updated', onCookieUpdated);
      window.removeEventListener('gs_push_consent_updated', onPushUpdated);
    };
  }, [uid]);

  if (!visible) return null;

  const handleAllow = async () => {
    setBusy(true);
    setErrMsg('');
    try {
      await registerDeviceForPush({ uid });
      setVisible(false);
    } catch (err) {
      setErrMsg(err?.message || 'Unable to enable notifications.');
      setBusy(false);
    }
  };

  const handleDecline = () => {
    setPushConsentState('declined');
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Push Notification Consent"
      className="fixed bottom-24 md:bottom-6 right-3 sm:right-6 left-3 sm:left-auto sm:max-w-sm z-[150] bg-[#161a17] border border-white/15 rounded-xl p-4 sm:p-5 shadow-2xl space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center shrink-0">
            <Bell size={18} />
          </span>
          <div>
            <h3 className="text-sm font-bold text-white">Enable Push Notifications?</h3>
            <p className="text-[11px] text-neutral-400">
              Song drops, catchy mood vibes &amp; visual banners
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDecline}
          className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          aria-label="Dismiss notification prompt"
        >
          <X size={16} />
        </button>
      </div>

      <p className="text-xs text-neutral-300 leading-relaxed">
        Allow GaneshSpace Music to send occasional personalized music alerts to this device. You can
        manage devices and preferences anytime in{' '}
        <Link href="/setting" className="text-[#1ed760] underline">
          Account Settings
        </Link>
        .
      </p>

      {errMsg && <p className="text-xs text-rose-300">{errMsg}</p>}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={handleDecline}
          disabled={busy}
          className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-neutral-200 transition cursor-pointer"
        >
          Not Now
        </button>
        <button
          type="button"
          onClick={handleAllow}
          disabled={busy}
          className="px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          {busy && <Loader2 size={13} className="animate-spin" />}
          <span>Allow Notifications</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Mounted globally in root layout to show foreground FCM push banners & trigger random push heartbeat checks.
 */
export function PushNotificationRuntime() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || '';
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let unsubscribe = () => {};
    let hideTimer = null;

    const presentForegroundPush = async ({ title, body, image, url, tag }) => {
      setToast({ title, body, image, url });
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setToast(null), 9000);

      // Also display in native OS/mobile notification tray when tab is open in foreground
      try {
        if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
          const swReg =
            regs.find((r) => (r.active?.scriptURL || '').includes('firebase-messaging-sw.js')) ||
            regs[0] ||
            (await navigator.serviceWorker.getRegistration('/'));
          if (swReg?.showNotification) {
            await swReg.showNotification(title, {
              body,
              icon: '/icons/icon-192x192.png',
              badge: '/icons/icon-96x96.png',
              tag: tag || `gs_push_${title.slice(0, 24)}`,
              ...(image ? { image } : {}),
              data: { url: url || '/musics' },
            });
          }
        }
      } catch {}
    };

    const attachListener = () => {
      if (typeof unsubscribe === 'function') unsubscribe();
      unsubscribe = () => {};
      if ('Notification' in window && Notification.permission === 'granted') {
        const consent = getPushConsentState();
        if (!consent || consent.status === 'granted') {
          subscribeForegroundPush((payload) => {
            const title =
              payload?.notification?.title || payload?.data?.title || 'GaneshSpace Music';
            const body = payload?.notification?.body || payload?.data?.body || '';
            const image = payload?.notification?.image || payload?.data?.image || '';
            const url = payload?.fcmOptions?.link || payload?.data?.url || '/musics';
            presentForegroundPush({ title, body, image, url });
          })
            .then((unsub) => {
              if (typeof unsub === 'function') unsubscribe = unsub;
            })
            .catch(() => {});
        }
      }
    };

    attachListener();

    const onConsentUpdated = () => attachListener();
    const onDirectPreview = (evt) => {
      if (evt?.detail?.title) presentForegroundPush(evt.detail);
    };

    window.addEventListener('gs_push_consent_updated', onConsentUpdated);
    window.addEventListener('gs_show_push_preview', onDirectPreview);

    const pingHeartbeat = (forceCheck = false) => {
      try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (!forceCheck && document.hidden) return;
        const last = Number(window.localStorage.getItem(HEARTBEAT_STORAGE_KEY) || 0);
        const nextScheduled = Number(window.localStorage.getItem('gs_push_next_trigger_at') || 0);
        const isOverdue = nextScheduled > 0 && Date.now() >= nextScheduled;
        if (!forceCheck && !isOverdue && Date.now() - last < HEARTBEAT_INTERVAL_MS) return;

        window.localStorage.setItem(HEARTBEAT_STORAGE_KEY, String(Date.now()));
        fetch('/api/notifications/heartbeat', { method: 'POST' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.nextTriggerAt) {
              window.localStorage.setItem('gs_push_next_trigger_at', String(d.nextTriggerAt));
            }
          })
          .catch(() => {});
      } catch {}
    };

    const onOnlineReconnect = () => {
      // As soon as any device comes back online, immediately check & flush any queued/overdue push to all devices
      pingHeartbeat(true);
    };
    window.addEventListener('online', onOnlineReconnect);

    const initTimer = setTimeout(() => pingHeartbeat(true), 4000);
    const interval = setInterval(() => pingHeartbeat(false), 5 * 60 * 1000);

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
      if (hideTimer) clearTimeout(hideTimer);
      clearTimeout(initTimer);
      clearInterval(interval);
      window.removeEventListener('online', onOnlineReconnect);
      window.removeEventListener('gs_push_consent_updated', onConsentUpdated);
      window.removeEventListener('gs_show_push_preview', onDirectPreview);
    };
  }, [uid]);

  if (!toast) return null;

  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[240] bg-[#161a17] border border-[#1ed760]/40 rounded-xl shadow-2xl overflow-hidden">
      {toast.image && (
        <Link href={toast.url || '/musics'} onClick={() => setToast(null)} className="block">
          <img src={toast.image} alt={toast.title} className="w-full h-36 object-cover" />
        </Link>
      )}
      <div className="p-3.5 flex items-start gap-3">
        <span className="w-8 h-8 rounded-lg bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center shrink-0 mt-0.5">
          <Music2 size={16} />
        </span>
        <Link href={toast.url || '/musics'} onClick={() => setToast(null)} className="flex-1 min-w-0">
          <p className="text-xs font-bold text-white truncate">{toast.title}</p>
          {toast.body && (
            <p className="text-[11px] text-neutral-300 mt-0.5 line-clamp-2">{toast.body}</p>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setToast(null)}
          className="p-1 rounded text-neutral-400 hover:text-white cursor-pointer"
          aria-label="Close notification"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

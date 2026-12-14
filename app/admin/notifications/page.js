"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Send } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import { AdminRowsSkeleton } from '../../components/admin/AdminSkeletons';
import { adminFetch, formatAdminDate } from '../../lib/admin/adminClient';

export default function AdminNotificationsPage() {
  const [devices, setDevices] = useState([]);
  const [scheduler, setScheduler] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/notifications');
      setDevices(Array.isArray(res.devices) ? res.devices : []);
      setScheduler(res.scheduler || null);
    } catch (err) {
      setError(err?.message || 'Failed to load notifications data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const triggerBroadcast = async (withBanner) => {
    setDispatching(true);
    setMessage('');
    setError('');
    try {
      const res = await adminFetch('/api/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({ withBanner }),
      });
      const r = res?.result || {};
      setMessage(
        `Sent to ${r.sentCount ?? 0} device(s), ${r.failedCount ?? 0} failed. Title: "${
          r.title || 'AI Notification'
        }" (${r.modelUsed || 'ai'})`
      );
      loadData();
    } catch (err) {
      setError(err?.message || 'Failed to dispatch broadcast.');
    } finally {
      setDispatching(false);
    }
  };

  const toggleDevice = async (d) => {
    try {
      await adminFetch('/api/admin/notifications', {
        method: 'PATCH',
        body: JSON.stringify({ tokenHash: d.tokenHash, enabled: !d.enabled }),
      });
      setDevices((prev) =>
        prev.map((item) =>
          item.tokenHash === d.tokenHash ? { ...item, enabled: !d.enabled } : item
        )
      );
    } catch (err) {
      setError(err?.message || 'Failed to update device.');
    }
  };

  const removeDevice = async (tokenHash) => {
    try {
      await adminFetch(`/api/admin/notifications?tokenHash=${encodeURIComponent(tokenHash)}`, {
        method: 'DELETE',
      });
      setDevices((prev) => prev.filter((item) => item.tokenHash !== tokenHash));
    } catch (err) {
      setError(err?.message || 'Failed to remove token.');
    }
  };

  return (
    <AdminGuard>
      <AdminShell
        title="Push Notifications & Devices"
        subtitle="Manage registered FCM devices, scheduler status, and live AI push broadcasts"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={dispatching}
              onClick={() => triggerBroadcast(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Send size={13} />
              <span>{dispatching ? 'Sending...' : 'Send AI Text Push'}</span>
            </button>
            <button
              type="button"
              disabled={dispatching}
              onClick={() => triggerBroadcast(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/25 hover:border-[#1ed760] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Send size={13} />
              <span>Send AI Banner Push</span>
            </button>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 hover:border-white text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        }
      >
        {error && (
          <div className="mb-5 border-l-2 border-rose-500 pl-3 py-1 text-xs sm:text-sm text-rose-400">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-5 border-l-2 border-[#1ed760] pl-3 py-1 text-xs sm:text-sm text-white">
            {message}
          </div>
        )}

        {/* Scheduler Summary */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 pb-6 border-b border-white/10 text-xs sm:text-sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Active Devices
            </p>
            <p className="text-2xl font-bold text-[#1ed760] mt-1 tabular-nums">
              {devices.filter((d) => d.enabled).length} / {devices.length}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Next Scheduled Push
            </p>
            <p className="text-xs sm:text-sm font-semibold text-white mt-2">
              {scheduler?.nextTriggerAt
                ? formatAdminDate(new Date(scheduler.nextTriggerAt).toISOString())
                : 'Not scheduled yet'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Last Sent
            </p>
            <p className="text-xs sm:text-sm font-semibold text-white mt-2">
              {scheduler?.lastSentAt ? formatAdminDate(scheduler.lastSentAt) : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Last Song Featured
            </p>
            <p className="text-xs sm:text-sm font-semibold text-neutral-200 mt-2 truncate">
              {scheduler?.lastSongTitle || '—'}
            </p>
          </div>
        </section>

        {/* Registered Devices Table */}
        <section className="pt-6">
          <h2 className="text-sm font-bold text-white mb-3">
            Registered Push Endpoints ({devices.length})
          </h2>
          {loading && devices.length === 0 ? (
            <AdminRowsSkeleton rows={5} />
          ) : devices.length === 0 ? (
            <p className="py-8 text-xs text-neutral-500">No push notification tokens registered yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-500">
                    <th className="py-2.5 pr-3 font-semibold">Device</th>
                    <th className="py-2.5 pr-3 font-semibold">User UID</th>
                    <th className="py-2.5 pr-3 font-semibold">Status</th>
                    <th className="py-2.5 pr-3 font-semibold hidden sm:table-cell">Last Updated</th>
                    <th className="py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {devices.map((d) => (
                    <tr key={d.tokenHash} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-white">{d.deviceName}</p>
                        <p className="text-[11px] font-mono text-neutral-500">{d.platform}</p>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-neutral-300">
                        {d.uid ? (
                          <Link
                            href={`/admin/users?q=${encodeURIComponent(d.uid)}`}
                            className="hover:text-[#1ed760]"
                          >
                            {d.uid}
                          </Link>
                        ) : (
                          'Anonymous'
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs">
                        <span className={d.enabled ? 'text-[#1ed760]' : 'text-neutral-500'}>
                          {d.enabled ? 'ENABLED' : 'DISABLED'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-neutral-400 text-xs hidden sm:table-cell whitespace-nowrap">
                        {formatAdminDate(d.updatedAt)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-3 text-xs">
                        <button
                          type="button"
                          onClick={() => toggleDevice(d)}
                          className="text-neutral-300 hover:text-[#1ed760] font-semibold cursor-pointer"
                        >
                          {d.enabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDevice(d.tokenHash)}
                          className="text-rose-400 hover:text-rose-300 font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </AdminShell>
    </AdminGuard>
  );
}

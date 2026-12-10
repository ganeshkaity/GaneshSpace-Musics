"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import AdminGuard from './AdminGuard';
import AdminShell from './AdminShell';
import {
  adminFetch,
  formatAdminDate,
  formatHoursMinutes,
  formatShortDate,
} from '../../lib/admin/adminClient';
import { formatCompactCount } from '../../lib/music/matchers';

function statusTextClass(status) {
  switch (status) {
    case 'open':
      return 'text-amber-400';
    case 'in_progress':
      return 'text-[#1ed760]';
    case 'resolved':
      return 'text-neutral-300';
    default:
      return 'text-neutral-500';
  }
}

export default function AdminDashboardView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/overview');
      setData(res);
    } catch (err) {
      setError(err?.message || 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const m = data?.metrics || {};

  return (
    <AdminGuard>
      <AdminShell
        title="Overview Dashboard"
        subtitle={
          data
            ? `Live snapshot for ${data.dailyKey} (Week ${data.weeklyKey})`
            : 'Platform metrics, user activity, trends, and concerns'
        }
        actions={
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 hover:border-[#1ed760] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        }
      >
        {error && (
          <div className="mb-6 border-l-2 border-rose-500 pl-3 py-1 text-xs sm:text-sm text-rose-400">
            {error}
          </div>
        )}

        {/* Top Flat KPI Row (Zero containers, hairline separation) */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-6 gap-x-6 pb-7 border-b border-white/10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Total Users
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {loading && !data ? '—' : m.totalUsers ?? 0}
            </p>
            <p className="text-xs text-[#1ed760] mt-1">
              +{m.newSignupsToday ?? 0} today · {m.adminCount ?? 0} admin
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Plays Today
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-[#1ed760] mt-1 tabular-nums">
              {loading && !data ? '—' : formatCompactCount(m.playsToday || 0)}
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              {m.uniqueListenersToday ?? 0} active listeners
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Streamed Today
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {loading && !data ? '—' : formatHoursMinutes(m.listenedSecToday)}
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              {formatCompactCount(m.playsWeekly || 0)} plays this week
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Open Concerns
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {loading && !data ? '—' : m.openConcernsCount ?? 0}
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              {m.totalConcerns ?? 0} total submissions
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Push Devices
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {loading && !data ? '—' : m.enabledPushDevices ?? 0}
            </p>
            <p className="text-xs text-neutral-400 mt-1">
              of {m.totalPushDevices ?? 0} registered · {m.bannedCount ?? 0} banned
            </p>
          </div>
        </section>

        {/* Two-Column Clean Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 py-7 border-b border-white/10">
          {/* Today's Top Trending Tracks */}
          <section className="min-w-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <h2 className="text-sm sm:text-base font-bold text-white">Today&apos;s Top Tracks</h2>
              <Link
                href="/admin/todays-trend"
                className="text-xs font-semibold text-[#1ed760] hover:underline"
              >
                Full Report &rarr;
              </Link>
            </div>

            {loading && !data ? (
              <p className="py-6 text-xs text-neutral-500">Loading trend data...</p>
            ) : (data?.topDailySongs || []).length === 0 ? (
              <p className="py-6 text-xs text-neutral-500">No verified plays recorded today yet.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {data.topDailySongs.map((song, idx) => (
                  <div
                    key={song.id || idx}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-right font-mono text-xs text-neutral-500 shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{song.title}</p>
                        <p className="text-xs text-neutral-400 truncate">
                          {song.primaryArtistsText || song.subtitle || 'Unknown Artist'} ·{' '}
                          <span className="uppercase">{song.language || 'hindi'}</span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-[#1ed760] tabular-nums">
                        {song.playCount || 0} plays
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {formatHoursMinutes(song.totalSeconds)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Latest Concerns */}
          <section className="min-w-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <h2 className="text-sm sm:text-base font-bold text-white">Latest User Concerns</h2>
              <Link
                href="/admin/concerns"
                className="text-xs font-semibold text-[#1ed760] hover:underline"
              >
                Manage Concerns &rarr;
              </Link>
            </div>

            {loading && !data ? (
              <p className="py-6 text-xs text-neutral-500">Loading concerns...</p>
            ) : (data?.recentConcerns || []).length === 0 ? (
              <p className="py-6 text-xs text-neutral-500">No support or privacy concerns submitted yet.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {data.recentConcerns.map((c) => (
                  <div key={c.id || c.referenceId} className="py-2.5 space-y-1 text-xs sm:text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-white truncate">
                        {c.subject || c.category || 'Concern'}
                      </p>
                      <span
                        className={`text-[11px] font-mono uppercase shrink-0 ${statusTextClass(
                          c.status || 'open'
                        )}`}
                      >
                        {(c.status || 'open').replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
                      <span className="truncate">
                        {c.name} ({c.email})
                      </span>
                      <span className="text-[11px] text-neutral-500 shrink-0">
                        {formatShortDate(c.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Recent Signups Table */}
        <section className="pt-7">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <h2 className="text-sm sm:text-base font-bold text-white">Recent Accounts</h2>
            <Link
              href="/admin/users"
              className="text-xs font-semibold text-[#1ed760] hover:underline"
            >
              All Users &rarr;
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-500">
                  <th className="py-2.5 pr-4 font-semibold">User</th>
                  <th className="py-2.5 pr-4 font-semibold">Email / Phone</th>
                  <th className="py-2.5 pr-4 font-semibold">Role</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {(data?.recentSignups || []).map((u) => (
                  <tr key={u.uid} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-4 font-semibold text-white whitespace-nowrap">
                      {u.displayName}
                    </td>
                    <td className="py-2.5 pr-4 text-neutral-300 whitespace-nowrap">
                      {u.email || u.phoneNumber || u.uid}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap font-mono text-xs">
                      <span className={u.isAdmin ? 'text-[#1ed760]' : 'text-neutral-400'}>
                        {u.isAdmin ? 'ADMIN' : 'USER'}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap font-mono text-xs">
                      <span className={u.banned ? 'text-rose-400' : 'text-neutral-300'}>
                        {u.banned ? 'BANNED' : 'ACTIVE'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-neutral-500 whitespace-nowrap text-xs">
                      {formatAdminDate(u.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </AdminShell>
    </AdminGuard>
  );
}

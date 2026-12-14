"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import { AdminRowsSkeleton } from '../../components/admin/AdminSkeletons';
import {
  adminFetch,
  formatAdminDate,
  formatHoursMinutes,
} from '../../lib/admin/adminClient';
import { formatCompactCount } from '../../lib/music/matchers';

export default function AdminTodaysTrendPage() {
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [range, setRange] = useState('daily'); // daily | weekly
  const [language, setLanguage] = useState('all');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrends = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        date: dateInput,
        range,
        language,
      });
      const res = await adminFetch(`/api/admin/trends?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err?.message || 'Failed to load trend data.');
    } finally {
      setLoading(false);
    }
  }, [dateInput, range, language]);

  useEffect(() => {
    loadTrends();
  }, [loadTrends]);

  const s = data?.summary || {};

  return (
    <AdminGuard>
      <AdminShell
        title="Today's Trend & Play Analytics"
        subtitle={
          range === 'weekly'
            ? `Aggregated weekly trends (${data?.weeklyKey || ''})`
            : `Verified play metrics for ${data?.date || dateInput}`
        }
        actions={
          <button
            type="button"
            onClick={loadTrends}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 hover:border-[#1ed760] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        }
      >
        {error && (
          <div className="mb-5 border-l-2 border-rose-500 pl-3 py-1 text-xs sm:text-sm text-rose-400">
            {error}
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setRange('daily')}
                className={`pb-1 font-semibold border-b-2 transition cursor-pointer ${
                  range === 'daily'
                    ? 'border-[#1ed760] text-white'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                Daily View
              </button>
              <button
                type="button"
                onClick={() => setRange('weekly')}
                className={`pb-1 font-semibold border-b-2 transition cursor-pointer ${
                  range === 'weekly'
                    ? 'border-[#1ed760] text-white'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                Weekly View
              </button>
            </div>

            {range === 'daily' && (
              <input
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none px-2.5 py-1.5 text-xs text-white"
              />
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="trend-lang" className="text-neutral-400">
              Language:
            </label>
            <select
              id="trend-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none px-2.5 py-1.5 text-xs text-white capitalize"
            >
              <option value="all">All Languages</option>
              {(data?.availableLanguages || []).map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Metrics */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-6 border-b border-white/10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Total Plays
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-[#1ed760] mt-1 tabular-nums">
              {loading && !data ? '—' : formatCompactCount(s.totalPlays || 0)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Time Streamed
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {loading && !data ? '—' : formatHoursMinutes(s.totalSeconds)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Unique Songs
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
              {loading && !data ? '—' : s.uniqueSongs ?? 0}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Top Language
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-1 capitalize">
              {loading && !data ? '—' : s.topLanguage || '—'}
            </p>
          </div>
        </section>

        {/* Language Share Bars */}
        {(data?.languages || []).length > 0 && (
          <section className="py-6 border-b border-white/10">
            <h2 className="text-sm font-bold text-white mb-4">Plays by Language</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-3">
              {data.languages.map((item) => (
                <div key={item.language} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="capitalize font-semibold text-white">{item.language}</span>
                    <span className="text-neutral-400 tabular-nums">
                      {item.plays} plays ({item.sharePct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-white/10">
                    <div
                      className="h-full bg-[#1ed760]"
                      style={{ width: `${Math.max(4, item.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Ranked Songs Table */}
        <section className="py-6 border-b border-white/10">
          <h2 className="text-sm font-bold text-white mb-3">
            Trending Leaderboard ({data?.songs?.length || 0})
          </h2>
          {loading && !data ? (
            <AdminRowsSkeleton rows={8} showRank />
          ) : (data?.songs || []).length === 0 ? (
            <p className="py-6 text-xs text-neutral-500">No verified plays for this date and filter.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-500">
                    <th className="py-2.5 pr-3 font-semibold">#</th>
                    <th className="py-2.5 pr-3 font-semibold">Track</th>
                    <th className="py-2.5 pr-3 font-semibold hidden md:table-cell">Album</th>
                    <th className="py-2.5 pr-3 font-semibold">Lang</th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Plays</th>
                    <th className="py-2.5 font-semibold text-right">Listen Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {data.songs.map((song, idx) => (
                    <tr key={song.id || idx} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3 font-mono text-xs text-neutral-500">{idx + 1}</td>
                      <td className="py-2.5 pr-3">
                        <Link
                          href={`/musics/song/${encodeURIComponent(song.id)}`}
                          className="font-semibold text-white hover:text-[#1ed760] transition block truncate max-w-[210px] sm:max-w-[300px]"
                        >
                          {song.title}
                        </Link>
                        <span className="text-xs text-neutral-400 truncate block max-w-[210px] sm:max-w-[300px]">
                          {song.primaryArtistsText || song.subtitle || 'Unknown Artist'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-neutral-400 hidden md:table-cell truncate max-w-[180px]">
                        {song.albumName || '—'}
                      </td>
                      <td className="py-2.5 pr-3 uppercase font-mono text-xs text-neutral-400">
                        {song.language || 'hindi'}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold text-[#1ed760] tabular-nums">
                        {song.playCount || 0}
                      </td>
                      <td className="py-2.5 text-right text-neutral-400 tabular-nums whitespace-nowrap">
                        {formatHoursMinutes(song.totalSeconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Play Events Log */}
        <section className="pt-6">
          <h2 className="text-sm font-bold text-white mb-3">Recent Play Stream</h2>
          {(data?.recentEvents || []).length === 0 ? (
            <p className="py-4 text-xs text-neutral-500">No recent individual play events recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-500">
                    <th className="py-2 pr-3 font-semibold">Song</th>
                    <th className="py-2 pr-3 font-semibold">Listener UID</th>
                    <th className="py-2 pr-3 font-semibold">Duration</th>
                    <th className="py-2 font-semibold text-right">Played At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {data.recentEvents.map((ev, idx) => (
                    <tr key={ev.id || `${ev.songId}-${idx}`} className="hover:bg-white/[0.02]">
                      <td className="py-2 pr-3 text-white font-medium truncate max-w-[220px]">
                        {ev.title || ev.songId}
                      </td>
                      <td className="py-2 pr-3 font-mono text-neutral-400 truncate max-w-[160px]">
                        <Link
                          href={`/admin/users?q=${encodeURIComponent(ev.userId || '')}`}
                          className="hover:text-[#1ed760]"
                        >
                          {ev.userId}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 text-neutral-300">{ev.listenedSeconds || 0}s</td>
                      <td className="py-2 text-right text-neutral-500 whitespace-nowrap">
                        {formatAdminDate(ev.playedAt)}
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

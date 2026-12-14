"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Search, X } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import { AdminRowsSkeleton } from '../../components/admin/AdminSkeletons';
import { adminFetch, formatAdminDate } from '../../lib/admin/adminClient';

const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'closed', label: 'Closed' },
];

function getStatusColor(status) {
  switch (status) {
    case 'open':
      return 'text-amber-400';
    case 'in_progress':
      return 'text-[#1ed760]';
    case 'resolved':
      return 'text-neutral-200';
    default:
      return 'text-neutral-500';
  }
}

export default function AdminConcernsPage() {
  const [concerns, setConcerns] = useState([]);
  const [counts, setCounts] = useState({ all: 0, open: 0, in_progress: 0, resolved: 0, closed: 0 });
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedId, setSelectedId] = useState('');
  const [editStatus, setEditStatus] = useState('open');
  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const loadConcerns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/concerns');
      setConcerns(Array.isArray(res.concerns) ? res.concerns : []);
      if (res.counts) setCounts(res.counts);
    } catch (err) {
      setError(err?.message || 'Failed to load concerns.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConcerns();
  }, [loadConcerns]);

  const selectConcern = (c) => {
    const cid = c.id || c.referenceId;
    setSelectedId(cid);
    setEditStatus(c.status || 'open');
    setEditNote(c.adminNote || '');
    setFeedback('');
  };

  const filteredConcerns = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return concerns.filter((c) => {
      const st = String(c.status || 'open').toLowerCase();
      const src = String(c.sourcePage || 'other').toLowerCase();
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (sourceFilter !== 'all' && src !== sourceFilter) return false;
      if (!q) return true;
      const hay = [c.referenceId, c.id, c.name, c.email, c.category, c.subject, c.message]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [concerns, statusFilter, sourceFilter, searchInput]);

  const activeConcern =
    concerns.find((c) => (c.id || c.referenceId) === selectedId) || null;

  const handleSave = async () => {
    if (!activeConcern) return;
    const cid = activeConcern.id || activeConcern.referenceId;
    setSaving(true);
    setFeedback('');
    try {
      const res = await adminFetch(`/api/admin/concerns/${encodeURIComponent(cid)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: editStatus, adminNote: editNote }),
      });
      if (res?.concern) {
        setConcerns((prev) =>
          prev.map((c) => ((c.id || c.referenceId) === cid ? res.concern : c))
        );
      }
      setFeedback('Concern status & notes saved.');
      loadConcerns();
    } catch (err) {
      setFeedback(err?.message || 'Failed to update concern.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cid) => {
    setSaving(true);
    setFeedback('');
    try {
      await adminFetch(`/api/admin/concerns/${encodeURIComponent(cid)}`, {
        method: 'DELETE',
      });
      setConcerns((prev) => prev.filter((c) => (c.id || c.referenceId) !== cid));
      setSelectedId('');
      loadConcerns();
    } catch (err) {
      setFeedback(err?.message || 'Failed to delete concern.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminGuard>
      <AdminShell
        title="Privacy & Support Concerns"
        subtitle="Review inquiries submitted from Privacy Policy, Data Deletion, Contact Us, and Terms"
        actions={
          <button
            type="button"
            onClick={loadConcerns}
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

        {/* Filter & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search ID, name, email, subject..."
                className="w-full bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none pl-9 pr-8 py-2 text-xs sm:text-sm text-white placeholder:text-neutral-500"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Sources</option>
              <option value="privacy-policy">privacy-policy</option>
              <option value="data-deletion">data-deletion</option>
              <option value="contact-us">contact-us</option>
              <option value="terms">terms</option>
              <option value="other">other</option>
            </select>
          </div>

          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar text-xs">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`pb-1.5 font-semibold whitespace-nowrap border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#1ed760] text-white'
                      : 'border-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  {tab.label} ({counts[tab.key] ?? 0})
                </button>
              );
            })}
          </div>
        </div>

        {/* List + Detail View */}
        <div className={`grid grid-cols-1 ${activeConcern ? 'lg:grid-cols-12 lg:gap-8' : ''}`}>
          <div className={`${activeConcern ? 'lg:col-span-7' : ''} min-w-0`}>
            {loading && concerns.length === 0 ? (
              <AdminRowsSkeleton rows={6} />
            ) : filteredConcerns.length === 0 ? (
              <p className="py-10 text-xs text-neutral-500">No concerns match the current filter.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {filteredConcerns.map((c) => {
                  const cid = c.id || c.referenceId;
                  const isSel = cid === selectedId;
                  return (
                    <div
                      key={cid}
                      onClick={() => selectConcern(c)}
                      className={`py-3.5 px-1 cursor-pointer transition space-y-1.5 ${
                        isSel ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex items-center gap-2.5">
                          <span className="font-mono text-[11px] text-[#1ed760] shrink-0">
                            {c.referenceId || cid}
                          </span>
                          <p className="text-xs sm:text-sm font-semibold text-white truncate">
                            {c.subject || c.category || 'Concern'}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-mono uppercase shrink-0 ${getStatusColor(
                            c.status || 'open'
                          )}`}
                        >
                          {(c.status || 'open').replace('_', ' ')}
                        </span>
                      </div>

                      <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                        {c.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
                        <span>
                          {c.name} · {c.email} · {c.sourcePage || 'other'}
                        </span>
                        <span>{formatAdminDate(c.createdAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {activeConcern && (
            <aside className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-white/10 pt-6 lg:pt-4 lg:pl-7 mt-6 lg:mt-0 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <span className="font-mono text-xs text-[#1ed760]">
                    {activeConcern.referenceId || activeConcern.id}
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
                    {activeConcern.subject || activeConcern.category || 'Concern Details'}
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {activeConcern.name} ·{' '}
                    <a
                      href={`mailto:${activeConcern.email}`}
                      className="text-white underline hover:text-[#1ed760]"
                    >
                      {activeConcern.email}
                    </a>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId('')}
                  className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
                  aria-label="Close detail"
                >
                  <X size={18} />
                </button>
              </div>

              {feedback && (
                <div className="border-l-2 border-[#1ed760] pl-3 py-1 text-xs text-white">
                  {feedback}
                </div>
              )}

              <dl className="grid grid-cols-2 gap-3 text-xs border-b border-white/10 pb-4">
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Category</dt>
                  <dd className="mt-0.5 text-neutral-200">{activeConcern.category || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Source Page</dt>
                  <dd className="mt-0.5 text-neutral-200">{activeConcern.sourcePage || 'other'}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Submitted</dt>
                  <dd className="mt-0.5 text-neutral-300">{formatAdminDate(activeConcern.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Linked UID</dt>
                  <dd className="mt-0.5 font-mono">
                    {activeConcern.uid ? (
                      <Link
                        href={`/admin/users?q=${encodeURIComponent(activeConcern.uid)}`}
                        className="text-[#1ed760] hover:underline break-all"
                      >
                        {activeConcern.uid}
                      </Link>
                    ) : (
                      <span className="text-neutral-500">Guest</span>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="space-y-1.5 border-b border-white/10 pb-4">
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">Message</p>
                <p className="text-xs sm:text-sm text-neutral-200 whitespace-pre-wrap leading-relaxed">
                  {activeConcern.message}
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none px-3 py-2 text-xs text-white"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Admin Internal Note
                  </label>
                  <textarea
                    rows={4}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Notes about investigation or reply sent..."
                    className="w-full bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="px-4 py-2 bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleDelete(activeConcern.id || activeConcern.referenceId)}
                    className="px-3 py-2 border border-rose-500/40 hover:border-rose-500 text-rose-400 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                  >
                    Delete Concern
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </AdminShell>
    </AdminGuard>
  );
}

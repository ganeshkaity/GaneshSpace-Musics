"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import { AdminRowsSkeleton } from '../../components/admin/AdminSkeletons';
import { useAuth } from '../../context/AuthContext';
import {
  adminFetch,
  formatAdminDate,
  formatShortDate,
} from '../../lib/admin/adminClient';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'admins', label: 'Admins' },
  { key: 'banned', label: 'Banned' },
  { key: '2fa', label: '2FA On' },
  { key: 'unverified', label: 'Unverified' },
];

export default function AdminUsersPage() {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [counts, setCounts] = useState({ all: 0, admins: 0, banned: 0, twoFactor: 0, unverified: 0 });
  const [filter, setFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Selected user inspection & actions
  const [selectedUid, setSelectedUid] = useState('');
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState('');
  const [banReasonInput, setBanReasonInput] = useState('');
  const [confirmMode, setConfirmMode] = useState(''); // '' | 'ban' | 'delete' | 'revoke'
  const [editNameInput, setEditNameInput] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminFetch('/api/admin/users');
      setUsers(Array.isArray(res.users) ? res.users : []);
      if (res.counts) setCounts(res.counts);
    } catch (err) {
      setError(err?.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Support deep link ?q=... from other admin pages
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q) setSearchInput(q);
  }, []);

  const loadUserDetails = useCallback(async (uid) => {
    if (!uid) return;
    setSelectedUid(uid);
    setConfirmMode('');
    setActionFeedback('');
    setDetailLoading(true);
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(uid)}`);
      setDetailData(res);
      setBanReasonInput(res?.user?.banReason || '');
      setEditNameInput(res?.user?.displayName || '');
    } catch (err) {
      setActionFeedback(err?.message || 'Failed to load user details.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const filteredUsers = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'admins' && !u.isAdmin) return false;
      if (filter === 'banned' && !u.banned) return false;
      if (filter === '2fa' && !u.twoFactorEnabled) return false;
      if (filter === 'unverified' && (!u.email || u.emailVerified)) return false;

      if (!q) return true;
      const hay = [
        u.displayName,
        u.email,
        u.phoneNumber,
        u.uid,
        u.preferredLanguage,
        ...(u.preferredLanguages || []),
        ...(u.providers || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [users, filter, searchInput]);

  const runUserPatch = async (uid, payload, successLabel) => {
    setActionBusy(true);
    setActionFeedback('');
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (res?.user) {
        setUsers((prev) => prev.map((u) => (u.uid === uid ? res.user : u)));
        setDetailData((prev) => (prev ? { ...prev, user: res.user } : { user: res.user, library: null }));
        setEditNameInput(res.user.displayName || '');
      }
      setConfirmMode('');
      setActionFeedback(successLabel);
      loadUsers();
    } catch (err) {
      setActionFeedback(err?.message || 'Action failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteAccount = async (uid) => {
    setActionBusy(true);
    setActionFeedback('');
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
        method: 'DELETE',
      });
      setUsers((prev) => prev.filter((u) => u.uid !== uid));
      setSelectedUid('');
      setDetailData(null);
      setConfirmMode('');
      loadUsers();
    } catch (err) {
      setActionFeedback(err?.message || 'Failed to delete user.');
    } finally {
      setActionBusy(false);
    }
  };

  const activeUser = detailData?.user || users.find((u) => u.uid === selectedUid) || null;
  const activeLib = detailData?.library || null;
  const isSelf = Boolean(activeUser && currentUser?.uid === activeUser.uid);

  const countForFilter = (key) => {
    if (key === 'all') return counts.all;
    if (key === 'admins') return counts.admins;
    if (key === 'banned') return counts.banned;
    if (key === '2fa') return counts.twoFactor;
    if (key === 'unverified') return counts.unverified;
    return 0;
  };

  return (
    <AdminGuard>
      <AdminShell
        title="Users Management"
        subtitle="Inspect accounts, library data, admin roles, bans, and deletions"
        actions={
          <button
            type="button"
            onClick={loadUsers}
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

        {/* Search & Plain Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="relative w-full md:max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, phone, UID, provider..."
              className="w-full bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none pl-9 pr-8 py-2 text-xs sm:text-sm text-white placeholder:text-neutral-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar text-xs">
            {FILTERS.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`pb-1.5 font-semibold whitespace-nowrap border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#1ed760] text-white'
                      : 'border-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  {tab.label} ({countForFilter(tab.key)})
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Split Layout: Users Table + Selected User Detail Inspector */}
        <div className={`grid grid-cols-1 ${selectedUid ? 'lg:grid-cols-12 lg:gap-8' : ''}`}>
          {/* Users List */}
          <div className={`${selectedUid ? 'lg:col-span-7' : ''} min-w-0`}>
            {loading && users.length === 0 ? (
              <AdminRowsSkeleton rows={8} />
            ) : filteredUsers.length === 0 ? (
              <p className="py-10 text-xs text-neutral-500">No users matched your search or filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-500">
                      <th className="py-3 pr-3 font-semibold">User</th>
                      <th className="py-3 pr-3 font-semibold">Email / Phone</th>
                      <th className="py-3 pr-3 font-semibold">Role</th>
                      <th className="py-3 pr-3 font-semibold">Status</th>
                      <th className="py-3 pr-3 font-semibold hidden sm:table-cell">Joined</th>
                      <th className="py-3 font-semibold text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredUsers.map((u) => {
                      const isSelected = u.uid === selectedUid;
                      return (
                        <tr
                          key={u.uid}
                          onClick={() => loadUserDetails(u.uid)}
                          className={`cursor-pointer transition ${
                            isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-7 h-7 bg-[#1ed760] text-black flex items-center justify-center text-xs font-bold shrink-0">
                                {u.avatarLetter || 'U'}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate max-w-[140px] sm:max-w-[190px]">
                                  {u.displayName}
                                </p>
                                <p className="text-[11px] text-neutral-500 font-mono truncate max-w-[140px] sm:max-w-[190px]">
                                  {u.uid}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-3 text-neutral-300">
                            <p className="truncate max-w-[170px] sm:max-w-[220px]">
                              {u.email || u.phoneNumber || '—'}
                            </p>
                            <p className="text-[11px] text-neutral-500">
                              {u.providers.join(', ') || 'password'}
                              {u.email && !u.emailVerified ? ' · unverified' : ''}
                            </p>
                          </td>
                          <td className="py-3 pr-3 font-mono text-xs whitespace-nowrap">
                            <span className={u.isAdmin ? 'text-[#1ed760] font-bold' : 'text-neutral-400'}>
                              {u.isAdmin ? 'ADMIN' : 'USER'}
                            </span>
                          </td>
                          <td className="py-3 pr-3 font-mono text-xs whitespace-nowrap">
                            <span className={u.banned ? 'text-rose-400 font-bold' : 'text-neutral-300'}>
                              {u.banned ? 'BANNED' : 'ACTIVE'}
                            </span>
                          </td>
                          <td className="py-3 pr-3 text-neutral-400 text-xs whitespace-nowrap hidden sm:table-cell">
                            {formatShortDate(u.createdAt)}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                loadUserDetails(u.uid);
                              }}
                              className="text-xs font-semibold text-[#1ed760] hover:underline cursor-pointer"
                            >
                              {isSelected ? 'Viewing' : 'Inspect'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right / Bottom User Details & Actions Panel */}
          {selectedUid && activeUser && (
            <aside className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-white/10 pt-6 lg:pt-4 lg:pl-7 mt-6 lg:mt-0 space-y-6">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-white truncate">
                      {activeUser.displayName}
                    </h2>
                    {activeUser.isAdmin && (
                      <span className="text-[11px] font-mono font-bold text-[#1ed760]">
                        [ADMIN]
                      </span>
                    )}
                    {activeUser.banned && (
                      <span className="text-[11px] font-mono font-bold text-rose-400">
                        [BANNED]
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-400 break-all mt-0.5">
                    {activeUser.email || activeUser.phoneNumber || 'No email'}
                  </p>
                  <p className="text-[11px] font-mono text-neutral-500 break-all mt-0.5">
                    UID: {activeUser.uid}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedUid('');
                    setDetailData(null);
                  }}
                  className="p-1.5 text-neutral-400 hover:text-white cursor-pointer shrink-0"
                  aria-label="Close user inspector"
                >
                  <X size={18} />
                </button>
              </div>

              {actionFeedback && (
                <div className="border-l-2 border-[#1ed760] pl-3 py-1 text-xs text-white">
                  {actionFeedback}
                </div>
              )}

              {/* Account Metadata Grid */}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs border-b border-white/10 pb-5">
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Email Verified</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {activeUser.emailVerified ? 'Yes' : 'No'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">2FA OTP</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {activeUser.twoFactorEnabled ? 'Enabled' : 'Off'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Providers</dt>
                  <dd className="mt-0.5 text-neutral-200">{activeUser.providers.join(', ') || 'password'}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Language</dt>
                  <dd className="mt-0.5 text-neutral-200 capitalize">
                    {(activeUser.preferredLanguages || []).length > 0
                      ? activeUser.preferredLanguages.join(', ')
                      : activeUser.preferredLanguage || 'hindi'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Gender / DOB</dt>
                  <dd className="mt-0.5 text-neutral-200">
                    {activeUser.gender || '—'}
                    {activeUser.dob?.year
                      ? ` · ${activeUser.dob.day}/${activeUser.dob.month}/${activeUser.dob.year}`
                      : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Onboarding</dt>
                  <dd className="mt-0.5 text-neutral-200">
                    {activeUser.onboardingCompleted ? 'Completed' : 'Pending'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Created At</dt>
                  <dd className="mt-0.5 text-neutral-300">{formatAdminDate(activeUser.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-neutral-500">Last Sign-In</dt>
                  <dd className="mt-0.5 text-neutral-300">{formatAdminDate(activeUser.lastSignInAt)}</dd>
                </div>
              </dl>

              {activeUser.banned && activeUser.banReason && (
                <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-300">
                  Ban reason: {activeUser.banReason}
                </div>
              )}

              {/* Edit Display Name */}
              <div className="space-y-2 border-b border-white/10 pb-5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Update Display Name
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editNameInput}
                    onChange={(e) => setEditNameInput(e.target.value)}
                    className="flex-1 min-w-0 bg-black border border-white/20 focus:border-[#1ed760] focus:outline-none px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={actionBusy || !editNameInput.trim()}
                    onClick={() =>
                      runUserPatch(
                        activeUser.uid,
                        { action: 'updateDisplayName', displayName: editNameInput },
                        'Display name updated.'
                      )
                    }
                    className="px-3 py-1.5 border border-white/20 hover:border-[#1ed760] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
              </div>

              {/* Admin Controls */}
              <div className="space-y-3 border-b border-white/10 pb-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Account Actions
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {activeUser.isAdmin ? (
                    <button
                      type="button"
                      disabled={actionBusy || isSelf}
                      onClick={() =>
                        confirmMode === 'revoke'
                          ? runUserPatch(activeUser.uid, { action: 'revokeAdmin' }, 'Admin privileges removed.')
                          : setConfirmMode('revoke')
                      }
                      className="px-3 py-2 border border-white/20 hover:border-amber-400 text-amber-300 font-semibold text-left transition cursor-pointer disabled:opacity-40"
                    >
                      {confirmMode === 'revoke' ? 'Confirm Revoke Admin' : 'Revoke Admin'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runUserPatch(activeUser.uid, { action: 'promoteAdmin' }, 'User promoted to Admin.')
                      }
                      className="px-3 py-2 bg-[#1ed760] hover:bg-[#1fdf64] text-black font-bold text-left transition cursor-pointer disabled:opacity-40"
                    >
                      Promote to Admin
                    </button>
                  )}

                  {activeUser.banned ? (
                    <button
                      type="button"
                      disabled={actionBusy || isSelf}
                      onClick={() =>
                        runUserPatch(activeUser.uid, { action: 'unban' }, 'User account unbanned.')
                      }
                      className="px-3 py-2 border border-[#1ed760] text-[#1ed760] font-semibold text-left transition cursor-pointer disabled:opacity-40"
                    >
                      Unban User
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={actionBusy || isSelf}
                      onClick={() => setConfirmMode(confirmMode === 'ban' ? '' : 'ban')}
                      className="px-3 py-2 border border-rose-500/50 hover:border-rose-400 text-rose-400 font-semibold text-left transition cursor-pointer disabled:opacity-40"
                    >
                      Ban Account
                    </button>
                  )}

                  {!activeUser.emailVerified && activeUser.email && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runUserPatch(activeUser.uid, { action: 'verifyEmail' }, 'Email marked as verified.')
                      }
                      className="px-3 py-2 border border-white/20 hover:border-white text-white font-semibold text-left transition cursor-pointer disabled:opacity-40"
                    >
                      Mark Email Verified
                    </button>
                  )}

                  {activeUser.twoFactorEnabled && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runUserPatch(activeUser.uid, { action: 'disable2FA' }, '2FA disabled for user.')
                      }
                      className="px-3 py-2 border border-white/20 hover:border-white text-white font-semibold text-left transition cursor-pointer disabled:opacity-40"
                    >
                      Disable 2FA
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={actionBusy || isSelf}
                    onClick={() => setConfirmMode(confirmMode === 'delete' ? '' : 'delete')}
                    className="px-3 py-2 border border-rose-500/40 hover:border-rose-500 text-rose-400 font-semibold text-left transition cursor-pointer disabled:opacity-40 col-span-2"
                  >
                    Delete Account Permanently
                  </button>
                </div>

                {isSelf && (
                  <p className="text-[11px] text-neutral-500">
                    Self-protection: you cannot ban, demote, or delete your own signed-in admin account.
                  </p>
                )}

                {confirmMode === 'ban' && !isSelf && (
                  <div className="pt-2 space-y-2 border-t border-white/10">
                    <input
                      type="text"
                      value={banReasonInput}
                      onChange={(e) => setBanReasonInput(e.target.value)}
                      placeholder="Optional suspension reason..."
                      className="w-full bg-black border border-rose-500/40 focus:border-rose-400 focus:outline-none px-3 py-1.5 text-xs text-white"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runUserPatch(
                            activeUser.uid,
                            { action: 'ban', reason: banReasonInput },
                            'User banned and Auth disabled.'
                          )
                        }
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirm Ban
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmMode('')}
                        className="px-3 py-1.5 border border-white/20 text-xs text-neutral-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {confirmMode === 'delete' && !isSelf && (
                  <div className="pt-2 space-y-2 border-t border-white/10">
                    <p className="text-xs text-rose-400">
                      This permanently deletes Firebase Auth, Firestore profile, playlists, favorites, and tokens for{' '}
                      <strong>{activeUser.email || activeUser.uid}</strong>.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleDeleteAccount(activeUser.uid)}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Confirm Permanent Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmMode('')}
                        className="px-3 py-1.5 border border-white/20 text-xs text-neutral-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* User Music Library Snapshot */}
              <div className="space-y-3 text-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  User Activity &amp; Library
                </p>
                {detailLoading ? (
                  <p className="text-neutral-500">Loading library &amp; devices...</p>
                ) : activeLib ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <span className="text-neutral-500 block">Favorites</span>
                        <span className="text-base font-bold text-white">{activeLib.favoritesCount}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block">Playlists</span>
                        <span className="text-base font-bold text-white">{activeLib.playlistsCount}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block">Following</span>
                        <span className="text-base font-bold text-white">{activeLib.followedArtistsCount}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block">Push Devices</span>
                        <span className="text-base font-bold text-white">{activeLib.devices?.length || 0}</span>
                      </div>
                    </div>

                    {activeLib.recentlyPlayed?.length > 0 && (
                      <div>
                        <p className="text-[11px] text-neutral-400 mb-1.5 font-semibold">
                          Recently Played ({activeLib.recentlyPlayed.length})
                        </p>
                        <div className="divide-y divide-white/5 border-t border-white/10">
                          {activeLib.recentlyPlayed.slice(0, 6).map((track, idx) => (
                            <div key={`${track.id}-${idx}`} className="py-1.5 flex justify-between gap-2">
                              <span className="text-neutral-200 truncate">{track.title}</span>
                              <span className="text-neutral-500 shrink-0">
                                {formatShortDate(track.playedAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeLib.followedArtists?.length > 0 && (
                      <div>
                        <p className="text-[11px] text-neutral-400 mb-1 font-semibold">Followed Artists</p>
                        <p className="text-neutral-300 leading-relaxed">
                          {activeLib.followedArtists.map((a) => a.name).filter(Boolean).join(', ')}
                        </p>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </aside>
          )}
        </div>
      </AdminShell>
    </AdminGuard>
  );
}

"use client";

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Download,
  Edit3,
  ExternalLink,
  Heart,
  LogOut,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import AuthGuard from '../components/auth/AuthGuard';
import MusicNavbar from '../components/music/MusicNavbar';
import ArtistCircleCard from '../components/music/cards/ArtistCircleCard';
import { useAuth } from '../context/AuthContext';
import { useMusicPlayer } from '../context/MusicPlayerContext';
import { usePwaInstall } from '../context/PwaInstallContext';
import {
  buildOpenInTwaIntentUrl,
  openBackgroundActivityModal,
  useTwaEnvironment,
} from '../components/common/BackgroundActivityModal';
import { APP_VERSION, SUPPORTED_LANGUAGES } from '../types/music';

const GENDER_OPTIONS = [
  'Man',
  'Woman',
  'Non-binary',
  'Something else',
  'Prefer not to say',
];

function ProfilePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, userProfile, updateUserProfile, logout } = useAuth();
  const { favorites, playlists, recentlyPlayed, followedArtists } = useMusicPlayer();
  const { isInstalled, installReady } = usePwaInstall();
  const { isBatteryRestricted, isAndroidBrowser, isTwaInstalled } = useTwaEnvironment();

  const isEditOpen = searchParams?.get('edit_profile') === 'true';

  const [editName, setEditName] = useState('');
  const [editGender, setEditGender] = useState('');
  const [editAvatarLetter, setEditAvatarLetter] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [showAllArtists, setShowAllArtists] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const displayName =
    userProfile?.displayName ||
    currentUser?.displayName ||
    currentUser?.email?.split('@')[0] ||
    'Music Listener';

  const effectiveLetter = useMemo(() => {
    const custom = (userProfile?.avatarLetter || '').trim();
    if (custom) return custom.charAt(0).toUpperCase();
    const fallback = (displayName || currentUser?.email || 'U').trim();
    return (fallback.charAt(0) || 'U').toUpperCase();
  }, [userProfile?.avatarLetter, displayName, currentUser?.email]);

  useEffect(() => {
    if (isEditOpen) {
      setEditName(userProfile?.displayName || currentUser?.displayName || '');
      setEditGender(userProfile?.gender || '');
      setEditAvatarLetter(userProfile?.avatarLetter || effectiveLetter);
    }
  }, [isEditOpen, userProfile, currentUser, effectiveLetter]);

  const openEditModal = () => {
    router.push('/profile?edit_profile=true', { scroll: false });
  };

  const closeEditModal = () => {
    router.replace('/profile', { scroll: false });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editName.trim()) return;
    const cleanLetter = editAvatarLetter.trim().charAt(0).toUpperCase();
    setSaving(true);
    try {
      await updateUserProfile({
        displayName: editName.trim(),
        gender: editGender,
        avatarLetter: cleanLetter || editName.trim().charAt(0).toUpperCase(),
      });
      setStatusMsg('Profile updated.');
      setTimeout(() => setStatusMsg(''), 3000);
      closeEditModal();
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const userLangList = Array.isArray(userProfile?.preferredLanguages)
    ? userProfile.preferredLanguages
    : userProfile?.preferredLanguage
      ? [userProfile.preferredLanguage]
      : [];

  const langLabels = userLangList
    .map((id) => SUPPORTED_LANGUAGES.find((l) => l.id === id)?.label || id)
    .filter(Boolean);

  const selectedOnboardingArtists = Array.isArray(userProfile?.selectedArtists)
    ? userProfile.selectedArtists
    : [];
  const hasMoreArtists = selectedOnboardingArtists.length > 9;
  const visibleArtists = showAllArtists
    ? selectedOnboardingArtists
    : selectedOnboardingArtists.slice(0, 9);

  const nameQuickLetters = useMemo(() => {
    const raw = (editName || displayName || 'G')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .split('');
    return Array.from(new Set(raw)).slice(0, 6);
  }, [editName, displayName]);

  return (
    <div
      className="min-h-screen w-full overflow-x-clip text-white pb-28"
      style={{
        background: 'linear-gradient(180deg, #163326 0%, #121212 340px, #121212 100%)',
      }}
    >
      <MusicNavbar />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* Flat Open Profile Header (No container cards, no pill buttons) */}
        <header className="flex flex-row items-center gap-4 sm:gap-6 pb-6 border-b border-white/10">
          <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-full bg-[#1ed760] text-black flex items-center justify-center text-2xl sm:text-4xl font-black shrink-0 select-none">
            {effectiveLetter}
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#1ed760] flex items-center gap-1.5">
              <User size={12} />
              <span>Profile</span>
            </p>
            <h1 className="text-xl sm:text-4xl font-black tracking-tight text-white truncate mt-0.5 sm:mt-1">
              {displayName}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 mt-1 truncate">
              {userProfile?.email || currentUser?.email || userProfile?.phoneNumber || 'Listener Account'}
              {userProfile?.gender ? ` • ${userProfile.gender}` : ''}
            </p>
            {langLabels.length > 0 && (
              <p className="text-xs text-neutral-500 mt-1 truncate">
                Languages: {langLabels.join(', ')}
              </p>
            )}
          </div>
        </header>

        {/* Status message */}
        {statusMsg && (
          <div className="pl-3 py-1.5 border-l-2 border-[#1ed760] text-xs font-semibold text-emerald-200 flex items-center gap-2">
            <CheckCircle2 size={15} className="text-[#1ed760]" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Background Activity Warning (TWA restricted mode) */}
        {isBatteryRestricted && (
          <section className="pl-3.5 py-2.5 border-l-2 border-amber-400/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-white">
                  Background activity is restricted
                </p>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Background playback may stop when the screen is off. Enable background activity so music keeps playing without interruption.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openBackgroundActivityModal}
              className="self-start sm:self-auto px-4 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-[#0a0a0a] text-xs font-bold shrink-0 transition cursor-pointer"
            >
              Enable Background Activity
            </button>
          </section>
        )}

        {/* Action Buttons Row (Rectangular rounded-lg buttons, NO rounded-full pills) */}
        <section className="flex flex-wrap items-center gap-3 pb-6 border-b border-white/10">
          <button
            type="button"
            onClick={openEditModal}
            className="px-4 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
          >
            <Edit3 size={15} />
            <span>Edit Profile</span>
          </button>

          <Link
            href="/setting"
            className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition"
          >
            <Settings size={15} />
            <span>Account Settings</span>
          </Link>

          <Link
            href="/preferences"
            className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition"
          >
            <Sparkles size={15} className="text-[#1ed760]" />
            <span>Edit Taste &amp; Artists</span>
          </Link>

          <Link
            href="/musics/library"
            className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition"
          >
            <Heart size={15} className="text-[#1ed760]" />
            <span>Your Library</span>
          </Link>

          {(userProfile?.role === 'admin' || userProfile?.isAdmin === true) && (
            <Link
              href="/admin"
              className="px-4 py-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[#1ed760] text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <Shield size={15} />
              <span>Admin Panel</span>
            </Link>
          )}
        </section>

        {/* Listening Activity Metrics (Open hairline-divided columns, NO boxes) */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 pb-6 border-b border-white/10">
          <div>
            <p className="text-2xl font-black text-white">{favorites.length}</p>
            <p className="text-xs text-neutral-400 mt-0.5">Favorite Songs</p>
          </div>
          <div>
            <p className="text-2xl font-black text-white">{playlists.length}</p>
            <p className="text-xs text-neutral-400 mt-0.5">Your Playlists</p>
          </div>
          <div>
            <p className="text-2xl font-black text-white">{recentlyPlayed.length}</p>
            <p className="text-xs text-neutral-400 mt-0.5">Recently Played</p>
          </div>
          <div>
            <p className="text-2xl font-black text-white">{followedArtists.length}</p>
            <p className="text-xs text-neutral-400 mt-0.5">Following Artists</p>
          </div>
        </section>

        {/* Selected Artists for Recommendations */}
        <section className="space-y-4 pb-6 border-b border-white/10">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">Favorite Artists</h2>
              <p className="text-xs text-neutral-400">
                Used to personalize your home mix and endless playback queue
              </p>
            </div>
            <Link
              href="/preferences"
              className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-[#1ed760] transition inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal size={13} />
              <span>Manage</span>
            </Link>
          </div>

          {selectedOnboardingArtists.length === 0 ? (
            <div className="py-4 text-xs sm:text-sm text-neutral-400 flex flex-wrap items-center justify-between gap-3">
              <span>No favorite artists selected yet.</span>
              <Link
                href="/preferences"
                className="px-4 py-2 rounded-lg bg-[#1ed760] text-black text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Compass size={14} />
                <span>Choose Artists</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 sm:gap-4">
                  {visibleArtists.map((artist) => (
                    <ArtistCircleCard key={artist.id} artist={artist} fluid />
                  ))}
                </div>

                {hasMoreArtists && !showAllArtists && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#121212] via-[#121212]/90 to-transparent flex items-end justify-center pb-2">
                    <button
                      type="button"
                      onClick={() => setShowAllArtists(true)}
                      className="pointer-events-auto px-5 py-2 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold shadow-xl transition cursor-pointer"
                    >
                      Show All ({selectedOnboardingArtists.length})
                    </button>
                  </div>
                )}
              </div>

              {hasMoreArtists && showAllArtists && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAllArtists(false)}
                    className="px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-bold text-neutral-300 hover:text-white transition cursor-pointer"
                  >
                    Show Less
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Profile Footer (Legal Links, GaneshSpace Music, Version, Log Out) */}
        <footer className="pt-2 space-y-5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-400">
            <Link href="/terms" className="hover:text-white underline underline-offset-4 transition">
              Terms &amp; Conditions
            </Link>
            <Link href="/privacy-policy" className="hover:text-white underline underline-offset-4 transition">
              Privacy Policy
            </Link>
            <Link href="/data-deletion" className="hover:text-white underline underline-offset-4 transition">
              Data Deletion
            </Link>
            <Link href="/contact-us" className="hover:text-white underline underline-offset-4 transition">
              Contact Us
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-white">GaneshSpace Music</p>
              <p className="text-xs text-neutral-500 font-mono">v {APP_VERSION}</p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="self-start sm:self-auto px-4 py-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer"
            >
              <LogOut size={15} />
              <span>Log Out</span>
            </button>
          </div>

          {isAndroidBrowser && isTwaInstalled ? (
            <div className="pt-1">
              <a
                href={buildOpenInTwaIntentUrl('/profile')}
                className="px-4 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition"
              >
                <ExternalLink size={15} />
                <span>Open in App</span>
              </a>
            </div>
          ) : (
            installReady && !isInstalled && (
              <div className="pt-1">
                <Link
                  href="/install-app"
                  className="px-4 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition"
                >
                  <Download size={15} />
                  <span>Install App</span>
                </Link>
              </div>
            )
          )}
        </footer>
      </div>

      {/* Edit Profile Modal synced with ?edit_profile=true */}
      {mounted &&
        isEditOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[220] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={closeEditModal}
          >
            <div
              className="w-full max-w-md bg-[#181818] border border-white/15 rounded-xl p-6 shadow-2xl space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="text-lg font-bold text-white">Edit Profile</h2>
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close Edit Profile modal"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                {/* Profile Avatar Alphabet Preview + Input */}
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-[#1ed760] text-black flex items-center justify-center text-2xl font-black shrink-0 select-none">
                    {(editAvatarLetter || editName || displayName || 'U')
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <label
                      htmlFor="edit-avatar-letter"
                      className="block text-xs font-bold text-neutral-300 mb-1.5"
                    >
                      Profile Avatar Alphabet
                    </label>
                    <input
                      id="edit-avatar-letter"
                      type="text"
                      maxLength={1}
                      value={editAvatarLetter}
                      onChange={(e) =>
                        setEditAvatarLetter(e.target.value.trim().slice(0, 1).toUpperCase())
                      }
                      placeholder="G"
                      className="w-20 px-3 py-2 rounded-md bg-black/50 border border-white/20 focus:border-white focus:outline-none text-center text-base font-black text-white uppercase"
                    />
                    {nameQuickLetters.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2">
                        {nameQuickLetters.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => setEditAvatarLetter(ch)}
                            className={`w-7 h-7 rounded-md text-xs font-bold transition cursor-pointer ${
                              editAvatarLetter === ch
                                ? 'bg-[#1ed760] text-black'
                                : 'bg-white/10 text-neutral-300 hover:bg-white/20'
                            }`}
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Display Name */}
                <div>
                  <label
                    htmlFor="edit-profile-name"
                    className="block text-xs font-bold text-neutral-300 mb-1.5"
                  >
                    Display Name
                  </label>
                  <input
                    id="edit-profile-name"
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Your name"
                    required
                    className="w-full px-3.5 py-2.5 rounded-md bg-black/50 border border-white/20 focus:border-white focus:outline-none text-sm text-white"
                  />
                </div>

                {/* Gender */}
                <div>
                  <label
                    htmlFor="edit-profile-gender"
                    className="block text-xs font-bold text-neutral-300 mb-1.5"
                  >
                    Gender
                  </label>
                  <select
                    id="edit-profile-gender"
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-md bg-[#121212] border border-white/20 focus:border-white focus:outline-none text-sm text-white"
                  >
                    <option value="">Select gender</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeEditModal}
                    className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 rounded-lg bg-[#1ed760] hover:bg-[#1fdf64] text-black text-xs font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <Suspense fallback={<div className="min-h-screen bg-[#121212]" />}>
        <ProfilePageContent />
      </Suspense>
    </AuthGuard>
  );
}

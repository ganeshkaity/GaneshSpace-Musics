"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Flame,
  TrendingUp,
  Sparkles,
  Users,
  Heart,
  ListMusic,
  History,
  Globe,
  Play,
  Shuffle,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMusicPlayer } from '../context/MusicPlayerContext';
import { SUPPORTED_LANGUAGES, MOOD_DISCOVERY_ITEMS } from '../types/music';
import AuthGuard from '../components/auth/AuthGuard';
import MusicNavbar from '../components/music/MusicNavbar';
import BrandLogo from '../components/music/BrandLogo';
import CookieConsentBanner from '../components/auth/CookieConsentBanner';
import SongCard from '../components/music/cards/SongCard';
import AlbumCard from '../components/music/cards/AlbumCard';
import ArtistCircleCard from '../components/music/cards/ArtistCircleCard';
import MusicSection from '../components/music/sections/MusicSection';
import YouMayLikeSection from '../components/music/sections/YouMayLikeSection';
import {
  MusicArtistRowSkeleton,
  MusicArtistSkeletonItem,
  MusicCarouselSkeleton,
} from '../components/music/sections/MusicSkeletons';

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const HOME_CACHE_STORAGE_KEY = 'gs_musics_home_cache_v1';
const getRecCacheStorageKey = (uid) => `gs_musics_rec_cache_v1_${uid || 'anon'}`;
const getUiStateStorageKey = (uid) => `gs_musics_ui_state_v1_${uid || 'anon'}`;

const HOME_FEED_MEMORY_CACHE = new Map();
const REC_FOR_YOU_MEMORY_CACHE = new Map();
const PERSISTED_UI_STATE_BY_UID = new Map();

function readStorageJson(key) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorageJson(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function getCachedHomeFeed(cacheKey) {
  const now = Date.now();
  const mem = HOME_FEED_MEMORY_CACHE.get(cacheKey);
  if (mem && now - mem.cachedAt < CACHE_TTL_MS) {
    return mem.data;
  }
  const stored = readStorageJson(HOME_CACHE_STORAGE_KEY);
  const entry = stored?.[cacheKey];
  if (entry && entry.data && now - entry.cachedAt < CACHE_TTL_MS) {
    HOME_FEED_MEMORY_CACHE.set(cacheKey, entry);
    return entry.data;
  }
  return null;
}

function setCachedHomeFeed(cacheKey, data) {
  const entry = { data, cachedAt: Date.now() };
  HOME_FEED_MEMORY_CACHE.set(cacheKey, entry);
  const stored = readStorageJson(HOME_CACHE_STORAGE_KEY) || {};
  // Keep only the 6 most recent language/artwork entries to stay well within sessionStorage limits
  const entries = Object.entries(stored)
    .filter(([k]) => k !== cacheKey)
    .slice(-5);
  entries.push([cacheKey, entry]);
  writeStorageJson(HOME_CACHE_STORAGE_KEY, Object.fromEntries(entries));
}

function getCachedRecFeed(uid, cacheKey) {
  if (!uid) return null;
  const now = Date.now();
  const fullKey = `${uid}::${cacheKey}`;
  const mem = REC_FOR_YOU_MEMORY_CACHE.get(fullKey);
  if (mem && now - mem.cachedAt < CACHE_TTL_MS) {
    return mem.tracks;
  }
  const stored = readStorageJson(getRecCacheStorageKey(uid));
  const entry = stored?.[cacheKey];
  if (entry && Array.isArray(entry.tracks) && now - entry.cachedAt < CACHE_TTL_MS) {
    REC_FOR_YOU_MEMORY_CACHE.set(fullKey, entry);
    return entry.tracks;
  }
  return null;
}

function setCachedRecFeed(uid, cacheKey, tracks) {
  if (!uid) return;
  const entry = { tracks, cachedAt: Date.now() };
  REC_FOR_YOU_MEMORY_CACHE.set(`${uid}::${cacheKey}`, entry);
  writeStorageJson(getRecCacheStorageKey(uid), { [cacheKey]: entry });
}

function getPersistedUiState(uid) {
  if (!uid) return null;
  if (PERSISTED_UI_STATE_BY_UID.has(uid)) return PERSISTED_UI_STATE_BY_UID.get(uid);
  const stored = readStorageJson(getUiStateStorageKey(uid));
  if (stored && typeof stored === 'object') {
    PERSISTED_UI_STATE_BY_UID.set(uid, stored);
    return stored;
  }
  return null;
}

function savePersistedUiState(uid, patch) {
  if (!uid) return;
  const next = { ...(getPersistedUiState(uid) || {}), ...patch };
  PERSISTED_UI_STATE_BY_UID.set(uid, next);
  writeStorageJson(getUiStateStorageKey(uid), next);
}

function getTimeGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

const HOME_TAGLINES = [
  'Your music, your mood, your library.',
  'Fresh tracks tuned to your taste.',
  'Hit play and let the rhythm lead.',
  'Curated sounds for right now.',
  'Every beat synced across your sessions.',
  'Discover your next favorite song today.',
  'Turn up the sound and unwind.',
  'Made for your ears, all day long.',
];

function MusicsHomeContent() {
  const { currentUser, userProfile } = useAuth();
  const uid = currentUser?.uid || '';
  const {
    settings,
    recentlyPlayed,
    recentPlaylists,
    favorites,
    playlists,
    smartPlaylists,
    playAlbumOrPlaylist,
  } = useMusicPlayer();

  const [selectedLang, setSelectedLang] = useState(settings.preferredLanguage || 'hindi');
  const [homeData, setHomeData] = useState(null);
  const [recommendedForYou, setRecommendedForYou] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [langReady, setLangReady] = useState(false);

  const DEFAULT_SECTION_PAGING = {
    trending: { page: 1, hasMore: true, loadingMore: false },
    new_releases: { page: 1, hasMore: true, loadingMore: false },
    popular_artists: { page: 1, hasMore: true, loadingMore: false },
  };
  const [sectionPaging, setSectionPaging] = useState(DEFAULT_SECTION_PAGING);
  const sectionFetchingRef = useRef({
    trending: false,
    new_releases: false,
    popular_artists: false,
  });
  const homeDataRef = useRef(null);
  useEffect(() => {
    homeDataRef.current = homeData;
  }, [homeData]);

  const hydratedRef = useRef(false);
  const scrollRestoredRef = useRef(false);
  const prevPreferredLangRef = useRef(settings.preferredLanguage);

  // Restore persisted UI state + cached feed synchronously before first paint (avoids SSR hydration mismatch & reload flash)
  useLayoutEffect(() => {
    const savedUi = getPersistedUiState(uid);
    const initialLang = savedUi?.selectedLang || settings.preferredLanguage || 'hindi';
    if (savedUi?.selectedLang && savedUi.selectedLang !== selectedLang) {
      setSelectedLang(savedUi.selectedLang);
    } else if (!savedUi?.selectedLang && settings.preferredLanguage) {
      setSelectedLang(settings.preferredLanguage);
    }

    const artworkSource = settings.artworkSource || 'jiosaavn';
    const cacheKey = `${initialLang}::${artworkSource}`;
    const cachedHome = getCachedHomeFeed(cacheKey);
    if (cachedHome) {
      setHomeData(cachedHome);
      if (cachedHome.sectionMeta) {
        setSectionPaging(cachedHome.sectionMeta);
      }
      setLoading(false);
    }

    const seedTrack = recentlyPlayed[0] || favorites[0];
    if (seedTrack?.id && uid) {
      const recKey = `${seedTrack.id}::${artworkSource}`;
      const cachedRec = getCachedRecFeed(uid, recKey);
      if (cachedRec) {
        setRecommendedForYou(cachedRec);
      }
    }

    hydratedRef.current = true;
    setLangReady(true);

    if (cachedHome && !scrollRestoredRef.current && typeof savedUi?.scrollY === 'number' && savedUi.scrollY > 0) {
      scrollRestoredRef.current = true;
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedUi.scrollY, behavior: 'auto' });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Only override selectedLang if user actively changes preferredLanguage in settings
  useEffect(() => {
    if (
      settings.preferredLanguage &&
      prevPreferredLangRef.current !== settings.preferredLanguage
    ) {
      prevPreferredLangRef.current = settings.preferredLanguage;
      setSelectedLang(settings.preferredLanguage);
      savePersistedUiState(uid, { selectedLang: settings.preferredLanguage });
    }
  }, [settings.preferredLanguage, uid]);

  // Persist language selection & scroll position across navigation
  useEffect(() => {
    if (!hydratedRef.current || !uid) return;
    savePersistedUiState(uid, { selectedLang });
  }, [selectedLang, uid]);

  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return undefined;
    let rafId = null;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        savePersistedUiState(uid, { scrollY: window.scrollY });
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [uid]);

  const fetchHome = useCallback(
    async ({ force = false } = {}) => {
      const artworkSource = settings.artworkSource || 'jiosaavn';
      const cacheKey = `${selectedLang}::${artworkSource}`;

      if (!force) {
        const cached = getCachedHomeFeed(cacheKey);
        if (cached) {
          setHomeData(cached);
          setSectionPaging(
            cached.sectionMeta || {
              trending: { page: 1, hasMore: true, loadingMore: false },
              new_releases: { page: 1, hasMore: true, loadingMore: false },
              popular_artists: { page: 1, hasMore: true, loadingMore: false },
            }
          );
          setError('');
          setLoading(false);
          return;
        }
      }

      setLoading(true);
      setError('');
      sectionFetchingRef.current = { trending: false, new_releases: false, popular_artists: false };
      try {
        const res = await fetch(
          `/api/music/home?language=${encodeURIComponent(selectedLang)}&artworkSource=${encodeURIComponent(
            artworkSource
          )}`
        );
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Could not load music discovery feed.');
        }
        const initialMeta = {
          trending: { page: 1, hasMore: (data.trendingSongs || []).length > 0, loadingMore: false },
          new_releases: { page: 1, hasMore: (data.newReleases || []).length > 0, loadingMore: false },
          popular_artists: { page: 1, hasMore: (data.popularArtists || []).length > 0, loadingMore: false },
        };
        const payloadWithMeta = { ...data, sectionMeta: initialMeta };
        setCachedHomeFeed(cacheKey, payloadWithMeta);
        setHomeData(payloadWithMeta);
        setSectionPaging(initialMeta);
      } catch (err) {
        setError(err?.message || 'Unable to connect to music providers.');
      } finally {
        setLoading(false);
      }
    },
    [selectedLang, settings.artworkSource]
  );

  const loadMoreHomeSection = useCallback(
    async (sectionKey) => {
      if (loading || sectionFetchingRef.current[sectionKey]) return;
      const meta = sectionPaging[sectionKey];
      if (!meta || !meta.hasMore) return;

      sectionFetchingRef.current[sectionKey] = true;
      setSectionPaging((prev) => ({
        ...prev,
        [sectionKey]: { ...prev[sectionKey], loadingMore: true },
      }));

      const artworkSource = settings.artworkSource || 'jiosaavn';
      const cacheKey = `${selectedLang}::${artworkSource}`;
      const fieldMap = {
        trending: 'trendingSongs',
        new_releases: 'newReleases',
        popular_artists: 'popularArtists',
      };
      const fieldName = fieldMap[sectionKey];

      try {
        let nextPage = meta.page + 1;
        let freshItems = [];
        let serverHasMore = false;
        const currentSnapshot = homeDataRef.current || {};
        const existingList = Array.isArray(currentSnapshot[fieldName]) ? currentSnapshot[fieldName] : [];
        const existingIds = new Set(existingList.map((x) => String(x?.id || '')));

        // Try up to 2 consecutive pages if a page happens to return only already-seen items
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await fetch(
            `/api/music/home/more?section=${encodeURIComponent(
              sectionKey
            )}&language=${encodeURIComponent(selectedLang)}&page=${nextPage}&limit=16&artworkSource=${encodeURIComponent(
              artworkSource
            )}`
          );
          const data = await res.json();
          if (!res.ok || !data?.success) {
            serverHasMore = false;
            break;
          }
          const incoming = Array.isArray(data.items) ? data.items : [];
          freshItems = incoming.filter((item) => item?.id && !existingIds.has(String(item.id)));
          serverHasMore = Boolean(data.hasMore);
          if (freshItems.length > 0 || !serverHasMore) break;
          nextPage += 1;
        }

        const nextSectionMeta = {
          page: nextPage,
          hasMore: serverHasMore && freshItems.length > 0,
          loadingMore: false,
        };

        setHomeData((prev) => {
          if (!prev) return prev;
          const prevList = Array.isArray(prev[fieldName]) ? prev[fieldName] : [];
          const seen = new Set(prevList.map((x) => String(x?.id || '')));
          const mergedList = [...prevList, ...freshItems.filter((x) => !seen.has(String(x.id)))];
          const updated = {
            ...prev,
            [fieldName]: mergedList,
            sectionMeta: {
              ...(prev.sectionMeta || sectionPaging),
              [sectionKey]: nextSectionMeta,
            },
          };
          setCachedHomeFeed(cacheKey, updated);
          return updated;
        });

        setSectionPaging((prev) => ({
          ...prev,
          [sectionKey]: nextSectionMeta,
        }));
      } catch {
        setSectionPaging((prev) => ({
          ...prev,
          [sectionKey]: { ...prev[sectionKey], loadingMore: false },
        }));
      } finally {
        sectionFetchingRef.current[sectionKey] = false;
      }
    },
    [loading, sectionPaging, selectedLang, settings.artworkSource]
  );

  useEffect(() => {
    if (!langReady) return;
    fetchHome();
  }, [langReady, fetchHome]);

  const seedTrackId = recentlyPlayed[0]?.id || favorites[0]?.id || '';

  useEffect(() => {
    if (!seedTrackId) {
      setRecommendedForYou([]);
      return;
    }
    const artworkSource = settings.artworkSource || 'jiosaavn';
    const recKey = `${seedTrackId}::${artworkSource}`;
    const cachedRec = getCachedRecFeed(uid, recKey);
    if (cachedRec) {
      setRecommendedForYou(cachedRec);
      return;
    }

    let active = true;
    fetch(
      `/api/music/song/${encodeURIComponent(seedTrackId)}?artworkSource=${encodeURIComponent(
        artworkSource
      )}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.relatedSongs)) {
          const sliced = d.relatedSongs.slice(0, 12);
          setCachedRecFeed(uid, recKey, sliced);
          setRecommendedForYou(sliced);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [seedTrackId, settings.artworkSource, uid]);

  const greeting = useMemo(() => getTimeGreeting(), []);
  const firstName = useMemo(() => {
    const raw =
      userProfile?.displayName ||
      currentUser?.displayName ||
      currentUser?.email?.split('@')[0] ||
      '';
    return raw.trim().split(/\s+/)[0] || '';
  }, [userProfile?.displayName, currentUser?.displayName, currentUser?.email]);

  const [tagline, setTagline] = useState(HOME_TAGLINES[0]);
  useEffect(() => {
    setTagline(HOME_TAGLINES[Math.floor(Math.random() * HOME_TAGLINES.length)]);
  }, [selectedLang]);

  const selectedLangLabel =
    SUPPORTED_LANGUAGES.find((l) => l.id === selectedLang)?.label || 'Indian';

  const trendingSongs = homeData?.trendingSongs || [];
  const mostPlayedWeekly = homeData?.mostPlayedWeekly || [];
  const newReleases = homeData?.newReleases || [];
  const popularArtists = homeData?.popularArtists || [];
  const recommendedPlaylists = homeData?.recommendedPlaylists || [];

  return (
    <div
      className="min-h-screen text-white pb-36 md:pb-24 overflow-x-hidden"
      style={{
        background: 'linear-gradient(180deg, #163326 0%, #121212 360px, #121212 100%)',
      }}
    >
      <MusicNavbar />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-9 sm:space-y-10">
        {/* A. GREETING & CONCEPT DAILY MIX CARD */}
        <section className="space-y-5">
          <div className="space-y-1">
            {homeData?.fallbackUsed && (
              <span className="inline-block mb-1 px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                iTunes Fallback Active
              </span>
            )}
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white flex items-center gap-2.5 flex-wrap">
              <span>{firstName ? `${greeting}, ${firstName}` : greeting}</span>
              <Heart size={26} className="text-[#1ed760] fill-[#1ed760] shrink-0" aria-hidden="true" />
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300">{tagline}</p>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#123828] via-[#0e2a1e] to-[#0a1d15] border border-[#1ed760]/20 p-5 sm:p-6 shadow-xl flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#1ed760]/15 text-[#1ed760] text-[10px] font-black uppercase tracking-wider">
                Your Daily Mix
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Top 20 {selectedLangLabel} Hits
              </h2>
              <p className="text-xs sm:text-sm text-neutral-300">
                Trending across {selectedLangLabel.toLowerCase()} music today.
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-1">
              <div className="flex items-center gap-2.5">
                {trendingSongs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => playAlbumOrPlaylist(trendingSongs)}
                    className="px-5 py-2.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-black font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition active:scale-95 cursor-pointer"
                  >
                    <Play size={16} fill="currentColor" />
                    <span>Play Mix</span>
                  </button>
                )}

                <Link
                  href="/musics/library"
                  className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs sm:text-sm transition"
                >
                  Library
                </Link>
              </div>

              {trendingSongs.length > 0 && (
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(trendingSongs, { shuffleStart: true })}
                  className="p-2.5 rounded-full text-neutral-200 hover:text-[#1ed760] hover:bg-white/10 transition cursor-pointer"
                  title="Shuffle Top 20 Mix"
                  aria-label="Shuffle Top 20 Mix"
                >
                  <Shuffle size={19} />
                </button>
              )}
            </div>
          </div>

          {/* Language Underline Strip */}
          <div className="border-b border-white/10 flex items-center gap-5 overflow-x-auto no-scrollbar">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = selectedLang === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setSelectedLang(lang.id)}
                  className={`pb-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#1ed760] text-white'
                      : 'border-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-rose-200 text-xs sm:text-sm">
              <AlertCircle size={18} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchHome({ force: true })}
              className="px-3.5 py-1.5 rounded-lg bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        )}

        {/* YOU MAY LIKE (Endless Horizontal Scroll from Followed & Selected Artists) */}
        <YouMayLikeSection selectedLang={selectedLang} />

        {/* H. RECOMMENDED PLAYLISTS */}
        <MusicSection
          title="Recommended Playlists"
          subtitle=""
          icon=""
          enableExpandToggle
        >
          {loading ? (
            <MusicCarouselSkeleton count={6} />
          ) : (
            recommendedPlaylists.map((pl) => <AlbumCard key={`pl-${pl.id}`} item={pl} kind="playlist" />)
          )}
        </MusicSection>

        {/* B. CONTINUE LISTENING */}
        {recentlyPlayed.length > 0 && (
          <MusicSection
            title="Continue Listening"
            subtitle=""
            icon=""
            seeAllHref="/musics/library?tab=recent"
          >
            {recentlyPlayed.slice(0, 14).map((song) => (
              <SongCard key={`cont-${song.id}`} song={song} queueContext={recentlyPlayed} />
            ))}
          </MusicSection>
        )}

        {/* C. TRENDING INDIAN MUSIC TODAY */}
        <MusicSection
          title={`Trending Today`}
          subtitle=""
          icon={Flame}
          enableExpandToggle
          onLoadMore={() => loadMoreHomeSection('trending')}
          hasMore={!loading && sectionPaging.trending.hasMore}
          loadingMore={sectionPaging.trending.loadingMore}
        >
          {loading ? (
            <MusicCarouselSkeleton count={7} />
          ) : trendingSongs.length > 0 ? (
            trendingSongs.map((song, idx) => (
              <SongCard
                key={`trend-${song.id}-${idx}`}
                song={song}
                rank={idx + 1}
                queueContext={trendingSongs}
              />
            ))
          ) : (
            <p className="text-xs text-neutral-400 py-6">
              No trending results returned for this language right now.
            </p>
          )}
        </MusicSection>

        {/* D. MOST PLAYED THIS WEEK */}
        <MusicSection
          title="Most Played This Week"
          subtitle=""
          icon=""
          enableExpandToggle={mostPlayedWeekly.length > 0}
        >
          {loading ? (
            <MusicCarouselSkeleton count={5} />
          ) : mostPlayedWeekly.length > 0 ? (
            mostPlayedWeekly.map((song, idx) => (
              <SongCard
                key={`weekly-${song.id}`}
                song={song}
                rank={idx + 1}
                queueContext={mostPlayedWeekly}
              />
            ))
          ) : (
            <div className="w-full rounded-xl bg-[#181818] border border-white/[0.06] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Weekly Charts Warm-Up</p>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Play any song across GaneshSpace to populate the live weekly Top 20 charts.
                </p>
              </div>
              {trendingSongs[0] && (
                <button
                  type="button"
                  onClick={() => playAlbumOrPlaylist(trendingSongs)}
                  className="px-4 py-2 rounded-lg bg-[#1ed760] text-black font-bold text-xs shrink-0 cursor-pointer"
                >
                  Start Listening
                </button>
              )}
            </div>
          )}
        </MusicSection>

        {/* E. NEW RELEASES */}
        <MusicSection
          title="New Releases"
          subtitle=""
          icon=""
          enableExpandToggle
          onLoadMore={() => loadMoreHomeSection('new_releases')}
          hasMore={!loading && sectionPaging.new_releases.hasMore}
          loadingMore={sectionPaging.new_releases.loadingMore}
        >
          {loading ? (
            <MusicCarouselSkeleton count={7} />
          ) : (
            newReleases.map((album) => <AlbumCard key={`new-${album.id}`} item={album} kind="album" />)
          )}
        </MusicSection>

        {/* F. POPULAR ARTISTS */}
        <MusicSection
          title="Popular Artists"
          subtitle=""
          icon=""
          seeAllHref="/musics/search?type=artists&q=indian%20singers"
          onLoadMore={() => loadMoreHomeSection('popular_artists')}
          hasMore={!loading && sectionPaging.popular_artists.hasMore}
          loadingMore={sectionPaging.popular_artists.loadingMore}
          loadingMoreNodes={
            <>
              <MusicArtistSkeletonItem />
              <MusicArtistSkeletonItem />
              <MusicArtistSkeletonItem />
              <MusicArtistSkeletonItem />
            </>
          }
        >
          {loading ? (
            <MusicArtistRowSkeleton count={8} />
          ) : (
            popularArtists.map((artist) => <ArtistCircleCard key={`art-${artist.id}`} artist={artist} />)
          )}
        </MusicSection>

        {/* G. MOOD & GENRE DISCOVERY (Editorial Color Tiles) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
                Mood &amp; Genre Discovery
              </h2>
            </div>
            <Link href="/musics/search" className="text-xs font-bold text-[#1ed760] hover:underline">
              Explore →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {MOOD_DISCOVERY_ITEMS.map((mood) => (
              <Link
                key={mood.id}
                href={`/musics/mood/${encodeURIComponent(mood.id)}?language=${encodeURIComponent(selectedLang)}`}
                className={`group relative overflow-hidden rounded-xl bg-gradient-to-br ${mood.gradient} border border-white/10 hover:border-white/30 p-4 transition-all duration-200 hover:-translate-y-0.5 shadow-md`}
              >
                <div className="space-y-1 relative z-10">
                  <span className="text-sm sm:text-base font-black text-white block">
                    {mood.label}
                  </span>
                  <span className="text-[11px] text-white/80 line-clamp-2 leading-snug">
                    {mood.subtitle}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* RECENT PLAYLISTS YOU'VE LISTENED TO */}
        {recentPlaylists.length > 0 && (
          <MusicSection
            title="Recent Playlists"
            subtitle=""
            icon=""
            seeAllHref="/musics/library?tab=recent_playlists"
          >
            {recentPlaylists.slice(0, 14).map((pl) => (
              <AlbumCard key={`recpl-${pl.id}`} item={pl} kind="playlist" />
            ))}
          </MusicSection>
        )}

        {/* I. PERSONALIZED SECTIONS */}
        {favorites.length > 0 && (
          <MusicSection
            title="Your Favorites"
            subtitle="Tracks you liked across GaneshSpace Music"
            icon={Heart}
            seeAllHref="/musics/library?tab=favorites"
          >
            {favorites.slice(0, 14).map((song) => (
              <SongCard key={`fav-${song.id}`} song={song} queueContext={favorites} />
            ))}
          </MusicSection>
        )}

        {(playlists.length > 0 || smartPlaylists.length > 0) && (
          <MusicSection
            title="Your Playlists"
            subtitle=""
            icon=""
            seeAllHref="/musics/library?tab=playlists"
          >
            {[...playlists.map((p) => ({ ...p, isUserPlaylist: true })), ...smartPlaylists].map(
              (pl) => (
                <AlbumCard
                  key={`mypl-${pl.id}`}
                  item={{ ...pl, isUserPlaylist: true }}
                  kind="playlist"
                />
              )
            )}
          </MusicSection>
        )}

        {recommendedForYou.length > 0 && (
          <MusicSection
            title="Recommended For You"
            subtitle=""
            icon=""
          >
            {recommendedForYou.map((song) => (
              <SongCard key={`rec-${song.id}`} song={song} queueContext={recommendedForYou} />
            ))}
          </MusicSection>
        )}
      </main>

      {!loading && Boolean(homeData) && <CookieConsentBanner />}
    </div>
  );
}

export default function MusicsHomePage() {
  return (
    <AuthGuard requireOnboarding={true}>
      <MusicsHomeContent />
    </AuthGuard>
  );
}

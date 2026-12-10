"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { getNormalizedTitleKey } from '../../../lib/music/queueAlgorithm';
import SongCard from '../cards/SongCard';
import HorizontalScrollWrapper from './HorizontalScrollWrapper';

const YML_TTL_MS = 15 * 60 * 1000;
const YML_MEMORY_CACHE = new Map();

function readYmlSessionCache(uid, sigKey) {
  if (!uid) return null;
  const memKey = `${uid}::${sigKey}`;
  const mem = YML_MEMORY_CACHE.get(memKey);
  if (mem && Date.now() - mem.cachedAt < YML_TTL_MS && Array.isArray(mem.songs) && mem.songs.length > 0) {
    return mem;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`gs_musics_yml_cache_v2_${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Support map of entries or single legacy entry
    const candidate = parsed?.[sigKey] || (parsed?.sigKey === sigKey ? parsed : null);
    if (
      candidate &&
      Array.isArray(candidate.songs) &&
      candidate.songs.length > 0 &&
      Date.now() - candidate.cachedAt < YML_TTL_MS
    ) {
      YML_MEMORY_CACHE.set(memKey, candidate);
      return candidate;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeYmlSessionCache(uid, sigKey, payload) {
  if (!uid) return;
  const memKey = `${uid}::${sigKey}`;
  const existing = YML_MEMORY_CACHE.get(memKey);
  const entry = {
    sigKey,
    songs: payload.songs,
    page: payload.page,
    hasMore: payload.hasMore,
    scrollLeft: typeof payload.scrollLeft === 'number' ? payload.scrollLeft : (existing?.scrollLeft || 0),
    cachedAt: payload.cachedAt || Date.now(),
  };
  YML_MEMORY_CACHE.set(memKey, entry);
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(`gs_musics_yml_cache_v2_${uid}`);
      const map = raw ? JSON.parse(raw) : {};
      const safeMap = map && typeof map === 'object' && !Array.isArray(map) && !map.sigKey ? map : {};
      const trimmedEntries = Object.entries(safeMap)
        .filter(([k]) => k !== sigKey)
        .slice(-3);
      trimmedEntries.push([sigKey, { ...entry, songs: entry.songs.slice(0, 60) }]);
      window.sessionStorage.setItem(
        `gs_musics_yml_cache_v2_${uid}`,
        JSON.stringify(Object.fromEntries(trimmedEntries))
      );
    } catch {
      // Ignore quota errors
    }
  }
}

function SongSkeletonCard() {
  return (
    <div className="w-[158px] sm:w-[180px] shrink-0 rounded-xl bg-[#181818] border border-white/[0.04] p-3 space-y-3">
      <div className="aspect-square w-full rounded-lg bg-white/10 animate-pulse" />
      <div className="space-y-2">
        <div className="h-3.5 w-4/5 rounded bg-white/10 animate-pulse" />
        <div className="h-2.5 w-3/5 rounded bg-white/5 animate-pulse" />
      </div>
      <div className="pt-2 border-t border-white/[0.06] flex justify-between">
        <div className="h-2.5 w-8 rounded bg-white/5 animate-pulse" />
        <div className="h-2.5 w-10 rounded bg-white/5 animate-pulse" />
      </div>
    </div>
  );
}

export default function YouMayLikeSection({ selectedLang = 'hindi' }) {
  const { currentUser, userProfile } = useAuth();
  const { followedArtists, settings, recentlyPlayed } = useMusicPlayer();

  const uid = currentUser?.uid || '';
  const artworkSource = settings?.artworkSource || 'jiosaavn';

  // Combine user's followed artists + onboarding selected artists (deduplicated)
  const combinedArtists = useMemo(() => {
    const map = new Map();
    const sources = [
      ...(Array.isArray(followedArtists) ? followedArtists : []),
      ...(Array.isArray(userProfile?.selectedArtists) ? userProfile.selectedArtists : []),
      ...(Array.isArray(settings?.selectedArtists) ? settings.selectedArtists : []),
    ];
    for (const a of sources) {
      if (a && (a.id || a.name)) {
        const key = String(a.id || a.name).toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: String(a.id || ''),
            name: String(a.name || ''),
            dominantLanguage: String(a.dominantLanguage || '').toLowerCase(),
          });
        }
      }
    }
    return Array.from(map.values());
  }, [followedArtists, userProfile?.selectedArtists, settings?.selectedArtists]);

  // Sorted deterministic cache key scoped by selectedLang so changing language refreshes You May Like
  const sigKey = useMemo(() => {
    const artistSig = combinedArtists
      .map((a) => `${a.id}:${a.name}`.toLowerCase())
      .sort()
      .join('|');
    return `${artistSig || 'default'}::lang:${selectedLang}::${artworkSource}`;
  }, [combinedArtists, selectedLang, artworkSource]);

  // Synchronous initial hydration from memory/session cache to avoid reload flash on Back
  const initialCached = useMemo(() => readYmlSessionCache(uid, sigKey), [uid, sigKey]);

  const [songs, setSongs] = useState(() => initialCached?.songs || []);
  const [page, setPage] = useState(() => initialCached?.page || 0);
  const [hasMore, setHasMore] = useState(() => (initialCached ? Boolean(initialCached.hasMore) : true));
  const [loadingInitial, setLoadingInitial] = useState(() => !initialCached);
  const [loadingMore, setLoadingMore] = useState(false);

  const scrollContainerRef = useRef(null);
  const sentinelRef = useRef(null);
  const fetchingPageRef = useRef(false);
  const latestSigRef = useRef(sigKey);
  const scrollRafRef = useRef(null);

  useEffect(() => {
    latestSigRef.current = sigKey;
  }, [sigKey]);

  const recentBlocked = useMemo(() => {
    const recent75 = (Array.isArray(recentlyPlayed) ? recentlyPlayed : []).slice(0, 75);
    const idSet = new Set(recent75.map((s) => String(s?.id || '')).filter(Boolean));
    const titleSet = new Set(recent75.map((s) => getNormalizedTitleKey(s)).filter(Boolean));
    const excludeIds = Array.from(idSet);
    const excludeTitles = recent75.map((s) => s?.title).filter(Boolean);
    return { idSet, titleSet, excludeIds, excludeTitles };
  }, [recentlyPlayed]);

  const fetchPage = useCallback(
    async (targetPage, existingSongs = []) => {
      if (!uid || fetchingPageRef.current) return;
      fetchingPageRef.current = true;
      const requestSig = sigKey;

      if (targetPage === 1) setLoadingInitial(true);
      else setLoadingMore(true);

      try {
        const res = await fetch('/api/music/you-may-like', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            artists: combinedArtists,
            language: selectedLang,
            page: targetPage,
            limit: 12,
            artworkSource,
            excludeIds: [
              ...recentBlocked.excludeIds,
              ...existingSongs.map((s) => s?.id).filter(Boolean),
            ].slice(0, 180),
            excludeTitles: [
              ...recentBlocked.excludeTitles,
              ...existingSongs.map((s) => s?.title).filter(Boolean),
            ].slice(0, 180),
          }),
        });
        const data = await res.json();
        if (latestSigRef.current !== requestSig) return;

        if (data?.success && Array.isArray(data.songs)) {
          const seen = new Set([
            ...existingSongs.map((s) => String(s?.id || '')),
            ...recentBlocked.idSet,
          ]);
          const seenTitles = new Set([
            ...existingSongs.map((s) => getNormalizedTitleKey(s)).filter(Boolean),
            ...recentBlocked.titleSet,
          ]);
          const fresh = data.songs.filter((s) => {
            if (!s?.id || seen.has(String(s.id))) return false;
            const tk = getNormalizedTitleKey(s);
            if (tk && seenTitles.has(tk)) return false;
            seen.add(String(s.id));
            if (tk) seenTitles.add(tk);
            return true;
          });
          const merged = [...existingSongs, ...fresh];
          const nextHasMore = Boolean(data.hasMore) && (fresh.length > 0 || targetPage < 3);

          setSongs(merged);
          setPage(targetPage);
          setHasMore(nextHasMore);
          writeYmlSessionCache(uid, requestSig, {
            songs: merged,
            page: targetPage,
            hasMore: nextHasMore,
          });
        } else {
          setHasMore(false);
        }
      } catch {
        if (targetPage === 1 && existingSongs.length === 0) {
          setHasMore(false);
        }
      } finally {
        fetchingPageRef.current = false;
        setLoadingInitial(false);
        setLoadingMore(false);
      }
    },
    [uid, sigKey, combinedArtists, selectedLang, artworkSource, recentBlocked]
  );

  // Synchronously restore from cache (and scrollLeft) before paint whenever uid/sigKey settles
  useLayoutEffect(() => {
    if (!uid) return;
    fetchingPageRef.current = false;
    const cached = readYmlSessionCache(uid, sigKey);
    if (cached && cached.songs.length > 0) {
      const seenCachedTitles = new Set(recentBlocked.titleSet);
      const filteredCached = cached.songs.filter((s) => {
        if (!s?.id || recentBlocked.idSet.has(String(s.id))) return false;
        const tk = getNormalizedTitleKey(s);
        if (tk && seenCachedTitles.has(tk)) return false;
        if (tk) seenCachedTitles.add(tk);
        return true;
      });
      if (filteredCached.length > 0) {
        setSongs(filteredCached);
        setPage(cached.page || 1);
        setHasMore(Boolean(cached.hasMore));
        setLoadingInitial(false);
        setLoadingMore(false);
        if (scrollContainerRef.current && typeof cached.scrollLeft === 'number' && cached.scrollLeft > 0) {
          scrollContainerRef.current.scrollLeft = cached.scrollLeft;
        }
        return;
      }
    }
    setSongs([]);
    setPage(0);
    setHasMore(true);
    fetchPage(1, []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, sigKey]);

  const loadNextPage = useCallback(() => {
    if (!hasMore || loadingInitial || loadingMore || fetchingPageRef.current) return;
    fetchPage(page + 1, songs);
  }, [hasMore, loadingInitial, loadingMore, fetchPage, page, songs]);

  // Horizontal scroll listener: saves scrollLeft & triggers endless load
  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    if (!scrollRafRef.current && uid && songs.length > 0) {
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const current = readYmlSessionCache(uid, sigKey);
        if (current) {
          writeYmlSessionCache(uid, sigKey, {
            ...current,
            scrollLeft: el.scrollLeft,
          });
        }
      });
    }

    if (!hasMore || loadingMore || loadingInitial) return;
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 320) {
      loadNextPage();
    }
  }, [uid, sigKey, songs.length, hasMore, loadingMore, loadingInitial, loadNextPage]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current) window.cancelAnimationFrame(scrollRafRef.current);
    };
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    const sentinel = sentinelRef.current;
    if (!container || !sentinel || !hasMore || loadingInitial) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadNextPage();
        }
      },
      {
        root: container,
        rootMargin: '0px 260px 0px 0px',
        threshold: 0.01,
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadingInitial, loadNextPage, songs.length]);

  const artistSubtitle = useMemo(() => {
    if (combinedArtists.length === 0) return 'Personalized picks based on your music taste';
    const names = combinedArtists.slice(0, 3).map((a) => a.name);
    const extra = combinedArtists.length > 3 ? ` +${combinedArtists.length - 3} more` : '';
    return `Inspired by ${names.join(', ')}${extra}`;
  }, [combinedArtists]);

  const visibleSongs = useMemo(() => {
    const out = [];
    const seenIds = new Set(recentBlocked.idSet);
    const seenTitles = new Set(recentBlocked.titleSet);
    for (const s of songs) {
      if (!s?.id || seenIds.has(String(s.id))) continue;
      const tk = getNormalizedTitleKey(s);
      if (tk && seenTitles.has(tk)) continue;
      seenIds.add(String(s.id));
      if (tk) seenTitles.add(tk);
      out.push(s);
    }
    return out;
  }, [songs, recentBlocked]);

  if (!loadingInitial && visibleSongs.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
              You may like
            </h2>
          </div>
        </div>

        <Link
          href="/preferences?step=artists"
          className="text-xs font-bold text-[#1ed760] hover:underline shrink-0"
        >
          Tune Artists
        </Link>
      </div>

      <HorizontalScrollWrapper
        scrollRef={scrollContainerRef}
        onScroll={handleScroll}
        hasMore={hasMore}
        className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar smooth-scroll-gpu pb-2 -mx-1 px-1"
      >
        {loadingInitial ? (
          Array.from({ length: 7 }).map((_, idx) => <SongSkeletonCard key={`yml-init-${idx}`} />)
        ) : (
          <>
            {visibleSongs.map((song, idx) => (
              <SongCard
                key={`yml-${song.id}-${idx}`}
                song={song}
                queueContext={visibleSongs}
              />
            ))}

            {loadingMore &&
              Array.from({ length: 4 }).map((_, idx) => (
                <SongSkeletonCard key={`yml-more-${idx}`} />
              ))}

            {hasMore && (
              <div
                ref={sentinelRef}
                aria-hidden="true"
                className="w-4 shrink-0"
              />
            )}
          </>
        )}
      </HorizontalScrollWrapper>
    </section>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Disc3, ListMusic, Loader2, Pause, Play, Shuffle, X } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { generateAlgorithmicNextQueue } from '../../../lib/music/musicService';
import { formatDurationCompact } from '../../../lib/music/matchers';

const AUTO_SLIDE_MS = 10000;
const TRANSITION_MS = 450;

function dedupeById(list = []) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export default function DailyMixCarousel({
  selectedLang = 'hindi',
  selectedLangLabel = 'Indian',
  trendingSongs = [],
  mostPlayedWeekly = [],
  favorites = [],
  recentlyPlayed = [],
  recommendedForYou = [],
  followedArtists = [],
  userProfile = null,
  artworkSource = 'jiosaavn',
}) {
  const router = useRouter();
  const { currentTrack, isPlaying, playAlbumOrPlaylist, playSong, togglePlayPause } = useMusicPlayer();

  const [trackIndex, setTrackIndex] = useState(1);
  const [animateTransition, setAnimateTransition] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [loadingCardId, setLoadingCardId] = useState('');

  const [mounted, setMounted] = useState(false);
  const [queueModalCard, setQueueModalCard] = useState(null);
  const [queueModalTracks, setQueueModalTracks] = useState([]);
  const [queueModalLoading, setQueueModalLoading] = useState(false);
  const modalQueueCacheRef = useRef(new Map());

  useEffect(() => {
    setMounted(true);
  }, []);

  const pointerRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    dx: 0,
    horizontalLocked: false,
    didDrag: false,
  });

  const userArtists = useMemo(() => {
    const combined = [
      ...(Array.isArray(followedArtists) ? followedArtists : []),
      ...(Array.isArray(userProfile?.selectedArtists) ? userProfile.selectedArtists : []),
    ];
    const seen = new Set();
    return combined.filter((a) => {
      const name = (a?.name || '').trim().toLowerCase();
      if (!name || seen.has(name)) return false;
      seen.add(name);
      return true;
    });
  }, [followedArtists, userProfile?.selectedArtists]);

  const cards = useMemo(() => {
    const artistNames = userArtists.map((a) => a.name).filter(Boolean);
    const artistSet = new Set(artistNames.map((n) => n.toLowerCase()));

    // Card 1: Always Green
    const card1Tracks = dedupeById([...trendingSongs, ...mostPlayedWeekly]).slice(0, 20);

    // Card 2: Artist & Taste Algorithmic Mix (Indigo / Sky)
    const artistMatched = dedupeById([
      ...recentlyPlayed,
      ...favorites,
      ...recommendedForYou,
      ...trendingSongs,
      ...mostPlayedWeekly,
    ]).filter((song) => {
      if (artistSet.size === 0) return true;
      const text = `${song.primaryArtistsText || ''} ${song.subtitle || ''}`.toLowerCase();
      return Array.from(artistSet).some((name) => text.includes(name));
    });
    const card2Tracks = (artistMatched.length >= 4
      ? artistMatched
      : dedupeById([...recommendedForYou, ...recentlyPlayed, ...trendingSongs])
    ).slice(0, 20);

    const card2Title =
      artistNames.length >= 2
        ? `${artistNames[0]} & ${artistNames[1]} Radio`
        : artistNames.length === 1
          ? `${artistNames[0]} Mix`
          : `${selectedLangLabel} Taste Radio`;

    // Card 3: Favorites & Similar Vibes / Weekly Hot (Warm Amber)
    const card3Tracks = dedupeById([
      ...favorites,
      ...recommendedForYou,
      ...mostPlayedWeekly,
      ...trendingSongs,
    ]).slice(0, 20);

    const card3HasFavs = favorites.length > 0;
    const card3Title = card3HasFavs ? 'Liked & Similar Vibes' : 'Most Played This Week';
    const card3Subtitle = card3HasFavs && favorites[0]?.title
      ? `Blended around "${favorites[0].title}" and tracks matched to your taste.`
      : `Top replayed ${selectedLangLabel.toLowerCase()} tracks right now.`;

    // Card 4: Discovery / Fresh Mix (Deep Violet / Fuchsia)
    const discoveryPool = dedupeById([
      ...recommendedForYou.slice().reverse(),
      ...mostPlayedWeekly.slice().reverse(),
      ...trendingSongs.slice().reverse(),
    ]);

    return [
      {
        id: 'daily-top-20',
        badge: 'Your Daily Mix',
        title: `Top 20 ${selectedLangLabel} Hits`,
        subtitle: `Trending across ${selectedLangLabel.toLowerCase()} music today.`,
        tracks: card1Tracks,
        cardGradient: 'from-[#123828] via-[#0e2a1e] to-[#0a1d15] border-[#1ed760]/25',
        badgeClass: 'bg-[#1ed760]/15 text-[#1ed760]',
        buttonClass: 'bg-[#1ed760] hover:bg-[#1fdf64] text-black',
        shuffleClass: 'hover:text-[#1ed760]',
        dotActiveClass: 'bg-[#1ed760]',
        secondaryHref: '/musics/library',
        secondaryLabel: 'Library',
      },
      {
        id: 'artist-taste-mix',
        badge: 'For Your Taste',
        title: card2Title,
        subtitle: artistNames.length
          ? 'Curated from your selected & followed artists.'
          : 'Algorithmic queue tailored to your recent plays.',
        tracks: card2Tracks,
        cardGradient: 'from-[#1a264d] via-[#131b38] to-[#0b1024] border-sky-400/25',
        badgeClass: 'bg-sky-400/15 text-sky-300',
        buttonClass: 'bg-sky-400 hover:bg-sky-300 text-black',
        shuffleClass: 'hover:text-sky-300',
        dotActiveClass: 'bg-sky-400',
        secondaryHref: '/preferences',
        secondaryLabel: 'Tune Artists',
      },
      {
        id: 'favorites-vibes-mix',
        badge: card3HasFavs ? 'Your Archive Mix' : 'Weekly Chart Mix',
        title: card3Title,
        subtitle: card3Subtitle,
        tracks: card3Tracks,
        cardGradient: 'from-[#3f2312] via-[#2b170c] to-[#1a0e07] border-amber-400/25',
        badgeClass: 'bg-amber-400/15 text-amber-300',
        buttonClass: 'bg-amber-400 hover:bg-amber-300 text-black',
        shuffleClass: 'hover:text-amber-300',
        dotActiveClass: 'bg-amber-400',
        secondaryHref: '/musics/library?tab=favorites',
        secondaryLabel: 'Favorites',
      },
      {
        id: 'discovery-night-mix',
        badge: 'Endless Discovery',
        title: `Fresh ${selectedLangLabel} Discovery`,
        subtitle: 'Fresh radio picks and deep cuts tuned to your mood.',
        tracks: discoveryPool,
        cardGradient: 'from-[#34163d] via-[#230e2a] to-[#140818] border-fuchsia-400/25',
        badgeClass: 'bg-fuchsia-400/15 text-fuchsia-300',
        buttonClass: 'bg-fuchsia-400 hover:bg-fuchsia-300 text-black',
        shuffleClass: 'hover:text-fuchsia-300',
        dotActiveClass: 'bg-fuchsia-400',
        secondaryHref: '/musics/search',
        secondaryLabel: 'Explore',
      },
    ];
  }, [
    userArtists,
    trendingSongs,
    mostPlayedWeekly,
    recentlyPlayed,
    favorites,
    recommendedForYou,
    selectedLangLabel,
  ]);

  const cardCount = cards.length;
  const extendedCards = useMemo(() => {
    if (cardCount <= 1) return cards;
    return [cards[cardCount - 1], ...cards, cards[0]];
  }, [cards, cardCount]);

  const activeDotIndex = ((trackIndex - 1) % cardCount + cardCount) % cardCount;

  const snapIfClone = useCallback(
    (idx) => {
      if (cardCount <= 1) return;
      if (idx === 0 || idx === cardCount + 1) {
        const target = idx === 0 ? cardCount : 1;
        setAnimateTransition(false);
        setTrackIndex(target);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setAnimateTransition(true);
          });
        });
      }
    },
    [cardCount]
  );

  // Fallback timer in case onTransitionEnd does not fire (e.g., background tab)
  useEffect(() => {
    if (cardCount <= 1) return undefined;
    if (trackIndex === 0 || trackIndex === cardCount + 1) {
      const t = setTimeout(() => snapIfClone(trackIndex), TRANSITION_MS + 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [trackIndex, cardCount, snapIfClone]);

  // Endless auto-slide every 10s (paused while dragging, hovered, or viewing modal)
  useEffect(() => {
    if (cardCount <= 1 || isDragging || isHovered || queueModalCard) return undefined;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setAnimateTransition(true);
      setTrackIndex((prev) => (prev >= cardCount + 1 ? 1 : prev + 1));
    }, AUTO_SLIDE_MS);
    return () => clearInterval(timer);
  }, [cardCount, isDragging, isHovered, queueModalCard, trackIndex]);

  const goToSlide = (realIdx) => {
    setAnimateTransition(true);
    setTrackIndex(realIdx + 1);
  };

  const openMixDetailsPage = (card) => {
    if (!card?.id) return;
    const mixId = `mix-${card.id}`;
    const cacheKey = `${card.id}:${selectedLang}:${artworkSource}`;
    const tracks =
      modalQueueCacheRef.current.get(cacheKey) ||
      (Array.isArray(card.tracks) ? card.tracks : []);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(
          `gs_mix_playlist_${mixId}`,
          JSON.stringify({
            id: mixId,
            title: card.title,
            subtitle: card.subtitle,
            badge: card.badge,
            language: selectedLang,
            image: tracks[0]?.image || '',
            songCount: tracks.length,
            tracks,
          })
        );
      } catch {}
    }
    router.push(
      `/musics/playlist/${encodeURIComponent(mixId)}?lang=${encodeURIComponent(
        selectedLang
      )}&title=${encodeURIComponent(card.title)}`
    );
  };

  /** Shared helper to resolve the full playable queue for any mix card. */
  const resolveTracksForCard = useCallback(
    async (card) => {
      if (!card) return [];
      const baseTracks = Array.isArray(card.tracks) ? card.tracks : [];
      if (baseTracks.length >= 15 && card.id !== 'discovery-night-mix') {
        return baseTracks.slice(0, 20);
      }

      const seedTrack =
        baseTracks[0] || recentlyPlayed[0] || favorites[0] || trendingSongs[0] || null;
      const excludeIds = card.id === 'discovery-night-mix'
        ? []
        : baseTracks.map((t) => String(t.id));

      const algoSongs = await generateAlgorithmicNextQueue({
        currentSong: seedTrack,
        language: selectedLang,
        preferredLanguages: userProfile?.preferredLanguages || [selectedLang],
        followedArtists,
        selectedArtists: userProfile?.selectedArtists || [],
        favorites,
        recentlyPlayed,
        excludeIds,
        limit: 20,
        artworkSource,
      });

      if (card.id === 'discovery-night-mix') {
        return dedupeById([...algoSongs, ...baseTracks]).slice(0, 20);
      }
      return dedupeById([...baseTracks, ...algoSongs]).slice(0, 20);
    },
    [
      selectedLang,
      userProfile?.preferredLanguages,
      userProfile?.selectedArtists,
      followedArtists,
      favorites,
      recentlyPlayed,
      trendingSongs,
      artworkSource,
    ]
  );

  // Lock background page scroll & bind Escape key whenever queue modal is open
  useEffect(() => {
    if (!queueModalCard) return undefined;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') setQueueModalCard(null);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [queueModalCard]);

  // Lazy-load mix queue tracks right after opening the queue modal
  useEffect(() => {
    if (!queueModalCard) return undefined;
    const cacheKey = `${queueModalCard.id}:${selectedLang}:${artworkSource}`;
    if (modalQueueCacheRef.current.has(cacheKey)) {
      setQueueModalTracks(modalQueueCacheRef.current.get(cacheKey));
      setQueueModalLoading(false);
      return undefined;
    }

    let active = true;
    setQueueModalLoading(true);
    setQueueModalTracks([]);
    resolveTracksForCard(queueModalCard)
      .then((list) => {
        if (!active) return;
        const resolved = list.length > 0 ? list : queueModalCard.tracks || trendingSongs;
        modalQueueCacheRef.current.set(cacheKey, resolved);
        setQueueModalTracks(resolved);
      })
      .catch(() => {
        if (active) setQueueModalTracks(queueModalCard.tracks || trendingSongs || []);
      })
      .finally(() => {
        if (active) setQueueModalLoading(false);
      });

    return () => {
      active = false;
    };
  }, [queueModalCard, selectedLang, artworkSource, resolveTracksForCard, trendingSongs]);

  const handlePlayCard = async (card, { shuffleStart = false } = {}) => {
    const cacheKey = `${card.id}:${selectedLang}:${artworkSource}`;
    if (modalQueueCacheRef.current.has(cacheKey)) {
      const cached = modalQueueCacheRef.current.get(cacheKey);
      if (cached?.length > 0) {
        playAlbumOrPlaylist(cached, { shuffleStart });
        return;
      }
    }

    if (Array.isArray(card.tracks) && card.tracks.length > 0 && card.id !== 'discovery-night-mix') {
      playAlbumOrPlaylist(card.tracks, { shuffleStart });
      return;
    }

    setLoadingCardId(card.id);
    try {
      const tracksToPlay = await resolveTracksForCard(card);
      if (tracksToPlay.length > 0) {
        modalQueueCacheRef.current.set(cacheKey, tracksToPlay);
        playAlbumOrPlaylist(tracksToPlay, { shuffleStart });
      }
    } finally {
      setLoadingCardId('');
    }
  };

  // Unified touch + mouse swipe handling for mobile & desktop
  const beginSwipe = (clientX, clientY) => {
    pointerRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      dx: 0,
      horizontalLocked: false,
      didDrag: false,
    };
  };

  const moveSwipe = (clientX, clientY) => {
    const state = pointerRef.current;
    if (!state.active) return;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;
    if (!state.horizontalLocked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        state.active = false;
        setIsDragging(false);
        setDragOffsetPx(0);
        return;
      }
      state.horizontalLocked = true;
    }
    state.didDrag = Math.abs(dx) > 10;
    state.dx = dx;
    setIsDragging(true);
    setAnimateTransition(false);
    setDragOffsetPx(dx);
  };

  const endSwipe = () => {
    const state = pointerRef.current;
    if (!state.active) return;
    const dx = state.dx;
    state.active = false;
    setIsDragging(false);
    setDragOffsetPx(0);
    setAnimateTransition(true);

    if (Math.abs(dx) > 42 && cardCount > 1) {
      if (dx < 0) {
        setTrackIndex((prev) => Math.min(cardCount + 1, prev + 1));
      } else {
        setTrackIndex((prev) => Math.max(0, prev - 1));
      }
    }
    setTimeout(() => {
      pointerRef.current.didDrag = false;
    }, 60);
  };

  return (
    <div className="space-y-3">
      <div
        className="relative overflow-hidden rounded-2xl touch-pan-y select-none"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          endSwipe();
        }}
        onTouchStart={(e) => {
          if (e.touches?.[0]) beginSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchMove={(e) => {
          if (e.touches?.[0]) moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchEnd={endSwipe}
        onTouchCancel={endSwipe}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          beginSwipe(e.clientX, e.clientY);
        }}
        onMouseMove={(e) => {
          if (pointerRef.current.active) moveSwipe(e.clientX, e.clientY);
        }}
        onMouseUp={endSwipe}
        onClickCapture={(e) => {
          if (pointerRef.current.didDrag) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div
          onTransitionEnd={() => snapIfClone(trackIndex)}
          style={{
            transform: `translate3d(calc(-${trackIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            transition:
              animateTransition && !isDragging
                ? `transform ${TRANSITION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : 'none',
          }}
          className="flex items-stretch w-full"
        >
          {extendedCards.map((card, i) => {
            const isBusy = loadingCardId === card.id;

            return (
              <div key={`${card.id}-slot-${i}`} className="w-full shrink-0 flex">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if (e.target.closest('button, a')) return;
                    openMixDetailsPage(card);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openMixDetailsPage(card);
                    }
                  }}
                  className={`relative w-full h-[196px] sm:h-[168px] rounded-2xl bg-gradient-to-br ${card.cardGradient} border p-5 sm:p-6 shadow-xl flex flex-col sm:flex-row sm:items-end justify-between gap-4 cursor-pointer`}
                >
                  {/* Top-Right Corner Mix Queue List Icon (no border or box, matches Shuffle style) */}
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setQueueModalCard(card);
                    }}
                    className={`absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-10 p-2.5 rounded-full text-neutral-200 ${card.shuffleClass} hover:bg-white/10 transition cursor-pointer`}
                    title={`View ${card.title} queue`}
                    aria-label={`View ${card.title} queue`}
                  >
                    <ListMusic size={19} />
                  </button>

                  <div className="space-y-1.5 min-w-0 pr-12 sm:pr-10">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${card.badgeClass}`}
                    >
                      {card.badge}
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white truncate">
                      {card.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-300 line-clamp-2">
                      {card.subtitle}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-1">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePlayCard(card)}
                        className={`px-5 py-2.5 rounded-full font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition active:scale-95 cursor-pointer disabled:opacity-60 ${card.buttonClass}`}
                      >
                        {isBusy ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <Play size={16} fill="currentColor" />
                        )}
                        <span>Play Mix</span>
                      </button>

                      <Link
                        href={card.secondaryHref}
                        className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs sm:text-sm transition"
                      >
                        {card.secondaryLabel}
                      </Link>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handlePlayCard(card, { shuffleStart: true })}
                      className={`p-2.5 rounded-full text-neutral-200 ${card.shuffleClass} hover:bg-white/10 transition cursor-pointer disabled:opacity-60`}
                      title={`Shuffle ${card.title}`}
                      aria-label={`Shuffle ${card.title}`}
                    >
                      <Shuffle size={19} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle Slide Indicator Dots */}
      {cardCount > 1 && (
        <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Daily mix slides">
          {cards.map((c, idx) => {
            const isActive = idx === activeDotIndex;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Show ${c.title}`}
                onClick={() => goToSlide(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  isActive ? `w-6 ${c.dotActiveClass}` : 'w-1.5 bg-white/25 hover:bg-white/45'
                }`}
              />
            );
          })}
        </div>
      )}

      {/* Mix Queue Songs Modal (lazy-loaded after modal opens) */}
      {mounted &&
        queueModalCard &&
        createPortal(
          <div
            className="fixed inset-0 z-[220] overscroll-contain bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setQueueModalCard(null)}
          >
            <div
              className="w-full sm:max-w-lg max-h-[82vh] bg-[#161616] border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div
                className={`p-4 sm:p-5 bg-gradient-to-br ${queueModalCard.cardGradient} border-b border-white/10 flex items-start justify-between gap-3 shrink-0`}
              >
                <div className="min-w-0 space-y-1">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${queueModalCard.badgeClass}`}
                  >
                    {queueModalCard.badge}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black text-white truncate">
                    {queueModalCard.title}
                  </h3>
                  <p className="text-xs text-neutral-300 line-clamp-1">
                    {queueModalLoading
                      ? 'Loading mix queue...'
                      : `${queueModalTracks.length} songs in this mix`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setQueueModalCard(null)}
                  className="p-2 rounded-lg bg-black/30 hover:bg-black/50 text-neutral-200 hover:text-white transition cursor-pointer shrink-0"
                  aria-label="Close mix queue"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Action Bar */}
              {!queueModalLoading && queueModalTracks.length > 0 && (
                <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      playAlbumOrPlaylist(queueModalTracks);
                      setQueueModalCard(null);
                    }}
                    className={`px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 transition cursor-pointer ${queueModalCard.buttonClass}`}
                  >
                    <Play size={14} fill="currentColor" />
                    <span>Play Mix</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playAlbumOrPlaylist(queueModalTracks, { shuffleStart: true });
                      setQueueModalCard(null);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Shuffle size={14} />
                    <span>Shuffle</span>
                  </button>
                </div>
              )}

              {/* Scrollable Queue Tracks */}
              <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-1">
                {queueModalLoading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <div key={`mq-sk-${idx}`} className="flex items-center gap-3 p-2 animate-pulse">
                      <div className="w-5 h-3 bg-white/10 rounded" />
                      <div className="w-11 h-11 rounded-md bg-white/10 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-2/3 bg-white/10 rounded" />
                        <div className="h-2.5 w-1/2 bg-white/10 rounded" />
                      </div>
                    </div>
                  ))
                ) : queueModalTracks.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-8">
                    No tracks loaded for this mix yet. Try pressing Play Mix.
                  </p>
                ) : (
                  queueModalTracks.map((song, idx) => {
                    const isCurrent = currentTrack?.id === song.id;
                    return (
                      <button
                        key={`mq-${song.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          if (isCurrent) {
                            togglePlayPause();
                          } else {
                            playSong(song, queueModalTracks);
                          }
                        }}
                        className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition cursor-pointer ${
                          isCurrent ? 'bg-white/10' : 'hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="w-5 text-[11px] font-mono text-neutral-500 text-center shrink-0">
                          {isCurrent ? (
                            isPlaying ? (
                              <Pause size={13} className="inline text-[#1ed760]" />
                            ) : (
                              <Play size={13} className="inline text-[#1ed760]" />
                            )
                          ) : (
                            idx + 1
                          )}
                        </span>

                        <div className="w-11 h-11 rounded-md overflow-hidden bg-white/5 shrink-0">
                          {song.image ? (
                            <img
                              src={song.image}
                              alt={song.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Disc3 size={18} className="text-neutral-500" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-bold truncate ${
                              isCurrent ? 'text-[#1ed760]' : 'text-white'
                            }`}
                          >
                            {song.title}
                          </p>
                          <p className="text-xs text-neutral-400 truncate mt-0.5">
                            {song.primaryArtistsText || song.subtitle || 'Artist'}
                          </p>
                        </div>

                        {song.durationSec > 0 && (
                          <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                            {formatDurationCompact(song.durationSec)}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

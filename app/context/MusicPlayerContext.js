"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  addTrackToUserPlaylist,
  buildSmartPlaylists,
  createUserPlaylist,
  deleteUserPlaylist,
  getFavoriteSongs,
  getFollowedArtists,
  getMusicSettings,
  getRecentlyPlayedSongs,
  getRecentPlaylists,
  getUserPlaylists,
  recordRecentPlaylistLocalAndFirestore,
  recordRecentlyPlayedLocalAndFirestore,
  removeTrackFromUserPlaylist,
  reorderPlaylistTrack,
  saveMusicSettings,
  toggleFavoriteSong,
  toggleFollowArtist,
  updateUserPlaylist,
} from '../lib/music/firestoreClient';
import { DEFAULT_MUSIC_SETTINGS } from '../types/music';
import {
  createTitleMatcher,
  fetchAlgorithmicQueue,
  getNormalizedTitleKey,
} from '../lib/music/queueAlgorithm';

const MusicPlayerContext = createContext(null);

const getPlayerStorageKey = (uid) => (uid ? `gs_music_player_state_v1_${uid}` : '');
const PLAYBACK_SPEED_STORAGE_KEY = 'gs_music_playback_speed_v1';
// Valid 44-byte silent PCM WAV used to user-gesture-unlock standby <audio> deck on Chrome/TWA/iOS
const SILENT_AUDIO_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function clampPlaybackRate(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  const clamped = Math.min(10, Math.max(0.25, num));
  return Math.round(clamped * 100) / 100;
}

export function useMusicPlayer() {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) {
    throw new Error('useMusicPlayer must be used inside <MusicPlayerProvider>');
  }
  return ctx;
}

function getEffectiveStreamUrl(song, settings) {
  if (!song) return { url: '', isPreview: false, sourceLabel: 'Unavailable' };
  if (song.customMediaUrl) {
    return { url: song.customMediaUrl, isPreview: false, sourceLabel: 'Authorized Custom Source' };
  }
  const qMap = song.streamUrlsByQuality || {};
  const prefQ = settings?.audioQuality || '320kbps';
  const saavnStream =
    qMap[prefQ] ||
    qMap['320kbps'] ||
    qMap['160kbps'] ||
    qMap['96kbps'] ||
    song.streamUrl ||
    '';

  if (saavnStream && !song.isPreviewOnly) {
    return { url: saavnStream, isPreview: false, sourceLabel: 'JioSaavn HD Stream' };
  }
  if (saavnStream && song.isPreviewOnly) {
    return { url: saavnStream, isPreview: true, sourceLabel: 'Official Preview' };
  }
  if (song.itunesPreviewUrl) {
    return { url: song.itunesPreviewUrl, isPreview: true, sourceLabel: 'Apple iTunes 30s Preview' };
  }
  return { url: '', isPreview: false, sourceLabel: 'No Audio Stream' };
}

function needsStreamEnrichment(song, forceRefresh = false) {
  if (!song || song.customMediaUrl) return false;
  return (
    forceRefresh ||
    (song.provider === 'jiosaavn' &&
      (song.isPreviewOnly ||
        !song.streamUrl ||
        !song.streamUrlsByQuality ||
        Object.keys(song.streamUrlsByQuality).length === 0))
  );
}

function syncMediaSessionMetadata(song) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !song) return;
  try {
    navigator.mediaSession.metadata = new window.MediaMetadata({
      title: song.title || 'Unknown Track',
      artist: song.primaryArtistsText || 'GaneshSpace Music',
      album: song.albumName || 'GaneshSpace',
      artwork: song.image
        ? [{ src: song.image, sizes: '512x512', type: 'image/jpeg' }]
        : [],
    });
  } catch {
    // Ignore unsupported MediaMetadata environments
  }
}

function syncMediaSessionPositionState(audio) {
  if (
    typeof navigator === 'undefined' ||
    !('mediaSession' in navigator) ||
    typeof navigator.mediaSession.setPositionState !== 'function' ||
    !audio
  ) {
    return;
  }
  const dur = Number(audio.duration);
  const pos = Number(audio.currentTime || 0);
  if (!Number.isFinite(dur) || dur <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: dur,
      playbackRate: Number(audio.playbackRate) > 0 ? audio.playbackRate : 1,
      position: Math.max(0, Math.min(pos, dur)),
    });
  } catch {
    // Ignore transient position state errors
  }
}

export function MusicPlayerProvider({ children }) {
  const { currentUser, userProfile } = useAuth();
  const uid = currentUser?.uid || '';

  const deck0Ref = useRef(null);
  const deck1Ref = useRef(null);
  const audioRef = useRef(null);
  const preloadAudioRef = useRef(null);
  const earlyAdvancedAttemptIdRef = useRef(-1);
  const plannedShuffleTargetRef = useRef({ queueLen: 0, forIndex: -1, nextIdx: -1 });
  const volumeRef = useRef(0.85);
  const isMutedRef = useRef(false);
  const unlockedDecksRef = useRef(new Set());
  const deckUnlockPromiseRef = useRef(new Map());
  const listenedSecondsRef = useRef(0);
  const playLoggedForSessionRef = useRef('');
  const playerRestoredUidRef = useRef('');

  // Playback retry & failure recovery refs (5s retry -> next song)
  const playbackAttemptIdRef = useRef(0);
  const retryTimersRef = useRef([]);
  const skipTimerRef = useRef(null);
  const trackStartedPlayingRef = useRef(false);
  const consecutiveFailCountRef = useRef(0);
  const retryActiveForAttemptRef = useRef(0);
  const queueRef = useRef([]);
  const queueIndexRef = useRef(-1);
  const preQueueLengthRef = useRef(0);
  const radioExcludeIdsRef = useRef([]);
  const radioExcludeTitlesRef = useRef([]);
  const recentlyPlayedRef = useRef([]);
  const playNextRef = useRef(null);
  const radioRequestIdRef = useRef(0);
  const endlessPrefetchingRef = useRef(false);
  const preEnrichedIdsRef = useRef(new Set());
  const currentTrackRef = useRef(null);
  const effectiveSourceRef = useRef({ url: '', isPreview: false, sourceLabel: 'No Audio Stream' });
  const uidRef = useRef('');
  const settingsRef = useRef(DEFAULT_MUSIC_SETTINGS);
  const shuffleRef = useRef(false);
  const repeatModeRef = useRef('off');
  const playbackRateRef = useRef(1);
  const isPlayingRef = useRef(false);
  const pausedByVoiceRef = useRef(false);
  const scheduleRetryAndNextRef = useRef(null);
  const lastMediaPosSyncRef = useRef(0);
  const lastTimeUpdateTsRef = useRef(0);
  const bgKeepaliveCtxRef = useRef(null);
  const bgKeepaliveOscRef = useRef(null);
  const bgKeepaliveDesiredRef = useRef(false);
  const bgKeepaliveSuspendTimerRef = useRef(null);
  const ensureBackgroundAudioKeepaliveRef = useRef(null);
  const suspendBackgroundAudioKeepaliveRef = useRef(null);
  const saveTimerRef = useRef(null);

  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [isExpanded, setIsExpandedState] = useState(false);
  const isExpandedRef = useRef(false);
  const [isLyricsFullscreen, setIsLyricsFullscreenState] = useState(false);
  const isLyricsFullscreenRef = useRef(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [showLyricsModal, setShowLyricsModal] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const [youtubeMode, setYoutubeMode] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutesState] = useState(0);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState(0);

  // User Library & Settings
  const [settings, setSettings] = useState(DEFAULT_MUSIC_SETTINGS);
  const [favorites, setFavorites] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [recentPlaylists, setRecentPlaylists] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [followedArtists, setFollowedArtists] = useState([]);
  const [playlistPickerSong, setPlaylistPickerSong] = useState(null);
  const [shareItem, setShareItem] = useState(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [ytDlpAvailable, setYtDlpAvailable] = useState(false);

  const currentTrack = queueIndex >= 0 && queue[queueIndex] ? queue[queueIndex] : null;
  const effectiveSource = useMemo(() => getEffectiveStreamUrl(currentTrack, settings), [currentTrack, settings]);
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);
  const followedArtistIds = useMemo(() => new Set(followedArtists.map((a) => a.id)), [followedArtists]);
  const smartPlaylists = useMemo(
    () => buildSmartPlaylists({ favorites, recentlyPlayed, playlists }),
    [favorites, recentlyPlayed, playlists]
  );

  const clearPlaybackRetryTimers = useCallback(() => {
    retryTimersRef.current.forEach((id) => clearTimeout(id));
    retryTimersRef.current = [];
    if (skipTimerRef.current) {
      clearTimeout(skipTimerRef.current);
      skipTimerRef.current = null;
    }
    retryActiveForAttemptRef.current = 0;
  }, []);

  // Unlock any idle <audio> deck using a user-gesture silent WAV so Chrome Android / TWA / iOS
  // permits background playback transitions on standby decks without NotAllowedError.
  const unlockIdleAudioDecks = useCallback(() => {
    [deck0Ref.current, deck1Ref.current].forEach((deck) => {
      if (!deck) return;
      if (unlockedDecksRef.current.has(deck) || deckUnlockPromiseRef.current.has(deck)) return;
      if (deck.getAttribute('src')) return;
      try {
        deck.muted = true;
        deck.src = SILENT_AUDIO_DATA_URI;
        const p = Promise.resolve(deck.play())
          .then(() => {
            unlockedDecksRef.current.add(deck);
            try {
              deck.pause();
              deck.currentTime = 0;
              deck.muted = false;
              if (
                deck.src === SILENT_AUDIO_DATA_URI ||
                deck.getAttribute('src') === SILENT_AUDIO_DATA_URI
              ) {
                deck.removeAttribute('src');
                deck.load();
              }
            } catch {}
          })
          .catch(() => {
            try {
              deck.muted = false;
              if (
                deck.src === SILENT_AUDIO_DATA_URI ||
                deck.getAttribute('src') === SILENT_AUDIO_DATA_URI
              ) {
                deck.removeAttribute('src');
              }
            } catch {}
          })
          .finally(() => {
            deckUnlockPromiseRef.current.delete(deck);
          });
        deckUnlockPromiseRef.current.set(deck, p);
      } catch {
        // Ignore locked deck attempts outside user gesture
      }
    });
  }, []);

  // Keep a lightweight sub-audible Web Audio bridge active ONLY during track handoffs /
  // recovery so Android Chrome / TWA never drops background audio focus, then suspend it
  // once the new <audio> deck confirms playback (avoids continuous DSP contention & battery drain).
  const scheduleSuspendKeepalive = useCallback((delayMs = 1500) => {
    if (bgKeepaliveSuspendTimerRef.current) {
      clearTimeout(bgKeepaliveSuspendTimerRef.current);
      bgKeepaliveSuspendTimerRef.current = null;
    }
    bgKeepaliveSuspendTimerRef.current = setTimeout(() => {
      bgKeepaliveSuspendTimerRef.current = null;
      if (!bgKeepaliveDesiredRef.current || (trackStartedPlayingRef.current && isPlayingRef.current)) {
        const ctx = bgKeepaliveCtxRef.current;
        if (ctx && ctx.state === 'running') {
          ctx.suspend().catch(() => {});
        }
      }
    }, delayMs);
  }, []);

  const ensureBackgroundAudioKeepalive = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (bgKeepaliveSuspendTimerRef.current) {
      clearTimeout(bgKeepaliveSuspendTimerRef.current);
      bgKeepaliveSuspendTimerRef.current = null;
    }
    bgKeepaliveDesiredRef.current = true;
    unlockIdleAudioDecks();
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      let ctx = bgKeepaliveCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1, ctx.currentTime);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        bgKeepaliveCtxRef.current = ctx;
        bgKeepaliveOscRef.current = osc;
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore restricted AudioContext environments
    }
  }, [unlockIdleAudioDecks]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const cleanup = () => {
      document.removeEventListener('pointerdown', onFirstUserGesture);
      document.removeEventListener('touchstart', onFirstUserGesture);
      document.removeEventListener('keydown', onFirstUserGesture);
    };
    const onFirstUserGesture = () => {
      unlockIdleAudioDecks();
      const d0 = deck0Ref.current;
      const d1 = deck1Ref.current;
      if (
        d0 &&
        d1 &&
        unlockedDecksRef.current.has(d0) &&
        unlockedDecksRef.current.has(d1)
      ) {
        cleanup();
      }
    };
    document.addEventListener('pointerdown', onFirstUserGesture, { passive: true });
    document.addEventListener('touchstart', onFirstUserGesture, { passive: true });
    document.addEventListener('keydown', onFirstUserGesture, { passive: true });
    return cleanup;
  }, [unlockIdleAudioDecks]);

  const suspendBackgroundAudioKeepalive = useCallback(() => {
    bgKeepaliveDesiredRef.current = false;
    if (bgKeepaliveSuspendTimerRef.current) {
      clearTimeout(bgKeepaliveSuspendTimerRef.current);
      bgKeepaliveSuspendTimerRef.current = null;
    }
    const ctx = bgKeepaliveCtxRef.current;
    if (ctx && ctx.state === 'running') {
      ctx.suspend().catch(() => {});
    }
  }, []);

  useEffect(() => {
    ensureBackgroundAudioKeepaliveRef.current = ensureBackgroundAudioKeepalive;
    suspendBackgroundAudioKeepaliveRef.current = suspendBackgroundAudioKeepalive;
  }, [ensureBackgroundAudioKeepalive, suspendBackgroundAudioKeepalive]);

  useEffect(() => {
    return () => {
      if (bgKeepaliveSuspendTimerRef.current) {
        clearTimeout(bgKeepaliveSuspendTimerRef.current);
        bgKeepaliveSuspendTimerRef.current = null;
      }
      try {
        bgKeepaliveOscRef.current?.stop();
      } catch {}
      try {
        bgKeepaliveCtxRef.current?.close();
      } catch {}
    };
  }, []);

  useEffect(() => {
    queueRef.current = queue;
    queueIndexRef.current = queueIndex;
  }, [queue, queueIndex]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
    effectiveSourceRef.current = effectiveSource;
    uidRef.current = uid;
    settingsRef.current = settings;
    shuffleRef.current = shuffle;
    repeatModeRef.current = repeatMode;
    playbackRateRef.current = playbackRate;
    isPlayingRef.current = isPlaying;
    recentlyPlayedRef.current = Array.isArray(recentlyPlayed) ? recentlyPlayed : [];
  }, [currentTrack, effectiveSource, uid, settings, shuffle, repeatMode, playbackRate, isPlaying, recentlyPlayed]);

  // Restore saved playback speed on mount before/outside auth restore
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedSpeed = window.localStorage.getItem(PLAYBACK_SPEED_STORAGE_KEY);
      if (savedSpeed !== null) {
        const rate = clampPlaybackRate(savedSpeed);
        playbackRateRef.current = rate;
        setPlaybackRateState(rate);
      }
    } catch {
      // Ignore storage read error
    }
  }, []);

  const reloadUserLibrary = useCallback(async (targetUid) => {
    if (!targetUid) return;
    const [s, favs, recent, recPls, pls, artists] = await Promise.all([
      getMusicSettings(targetUid),
      getFavoriteSongs(targetUid),
      getRecentlyPlayedSongs(targetUid),
      getRecentPlaylists(targetUid),
      getUserPlaylists(targetUid),
      getFollowedArtists(targetUid),
    ]);
    setSettings(s);
    setShuffle(Boolean(s.defaultShuffle));
    setRepeatMode(s.defaultRepeat || 'off');
    setFavorites(favs);
    setRecentlyPlayed(recent);
    setRecentPlaylists(recPls);
    setPlaylists(pls);
    setFollowedArtists(artists);
  }, []);

  // Load persisted library & player state once auth settles or user switches
  useEffect(() => {
    let active = true;
    clearPlaybackRetryTimers();
    playbackAttemptIdRef.current += 1;

    if (!uid) {
      playerRestoredUidRef.current = '';
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      if (preloadAudioRef.current) {
        preloadAudioRef.current.removeAttribute('src');
      }
      setQueue([]);
      setQueueIndex(-1);
      setIsPlaying(false);
      setIsBuffering(false);
      setCurrentTime(0);
      setDuration(0);
      setPlaybackError('');
      setIsExpandedState(false);
      isExpandedRef.current = false;
      setIsLyricsFullscreenState(false);
      isLyricsFullscreenRef.current = false;
      setSettings(DEFAULT_MUSIC_SETTINGS);
      setFavorites([]);
      setRecentlyPlayed([]);
      setRecentPlaylists([]);
      setPlaylists([]);
      setFollowedArtists([]);
      return () => {
        active = false;
      };
    }

    // Reset transient player state before loading this user's saved state
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    if (preloadAudioRef.current) {
      preloadAudioRef.current.removeAttribute('src');
    }
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError('');
    setQueue([]);
    setQueueIndex(-1);

    (async () => {
      const [s, favs, recent, recPls, pls, artists] = await Promise.all([
        getMusicSettings(uid),
        getFavoriteSongs(uid),
        getRecentlyPlayedSongs(uid),
        getRecentPlaylists(uid),
        getUserPlaylists(uid),
        getFollowedArtists(uid),
      ]);
      if (!active) return;
      setSettings(s);
      setShuffle(Boolean(s.defaultShuffle));
      setRepeatMode(s.defaultRepeat || 'off');
      setFavorites(favs);
      setRecentlyPlayed(recent);
      setRecentPlaylists(recPls);
      setPlaylists(pls);
      setFollowedArtists(artists);

      // Restore user-specific saved queue/volume/position
      if (typeof window !== 'undefined') {
        try {
          const storageKey = getPlayerStorageKey(uid);
          const raw = storageKey ? window.localStorage.getItem(storageKey) : null;
          if (raw) {
            const saved = JSON.parse(raw);
            if (Array.isArray(saved.queue) && saved.queue.length > 0) {
              setQueue(saved.queue);
              setQueueIndex(Math.min(Math.max(0, Number(saved.queueIndex || 0)), saved.queue.length - 1));
              if (typeof saved.currentTime === 'number' && saved.currentTime > 0) {
                setCurrentTime(saved.currentTime);
              }
              const params = new URLSearchParams(window.location.search);
              if (params.get('player') === 'true') {
                isExpandedRef.current = true;
                setIsExpandedState(true);
              }
              if (params.get('lyrics_fullsc') === 'true') {
                isExpandedRef.current = true;
                setIsExpandedState(true);
                isLyricsFullscreenRef.current = true;
                setIsLyricsFullscreenState(true);
              }
            }
            if (typeof saved.volume === 'number') setVolumeState(saved.volume);
            if (typeof saved.isMuted === 'boolean') setIsMuted(saved.isMuted);
            if (typeof saved.shuffle === 'boolean') setShuffle(saved.shuffle);
            if (saved.repeatMode) setRepeatMode(saved.repeatMode);
            if (typeof saved.playbackRate === 'number') {
              const rate = clampPlaybackRate(saved.playbackRate);
              playbackRateRef.current = rate;
              setPlaybackRateState(rate);
            }
          }
        } catch {
          // Ignore corrupt cache
        }
        playerRestoredUidRef.current = uid;
      }
    })();

    // Probe server yt-dlp availability silently once
    fetch('/api/music/download')
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.ytDlpAvailable) setYtDlpAvailable(true);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [uid, clearPlaybackRetryTimers]);

  // Keep context synchronized if settings/preferences are updated externally (e.g. /preferences)
  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return undefined;
    const onSettingsUpdated = () => {
      reloadUserLibrary(uid);
    };
    window.addEventListener('ganeshspace_music_settings_updated', onSettingsUpdated);
    return () => window.removeEventListener('ganeshspace_music_settings_updated', onSettingsUpdated);
  }, [uid, reloadUserLibrary]);

  // Save user-specific queue/volume/playback state safely (debounced & skipped during background ticks)
  const persistPlayerState = useCallback(() => {
    if (typeof window === 'undefined') return;
    const activeUid = uidRef.current;
    if (!activeUid || playerRestoredUidRef.current !== activeUid) return;
    try {
      const storageKey = getPlayerStorageKey(activeUid);
      if (!storageKey) return;
      const audio = audioRef.current;
      const liveTime = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          queue: (queueRef.current || []).slice(0, 60),
          queueIndex: queueIndexRef.current,
          currentTime: Math.floor(liveTime || 0),
          volume: volumeRef.current,
          isMuted: isMutedRef.current,
          shuffle: shuffleRef.current,
          repeatMode: repeatModeRef.current,
          playbackRate: playbackRateRef.current,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, []);

  const currentTimeBucket = Math.floor(currentTime / 10);
  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return undefined;
    if (playerRestoredUidRef.current !== uid) return undefined;
    if (typeof document !== 'undefined' && document.hidden) return undefined;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      persistPlayerState();
    }, 350);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [uid, queue, queueIndex, currentTimeBucket, volume, isMuted, shuffle, repeatMode, playbackRate, persistPlayerState]);

  // Sync Audio volume & mute
  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = Boolean(isMuted);
    audio.volume = isMuted ? 0 : Math.min(1, Math.max(0, volume));
  }, [volume, isMuted]);

  // Sync Audio playbackRate live and enforce pitch preservation
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.playbackRate = playbackRate;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
    } catch {
      // Ignore unsupported extreme speed errors
    }
    syncMediaSessionPositionState(audio);
  }, [playbackRate]);

  const enrichMissingStreamIfNeeded = useCallback(async (song, forceRefresh = false) => {
    if (!song) return song;
    if (song.customMediaUrl) return song;
    const needsFullUpgrade = needsStreamEnrichment(song, forceRefresh);
    if (!needsFullUpgrade && (song.streamUrl || song.itunesPreviewUrl)) return song;
    try {
      const res = await fetch(
        `/api/music/song/${encodeURIComponent(song.id)}?artworkSource=${settingsRef.current?.artworkSource || 'jiosaavn'}`
      );
      if (!res.ok) return song;
      const data = await res.json();
      if (data?.song) {
        const mergedSong = { ...song, ...data.song };
        const mergeEnriched = (list) =>
          Array.isArray(list) ? list.map((t) => (t.id === song.id ? { ...t, ...data.song } : t)) : list;
        queueRef.current = mergeEnriched(queueRef.current);
        if (currentTrackRef.current?.id === song.id) {
          currentTrackRef.current = { ...currentTrackRef.current, ...data.song };
        }
        // In background (screen off), skip triggering a full React tree re-render just for pre-enrichment;
        // queueRef already holds the updated stream URLs for playNext() & deck handoff.
        const isHiddenBg = typeof document !== 'undefined' && document.hidden;
        if (!isHiddenBg || currentTrackRef.current?.id === song.id) {
          setQueue(mergeEnriched);
        }
        return mergedSong;
      }
    } catch {
      // Handled by 5s retry & next-song fallback
    }
    return song;
  }, []);

  const scheduleRetryAndNext = useCallback(
    (songObj, attemptId) => {
      if (!songObj) return;
      if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
      // Avoid scheduling multiple parallel retry loops for the same attempt
      if (retryActiveForAttemptRef.current === attemptId) return;
      retryActiveForAttemptRef.current = attemptId;

      ensureBackgroundAudioKeepaliveRef.current?.();
      try {
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'playing';
        }
      } catch {}

      const isHiddenBg = typeof document !== 'undefined' && document.hidden;
      // In background (screen off), keep isPlaying true while recovering so Android
      // never tears down the TWA media foreground notification between tracks.
      if (!isHiddenBg) {
        setIsPlaying(false);
      }
      setIsBuffering(true);
      setPlaybackError('Track playback issue — retrying...');

      const attemptRetry = async (fallbackQuality) => {
        if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return false;
        const audio = audioRef.current;
        if (!audio) return false;
        try {
          const refreshed = await enrichMissingStreamIfNeeded(songObj, true);
          if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return false;
          const qMap = refreshed?.streamUrlsByQuality || {};
          const altUrl =
            (fallbackQuality && qMap[fallbackQuality]) ||
            getEffectiveStreamUrl(refreshed, settingsRef.current).url ||
            refreshed?.itunesPreviewUrl ||
            '';
          if (altUrl) {
            audio.src = altUrl;
            await audio.play();
            if (attemptId === playbackAttemptIdRef.current) {
              trackStartedPlayingRef.current = true;
              consecutiveFailCountRef.current = 0;
              clearPlaybackRetryTimers();
              setPlaybackError('');
              setIsPlaying(true);
              setIsBuffering(false);
            }
            return true;
          }
        } catch {
          // Stay silent during retry window; fallback handles advancing
        }
        return false;
      };

      const skipToNextOrFail = () => {
        if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
        clearPlaybackRetryTimers();

        const q = queueRef.current || [];
        consecutiveFailCountRef.current += 1;

        if (q.length > 1 && consecutiveFailCountRef.current < q.length) {
          setIsBuffering(true);
          setPlaybackError('Track unavailable — playing next song...');
          playNextRef.current?.({ forceAdvance: true });
        } else {
          setIsBuffering(false);
          setIsPlaying(false);
          suspendBackgroundAudioKeepaliveRef.current?.();
          setPlaybackError('Track unavailable from provider. Try YouTube Embed or another song.');
        }
      };

      if (isHiddenBg) {
        // Screen-off background mode: run recovery asynchronously without sleeping on long timers,
        // because Android Doze throttles/freezes setTimeout while <audio> is paused.
        (async () => {
          const ok160 = await attemptRetry('160kbps');
          if (ok160 || attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
          const ok96 = await attemptRetry('96kbps');
          if (ok96 || attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
          skipToNextOrFail();
        })();
        return;
      }

      const t1 = setTimeout(() => attemptRetry('160kbps'), 1500);
      const t2 = setTimeout(() => attemptRetry('96kbps'), 3200);
      retryTimersRef.current.push(t1, t2);

      skipTimerRef.current = setTimeout(skipToNextOrFail, 5000);
    },
    [clearPlaybackRetryTimers, enrichMissingStreamIfNeeded]
  );

  useEffect(() => {
    scheduleRetryAndNextRef.current = scheduleRetryAndNext;
  }, [scheduleRetryAndNext]);

  // Note: Keep the fast path synchronous right up to audio.play() (no await before .play())
  // and hand off directly to the pre-buffered standby <audio> deck BEFORE pausing the old deck
  // so mobile browsers never see zero active <audio> streams when the screen is off.
  const startTrackInAudio = useCallback((song) => {
    if (!song) return Promise.resolve();
    pausedByVoiceRef.current = false;
    clearPlaybackRetryTimers();
    const attemptId = ++playbackAttemptIdRef.current;
    trackStartedPlayingRef.current = false;
    earlyAdvancedAttemptIdRef.current = -1;
    lastTimeUpdateTsRef.current = Date.now();

    const activeSettings = settingsRef.current;
    const initialSrc = getEffectiveStreamUrl(song, activeSettings);
    const isHiddenBg = typeof document !== 'undefined' && document.hidden;
    const currentActiveInit = audioRef.current || deck0Ref.current;
    const standbyInit = preloadAudioRef.current;
    const willWarmSwap = Boolean(
      initialSrc.url &&
        standbyInit &&
        standbyInit !== currentActiveInit &&
        standbyInit.src === initialSrc.url &&
        (standbyInit.readyState >= 2 || (isHiddenBg && standbyInit.readyState >= 1))
    );

    // Bridge audio focus during the handoff window (suspended shortly after onPlaying confirms audio)
    ensureBackgroundAudioKeepaliveRef.current?.();

    setPlaybackError('');
    setYoutubeMode(false);
    if (!isHiddenBg) {
      setCurrentTime(0);
    }
    setDuration(Number(song.durationSec || 0));
    listenedSecondsRef.current = 0;
    playLoggedForSessionRef.current = '';
    if (!willWarmSwap) {
      setIsBuffering(true);
    }
    syncMediaSessionMetadata(song);
    try {
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch {}

    const canPlaySynchronously =
      Boolean(initialSrc.url) && (!needsStreamEnrichment(song) || isHiddenBg);

    const playResolvedSongSync = (resolvedSong, srcUrl) => {
      const currentActive = audioRef.current || deck0Ref.current;
      const standby = preloadAudioRef.current;
      if (!currentActive && !standby) return Promise.resolve();
      if (!srcUrl) {
        scheduleRetryAndNext(resolvedSong, attemptId);
        return Promise.resolve();
      }
      try {
        const canSwapToStandby = Boolean(
          standby &&
            standby !== currentActive &&
            standby.src === srcUrl &&
            (standby.readyState >= 2 || (isHiddenBg && standby.readyState >= 1))
        );

        let targetAudio = currentActive || standby;
        if (canSwapToStandby) {
          audioRef.current = standby;
          preloadAudioRef.current = currentActive;
          targetAudio = standby;
        } else if (targetAudio.src !== srcUrl) {
          targetAudio.src = srcUrl;
        }

        targetAudio.muted = Boolean(isMutedRef.current);
        targetAudio.volume = isMutedRef.current
          ? 0
          : Math.min(1, Math.max(0, volumeRef.current));
        try {
          if (canSwapToStandby && targetAudio.currentTime > 0.1) {
            targetAudio.currentTime = 0;
          }
          targetAudio.playbackRate = playbackRateRef.current || 1;
          if ('preservesPitch' in targetAudio) targetAudio.preservesPitch = true;
        } catch {}

        // Call play() on the preloaded standby deck FIRST while leaving the previous deck
        // playing until playPromise settles so Chrome/TWA never sees 0 active <audio> streams.
        const playPromise = targetAudio.play();

        return Promise.resolve(playPromise)
          .then(() => {
            unlockedDecksRef.current.add(targetAudio);
            if (canSwapToStandby && currentActive && currentActive !== targetAudio) {
              try {
                currentActive.muted = true;
                currentActive.pause();
              } catch {}
            }
            if (attemptId !== playbackAttemptIdRef.current) return;
            try {
              targetAudio.playbackRate = playbackRateRef.current || 1;
            } catch {}
            trackStartedPlayingRef.current = true;
            consecutiveFailCountRef.current = 0;
            clearPlaybackRetryTimers();
            setPlaybackError('');
            setIsPlaying(true);
            setIsBuffering(false);
            syncMediaSessionPositionState(targetAudio);
            scheduleSuspendKeepalive(1200);
          })
          .catch(() => {
            if (attemptId !== playbackAttemptIdRef.current) return;
            if (canSwapToStandby && currentActive && currentActive !== targetAudio) {
              audioRef.current = currentActive;
              preloadAudioRef.current = targetAudio;
              try {
                targetAudio.muted = true;
                targetAudio.pause();
                targetAudio.currentTime = 0;
              } catch {}
              try {
                currentActive.muted = Boolean(isMutedRef.current);
                currentActive.volume = isMutedRef.current
                  ? 0
                  : Math.min(1, Math.max(0, volumeRef.current));
                if (currentActive.src !== srcUrl) currentActive.src = srcUrl;
                currentActive.playbackRate = playbackRateRef.current || 1;
                return Promise.resolve(currentActive.play())
                  .then(() => {
                    unlockedDecksRef.current.add(currentActive);
                    if (attemptId !== playbackAttemptIdRef.current) return;
                    trackStartedPlayingRef.current = true;
                    consecutiveFailCountRef.current = 0;
                    clearPlaybackRetryTimers();
                    setPlaybackError('');
                    setIsPlaying(true);
                    setIsBuffering(false);
                    syncMediaSessionPositionState(currentActive);
                    scheduleSuspendKeepalive(1200);
                  })
                  .catch(() => {
                    if (attemptId !== playbackAttemptIdRef.current) return;
                    scheduleRetryAndNext(resolvedSong, attemptId);
                  });
              } catch {}
            }
            scheduleRetryAndNext(resolvedSong, attemptId);
          });
      } catch {
        if (attemptId === playbackAttemptIdRef.current) {
          scheduleRetryAndNext(resolvedSong, attemptId);
        }
        return Promise.resolve();
      }
    };

    if (canPlaySynchronously) {
      return playResolvedSongSync(song, initialSrc.url);
    }

    return enrichMissingStreamIfNeeded(song).then((resolvedSong) => {
      if (attemptId !== playbackAttemptIdRef.current) return;
      const srcInfo = getEffectiveStreamUrl(resolvedSong, settingsRef.current);
      return playResolvedSongSync(resolvedSong, srcInfo.url);
    });
  }, [clearPlaybackRetryTimers, enrichMissingStreamIfNeeded, scheduleRetryAndNext, scheduleSuspendKeepalive]);

  const fetchAndAppendRadioTracks = useCallback(
    async (seedSong, baseQueue = [], reqId = null) => {
      if (!seedSong) return [];
      const activeQueue = Array.isArray(baseQueue) && baseQueue.length > 0 ? baseQueue : queueRef.current;
      const extraIds = radioExcludeIdsRef.current || [];
      const extraTitles = radioExcludeTitlesRef.current || [];
      const recent100 = (recentlyPlayedRef.current || []).slice(0, 100);
      const recent100Ids = recent100.map((t) => t?.id).filter(Boolean).map((v) => String(v));
      const recent100Titles = recent100.map((t) => t?.title).filter(Boolean);

      const excludeIds = Array.from(
        new Set([...activeQueue.map((t) => t?.id).filter(Boolean), ...extraIds, ...recent100Ids])
      );
      const excludeTitles = Array.from(
        new Set([...activeQueue.map((t) => t?.title).filter(Boolean), ...extraTitles, ...recent100Titles])
      );
      const prefLangs =
        (Array.isArray(userProfile?.preferredLanguages) && userProfile.preferredLanguages.length > 0
          ? userProfile.preferredLanguages
          : Array.isArray(settings?.preferredLanguages) && settings.preferredLanguages.length > 0
            ? settings.preferredLanguages
            : [settings?.preferredLanguage || 'hindi']);

      const incoming = await fetchAlgorithmicQueue({
        seedSong,
        excludeIds,
        excludeTitles,
        followedArtists,
        selectedArtists: userProfile?.selectedArtists || settings?.selectedArtists || [],
        preferredLanguages: prefLangs,
        artworkSource: settings?.artworkSource || 'jiosaavn',
        limit: 20,
      });

      if (reqId !== null && reqId !== radioRequestIdRef.current) return [];
      if (!Array.isArray(incoming) || incoming.length === 0) return [];

      const blockedIdSet = new Set([
        ...extraIds.map((idVal) => String(idVal)),
        ...recent100Ids,
      ]);
      const baseQueueSnapshot = Array.isArray(queueRef.current) ? queueRef.current : activeQueue;
      const syncSeenIds = new Set([
        ...baseQueueSnapshot.map((t) => String(t?.id || '')),
        ...blockedIdSet,
      ]);
      const syncTitleMatcher = createTitleMatcher([
        ...baseQueueSnapshot,
        ...extraTitles,
        ...recent100Titles,
      ]);

      const addedTracks = [];
      for (const t of incoming) {
        if (!t?.id || syncSeenIds.has(String(t.id))) continue;
        if (syncTitleMatcher.has(t)) continue;
        syncSeenIds.add(String(t.id));
        syncTitleMatcher.add(t);
        addedTracks.push(t);
      }
      if (addedTracks.length === 0) return [];

      queueRef.current = [...baseQueueSnapshot, ...addedTracks].slice(0, 120);
      setQueue((prev) => {
        const seenIds = new Set([...prev.map((t) => String(t?.id || '')), ...blockedIdSet]);
        const titleMatcher = createTitleMatcher([...prev, ...extraTitles, ...recent100Titles]);
        const uniqueIncoming = addedTracks.filter((t) => {
          if (!t?.id || seenIds.has(String(t.id))) return false;
          if (titleMatcher.has(t)) return false;
          seenIds.add(String(t.id));
          titleMatcher.add(t);
          return true;
        });
        if (uniqueIncoming.length === 0) return prev;
        const nextQueue = [...prev, ...uniqueIncoming].slice(0, 120);
        queueRef.current = nextQueue;
        return nextQueue;
      });
      return addedTracks;
    },
    [
      followedArtists,
      settings?.artworkSource,
      settings?.preferredLanguage,
      settings?.preferredLanguages,
      settings?.selectedArtists,
      userProfile?.preferredLanguages,
      userProfile?.selectedArtists,
    ]
  );

  const playSong = useCallback(
    async (song, newQueue = null, options = {}) => {
      if (!song) return;
      ensureBackgroundAudioKeepaliveRef.current?.();
      const shouldUseRadio =
        Boolean(options?.useRadioQueue) || !Array.isArray(newQueue) || newQueue.length <= 1;

      if (!shouldUseRadio) {
        radioRequestIdRef.current += 1;
        preQueueLengthRef.current = 0;
        radioExcludeIdsRef.current = [];
        radioExcludeTitlesRef.current = [];
        const idx = newQueue.findIndex((t) => t.id === song.id);
        const safeIdx = idx >= 0 ? idx : 0;
        queueRef.current = newQueue;
        queueIndexRef.current = safeIdx;
        setQueue(newQueue);
        setQueueIndex(safeIdx);
        await startTrackInAudio(song);
        return;
      }

      const reqId = ++radioRequestIdRef.current;
      const rawPreQueue = Array.isArray(options?.preQueue) ? options.preQueue : [];
      const seenPreIds = new Set([String(song.id)]);
      const preTitleMatcher = createTitleMatcher([song]);
      const cleanPreQueue = [];
      for (const item of rawPreQueue) {
        if (!item?.id || seenPreIds.has(String(item.id))) continue;
        if (preTitleMatcher.has(item)) continue;
        seenPreIds.add(String(item.id));
        preTitleMatcher.add(item);
        cleanPreQueue.push(item);
        if (cleanPreQueue.length >= 6) break;
      }

      const extraExcludes = Array.isArray(options?.excludeFromRadio) ? options.excludeFromRadio : [];
      radioExcludeIdsRef.current = Array.from(
        new Set(
          [...extraExcludes, ...cleanPreQueue, song]
            .map((t) => t?.id)
            .filter(Boolean)
            .map((v) => String(v))
        )
      ).slice(0, 60);
      radioExcludeTitlesRef.current = Array.from(
        new Set(
          [...extraExcludes, ...cleanPreQueue, song]
            .map((t) => t?.title)
            .filter(Boolean)
        )
      ).slice(0, 60);

      preQueueLengthRef.current = cleanPreQueue.length;
      const initialQueue = [...cleanPreQueue, song];
      const targetIdx = cleanPreQueue.length;
      queueRef.current = initialQueue;
      queueIndexRef.current = targetIdx;
      setQueue(initialQueue);
      setQueueIndex(targetIdx);
      await startTrackInAudio(song);
      fetchAndAppendRadioTracks(song, initialQueue, reqId);
    },
    [startTrackInAudio, fetchAndAppendRadioTracks]
  );

  const recordRecentPlaylist = useCallback(
    async (playlistMeta) => {
      if (!playlistMeta?.id) return;
      const next = await recordRecentPlaylistLocalAndFirestore(uid, playlistMeta);
      if (Array.isArray(next)) setRecentPlaylists(next);
    },
    [uid]
  );

  const playAlbumOrPlaylist = useCallback(
    async (tracks = [], { startIndex = 0, shuffleStart = false, playlistMeta = null } = {}) => {
      if (!Array.isArray(tracks) || tracks.length === 0) return;
      ensureBackgroundAudioKeepaliveRef.current?.();
      radioRequestIdRef.current += 1;
      preQueueLengthRef.current = 0;
      radioExcludeIdsRef.current = [];
      radioExcludeTitlesRef.current = [];
      if (playlistMeta?.id) {
        recordRecentPlaylist(playlistMeta);
      }
      const list = shuffleStart
        ? [...tracks].sort(() => Math.random() - 0.5)
        : [...tracks];
      if (shuffleStart) setShuffle(true);
      const targetIdx = Math.min(Math.max(0, startIndex), list.length - 1);
      queueRef.current = list;
      queueIndexRef.current = targetIdx;
      setQueue(list);
      setQueueIndex(targetIdx);
      await startTrackInAudio(list[targetIdx]);
    },
    [startTrackInAudio, recordRecentPlaylist]
  );

  const addToQueue = useCallback((songOrList) => {
    const items = (Array.isArray(songOrList) ? songOrList : [songOrList]).filter(Boolean);
    if (items.length === 0) return;
    setQueue((prev) => {
      const existingIds = new Set(prev.map((s) => s.id));
      const merged = [...prev, ...items.filter((i) => !existingIds.has(i.id))];
      if (prev.length === 0) {
        queueIndexRef.current = 0;
        setQueueIndex(0);
      }
      queueRef.current = merged;
      return merged;
    });
  }, []);

  const playSongNext = useCallback(
    async (song) => {
      if (!song?.id) return;
      const prev = queueRef.current || [];
      const curIdx = queueIndexRef.current;

      // Nothing playing yet -> start this song directly with radio queue
      if (prev.length === 0 || curIdx < 0) {
        await playSong(song, null, { useRadioQueue: true });
        return;
      }

      // If requested song is already the very next track, keep queue as-is
      if (prev[curIdx + 1]?.id === song.id) {
        return;
      }

      // Remove any duplicate occurrence strictly after curIdx so we move/insert cleanly right after current song
      const beforeAndCurrent = prev.slice(0, curIdx + 1);
      const remainingUpcoming = prev
        .slice(curIdx + 1)
        .filter((item) => String(item?.id || '') !== String(song.id));

      const nextQueue = [...beforeAndCurrent, song, ...remainingUpcoming].slice(0, 120);
      queueRef.current = nextQueue;
      setQueue(nextQueue);
    },
    [playSong]
  );

  const reorderQueue = useCallback((fromIndex, toIndex) => {
    const prev = queueRef.current || [];
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= prev.length ||
      toIndex >= prev.length ||
      fromIndex === toIndex
    ) {
      return;
    }

    const next = [...prev];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    const curIdx = queueIndexRef.current;
    let nextCurIdx = curIdx;
    if (curIdx === fromIndex) {
      nextCurIdx = toIndex;
    } else if (fromIndex < curIdx && toIndex >= curIdx) {
      nextCurIdx = curIdx - 1;
    } else if (fromIndex > curIdx && toIndex <= curIdx) {
      nextCurIdx = curIdx + 1;
    }

    if (preQueueLengthRef.current > 0) {
      if (fromIndex < preQueueLengthRef.current && toIndex >= preQueueLengthRef.current) {
        preQueueLengthRef.current = Math.max(0, preQueueLengthRef.current - 1);
      } else if (fromIndex >= preQueueLengthRef.current && toIndex < preQueueLengthRef.current) {
        preQueueLengthRef.current += 1;
      }
    }

    queueRef.current = next;
    queueIndexRef.current = nextCurIdx;
    setQueue(next);
    setQueueIndex(nextCurIdx);
  }, []);

  const removeFromQueue = useCallback(
    (index) => {
      const prev = queueRef.current || [];
      if (index < 0 || index >= prev.length) return;
      if (index < preQueueLengthRef.current) {
        preQueueLengthRef.current = Math.max(0, preQueueLengthRef.current - 1);
      }
      const next = prev.filter((_, i) => i !== index);
      const curIdx = queueIndexRef.current;
      queueRef.current = next;
      setQueue(next);
      if (next.length === 0) {
        queueIndexRef.current = -1;
        setQueueIndex(-1);
        setIsPlaying(false);
        suspendBackgroundAudioKeepaliveRef.current?.();
        if (audioRef.current) audioRef.current.pause();
      } else if (index < curIdx) {
        const nextIdx = Math.max(0, curIdx - 1);
        queueIndexRef.current = nextIdx;
        setQueueIndex(nextIdx);
      } else if (index === curIdx) {
        const nextIdx = Math.min(index, next.length - 1);
        queueIndexRef.current = nextIdx;
        setQueueIndex(nextIdx);
        startTrackInAudio(next[nextIdx]);
      }
    },
    [startTrackInAudio]
  );

  // URL ?player=true sync without page reload so Back minimizes full-screen player on Mobile & PC
  const setIsExpanded = useCallback((nextOrUpdater, options = {}) => {
    const next =
      typeof nextOrUpdater === 'function'
        ? Boolean(nextOrUpdater(isExpandedRef.current))
        : Boolean(nextOrUpdater);

    if (next === isExpandedRef.current) return;

    isExpandedRef.current = next;
    setIsExpandedState(next);
    if (!next && isLyricsFullscreenRef.current) {
      isLyricsFullscreenRef.current = false;
      setIsLyricsFullscreenState(false);
    }

    if (options?.skipHistory) return;

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const hasPlayerParam = url.searchParams.get('player') === 'true';
        if (next && !hasPlayerParam) {
          url.searchParams.set('player', 'true');
          window.history.pushState(
            { ...(window.history.state || {}), gsMusicPlayerExpanded: true },
            '',
            url.pathname + url.search + url.hash
          );
        } else if (!next && (hasPlayerParam || url.searchParams.get('lyrics_fullsc') === 'true')) {
          if (window.history.state?.gsMusicPlayerExpanded && !window.history.state?.gsMusicLyricsFullscreen) {
            window.history.back();
          } else {
            url.searchParams.delete('player');
            url.searchParams.delete('lyrics_fullsc');
            window.history.replaceState(
              window.history.state,
              '',
              url.pathname + url.search + url.hash
            );
          }
        }
      } catch {
        // Ignore URL history errors
      }
    }
  }, []);

  // URL ?lyrics_fullsc=true sync without reload for fullscreen lyrics view
  const setIsLyricsFullscreen = useCallback((nextOrUpdater) => {
    const next =
      typeof nextOrUpdater === 'function'
        ? Boolean(nextOrUpdater(isLyricsFullscreenRef.current))
        : Boolean(nextOrUpdater);

    if (next === isLyricsFullscreenRef.current) return;

    isLyricsFullscreenRef.current = next;
    setIsLyricsFullscreenState(next);
    if (next && !isExpandedRef.current) {
      isExpandedRef.current = true;
      setIsExpandedState(true);
    }

    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        const hasLyricsParam = url.searchParams.get('lyrics_fullsc') === 'true';
        if (next && !hasLyricsParam) {
          url.searchParams.set('player', 'true');
          url.searchParams.set('lyrics_fullsc', 'true');
          window.history.pushState(
            { ...(window.history.state || {}), gsMusicLyricsFullscreen: true },
            '',
            url.pathname + url.search + url.hash
          );
        } else if (!next && hasLyricsParam) {
          if (window.history.state?.gsMusicLyricsFullscreen) {
            window.history.back();
          } else {
            url.searchParams.delete('lyrics_fullsc');
            window.history.replaceState(
              window.history.state,
              '',
              url.pathname + url.search + url.hash
            );
          }
        }
      } catch {
        // Ignore URL history errors
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const hasLyricsParam = params.get('lyrics_fullsc') === 'true';
      const hasPlayerParam = params.get('player') === 'true' || hasLyricsParam;
      isLyricsFullscreenRef.current = hasLyricsParam;
      setIsLyricsFullscreenState(hasLyricsParam);
      isExpandedRef.current = hasPlayerParam;
      setIsExpandedState(hasPlayerParam);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const clearQueue = useCallback(() => {
    clearPlaybackRetryTimers();
    playbackAttemptIdRef.current += 1;
    earlyAdvancedAttemptIdRef.current = -1;
    plannedShuffleTargetRef.current = { queueLen: 0, forIndex: -1, nextIdx: -1 };
    suspendBackgroundAudioKeepaliveRef.current?.();
    [deck0Ref.current, deck1Ref.current, audioRef.current, preloadAudioRef.current].forEach((el) => {
      if (!el) return;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {}
    });
    radioRequestIdRef.current += 1;
    preQueueLengthRef.current = 0;
    radioExcludeIdsRef.current = [];
    radioExcludeTitlesRef.current = [];
    queueRef.current = [];
    queueIndexRef.current = -1;
    setQueue([]);
    setQueueIndex(-1);
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError('');
    setCurrentTime(0);
    setDuration(0);
    setIsExpanded(false);
  }, [clearPlaybackRetryTimers, setIsExpanded]);

  const playNext = useCallback(({ forceAdvance = false } = {}) => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return Promise.resolve();
    ensureBackgroundAudioKeepaliveRef.current?.();
    try {
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch {}
    const activeRepeat = repeatModeRef.current;
    const activeShuffle = shuffleRef.current;
    const activeTrack = currentTrackRef.current;

    if (!forceAdvance && activeRepeat === 'one' && activeTrack) {
      if (audioRef.current) {
        earlyAdvancedAttemptIdRef.current = -1;
        audioRef.current.currentTime = 0;
        try {
          audioRef.current.playbackRate = playbackRateRef.current || 1;
        } catch {}
        setIsPlaying(true);
        return audioRef.current.play().catch(() => {});
      }
      return Promise.resolve();
    }

    let nextIdx = idx + 1;
    const preQueueCount = preQueueLengthRef.current || 0;
    const minActiveIdx = preQueueCount > 0 ? Math.min(preQueueCount, q.length) : 0;
    if (activeShuffle && q.length - minActiveIdx > 1) {
      const planned = plannedShuffleTargetRef.current;
      if (
        planned &&
        planned.forIndex === idx &&
        planned.queueLen === q.length &&
        planned.nextIdx >= minActiveIdx &&
        planned.nextIdx < q.length &&
        planned.nextIdx !== idx
      ) {
        nextIdx = planned.nextIdx;
      } else {
        do {
          nextIdx = minActiveIdx + Math.floor(Math.random() * (q.length - minActiveIdx));
        } while (nextIdx === idx);
      }
      plannedShuffleTargetRef.current = { queueLen: 0, forIndex: -1, nextIdx: -1 };
    } else if (nextIdx >= q.length) {
      if (activeRepeat === 'all' && q.length > 0 && !forceAdvance) {
        nextIdx = preQueueCount > 0 && preQueueCount < q.length ? preQueueCount : 0;
      } else {
        // Endless radio fallback: fetch more tracks only if prefetcher has not buffered them yet
        return (async () => {
          const seed = q[q.length - 1] || activeTrack;
          if (seed) {
            setIsBuffering(true);
            const reqId = radioRequestIdRef.current;
            const appended = await fetchAndAppendRadioTracks(seed, q, reqId);
            if (appended.length > 0) {
              queueIndexRef.current = q.length;
              setQueueIndex(q.length);
              await startTrackInAudio(appended[0]);
              return;
            }
          }
          if (q.length > 1) {
            queueIndexRef.current = 0;
            setQueueIndex(0);
            await startTrackInAudio(q[0]);
          } else {
            setIsBuffering(false);
            setIsPlaying(false);
            suspendBackgroundAudioKeepaliveRef.current?.();
          }
        })();
      }
    }

    queueIndexRef.current = nextIdx;
    setQueueIndex(nextIdx);
    return startTrackInAudio(q[nextIdx]);
  }, [startTrackInAudio, fetchAndAppendRadioTracks]);

  // Proactively prefetch next algorithmic radio tracks when nearing the end of any queue/playlist
  const queueLength = queue.length;
  useEffect(() => {
    if (!uid || !isPlaying || queueLength === 0 || repeatMode === 'one') return;
    if (queueIndex < queueLength - 5) return;
    if (endlessPrefetchingRef.current) return;

    endlessPrefetchingRef.current = true;
    const liveQueue = queueRef.current || [];
    const seed = liveQueue[liveQueue.length - 1] || currentTrackRef.current;
    const reqId = radioRequestIdRef.current;
    fetchAndAppendRadioTracks(seed, liveQueue, reqId).finally(() => {
      endlessPrefetchingRef.current = false;
    });
  }, [uid, isPlaying, queueLength, queueIndex, repeatMode, fetchAndAppendRadioTracks]);

  // Pre-resolve stream URLs and pre-warm standby <audio> deck for the next track(s) while current audio plays.
  // In background (screen off), only prepare the immediate next track to minimize CPU, memory, and network pressure.
  const audioQualityPref = settings?.audioQuality || '320kbps';
  useEffect(() => {
    const liveQueue = queueRef.current || [];
    if (!isPlaying || liveQueue.length === 0) return undefined;

    const preQueueCount = preQueueLengthRef.current || 0;
    const minActiveIdx = preQueueCount > 0 ? Math.min(preQueueCount, liveQueue.length) : 0;

    // In shuffle mode, pre-select the upcoming random index so standby deck buffers the exact next song
    let primaryNextIdx = -1;
    if (shuffle && liveQueue.length - minActiveIdx > 1) {
      const prevPlan = plannedShuffleTargetRef.current;
      if (
        prevPlan &&
        prevPlan.forIndex === queueIndex &&
        prevPlan.queueLen === liveQueue.length &&
        prevPlan.nextIdx >= minActiveIdx &&
        prevPlan.nextIdx < liveQueue.length &&
        prevPlan.nextIdx !== queueIndex
      ) {
        primaryNextIdx = prevPlan.nextIdx;
      } else {
        let picked = queueIndex;
        while (picked === queueIndex) {
          picked = minActiveIdx + Math.floor(Math.random() * (liveQueue.length - minActiveIdx));
        }
        plannedShuffleTargetRef.current = {
          queueLen: liveQueue.length,
          forIndex: queueIndex,
          nextIdx: picked,
        };
        primaryNextIdx = picked;
      }
    }

    const isHiddenBg = typeof document !== 'undefined' && document.hidden;
    const maxLookahead = isHiddenBg ? 1 : 2;
    const candidates = [];
    if (primaryNextIdx >= 0 && liveQueue[primaryNextIdx]) {
      candidates.push(liveQueue[primaryNextIdx]);
    }
    for (let offset = 1; offset <= maxLookahead; offset += 1) {
      if (candidates.length >= maxLookahead) break;
      let targetIdx = queueIndex + offset;
      if (targetIdx >= liveQueue.length) {
        if (repeatMode === 'all' && liveQueue.length > 0) {
          targetIdx = targetIdx % liveQueue.length;
        } else {
          break;
        }
      }
      if (targetIdx !== queueIndex && liveQueue[targetIdx] && !candidates.some((c) => c.id === liveQueue[targetIdx].id)) {
        candidates.push(liveQueue[targetIdx]);
      }
    }

    if (candidates.length === 0) return undefined;
    if (preEnrichedIdsRef.current.size > 250) {
      preEnrichedIdsRef.current.clear();
    }

    let active = true;
    (async () => {
      for (let i = 0; i < candidates.length; i += 1) {
        if (!active) return;
        const candidate = candidates[i];
        let readySong = candidate;
        if (needsStreamEnrichment(candidate) && !preEnrichedIdsRef.current.has(candidate.id)) {
          preEnrichedIdsRef.current.add(candidate.id);
          readySong = await enrichMissingStreamIfNeeded(candidate);
        }
        if (!active) return;
        if (i === 0 && preloadAudioRef.current) {
          const standby = preloadAudioRef.current;
          const pendingUnlock = deckUnlockPromiseRef.current.get(standby);
          if (pendingUnlock) {
            await pendingUnlock;
            if (!active) return;
          }
          const nextUrl = getEffectiveStreamUrl(readySong, settingsRef.current).url;
          if (nextUrl && standby.src !== nextUrl) {
            standby.muted = true;
            standby.preload = 'auto';
            standby.src = nextUrl;
          }
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isPlaying, queueLength, queueIndex, shuffle, repeatMode, audioQualityPref, enrichMissingStreamIfNeeded]);

  useEffect(() => {
    playNextRef.current = playNext;
  }, [playNext]);

  const playPrevious = useCallback(async () => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;
    const prevIdx = idx - 1 < 0 ? (repeatModeRef.current === 'all' ? q.length - 1 : 0) : idx - 1;
    queueIndexRef.current = prevIdx;
    setQueueIndex(prevIdx);
    await startTrackInAudio(q[prevIdx]);
  }, [startTrackInAudio]);

  const togglePlayPause = useCallback(async () => {
    pausedByVoiceRef.current = false;
    const audio = audioRef.current;
    if (!currentTrack) return;
    if (!audio || !audio.src) {
      await startTrackInAudio(currentTrack);
      return;
    }
    if (isPlaying) {
      clearPlaybackRetryTimers();
      playbackAttemptIdRef.current += 1;
      suspendBackgroundAudioKeepaliveRef.current?.();
      audio.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
      ensureBackgroundAudioKeepaliveRef.current?.();
      try {
        await audio.play();
        trackStartedPlayingRef.current = true;
        consecutiveFailCountRef.current = 0;
        clearPlaybackRetryTimers();
        setPlaybackError('');
        setIsPlaying(true);
      } catch {
        const attemptId = ++playbackAttemptIdRef.current;
        scheduleRetryAndNext(currentTrack, attemptId);
      }
    }
  }, [currentTrack, isPlaying, startTrackInAudio, clearPlaybackRetryTimers, scheduleRetryAndNext]);

  const seekTo = useCallback((sec) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(sec)) return;
    const clamped = Math.max(0, Math.min(sec, audio.duration || duration || sec));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
    syncMediaSessionPositionState(audio);
  }, [duration]);

  const setVolume = useCallback((val) => {
    const v = Math.min(1, Math.max(0, Number(val)));
    setVolumeState(v);
    if (v > 0 && isMuted) setIsMuted(false);
  }, [isMuted]);

  const toggleMute = useCallback(() => setIsMuted((m) => !m), []);
  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const setPlaybackRate = useCallback((nextRate) => {
    const clamped = clampPlaybackRate(nextRate);
    playbackRateRef.current = clamped;
    setPlaybackRateState(clamped);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(PLAYBACK_SPEED_STORAGE_KEY, String(clamped));
      } catch {
        // Ignore storage errors
      }
    }
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.playbackRate = clamped;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
      } catch {}
      syncMediaSessionPositionState(audio);
    }
  }, []);

  const pauseForVoiceInput = useCallback(() => {
    const audio = audioRef.current;
    if (!isPlayingRef.current && (!audio || audio.paused)) return;
    pausedByVoiceRef.current = true;
    clearPlaybackRetryTimers();
    playbackAttemptIdRef.current += 1;
    suspendBackgroundAudioKeepaliveRef.current?.();
    if (audio && !audio.paused) {
      audio.pause();
    }
    setIsPlaying(false);
    setIsBuffering(false);
  }, [clearPlaybackRetryTimers]);

  const resumeAfterVoiceInput = useCallback(async () => {
    if (!pausedByVoiceRef.current) return;
    pausedByVoiceRef.current = false;
    ensureBackgroundAudioKeepaliveRef.current?.();
    const audio = audioRef.current;
    const activeTrack = currentTrackRef.current;
    if (!activeTrack) return;
    if (!audio || !audio.src) {
      await startTrackInAudio(activeTrack);
      return;
    }
    try {
      try {
        audio.playbackRate = playbackRateRef.current || 1;
        if ('preservesPitch' in audio) audio.preservesPitch = true;
      } catch {}
      await audio.play();
      trackStartedPlayingRef.current = true;
      consecutiveFailCountRef.current = 0;
      clearPlaybackRetryTimers();
      setPlaybackError('');
      setIsPlaying(true);
      setIsBuffering(false);
      syncMediaSessionPositionState(audio);
    } catch {
      // Ignore autoplay blocks if browser rejects async resume
    }
  }, [startTrackInAudio, clearPlaybackRetryTimers]);

  const setSleepTimer = useCallback((minutes) => {
    const mins = Number(minutes) || 0;
    setSleepTimerMinutesState(mins);
    setSleepTimerRemainingSec(mins > 0 ? Math.round(mins * 60) : 0);
  }, []);

  useEffect(() => {
    if (sleepTimerRemainingSec <= 0) return;
    const interval = setInterval(() => {
      setSleepTimerRemainingSec((prev) => {
        if (prev <= 1) {
          suspendBackgroundAudioKeepaliveRef.current?.();
          if (audioRef.current) {
            audioRef.current.pause();
          }
          setIsPlaying(false);
          setSleepTimerMinutesState(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [sleepTimerRemainingSec > 0]);

  // Track active audio time + log validated listening event + attach single-mount listeners to both decks
  useEffect(() => {
    const deck0 = deck0Ref.current;
    const deck1 = deck1Ref.current;
    if (!deck0 || !deck1) return undefined;
    if (!audioRef.current) audioRef.current = deck0;
    if (!preloadAudioRef.current) preloadAudioRef.current = deck1;

    const cleanups = [deck0, deck1].map((audio) => {
      const onTimeUpdate = () => {
        if (audio !== audioRef.current) return;
        const now = audio.currentTime || 0;
        const ts = Date.now();
        const isHiddenBg = typeof document !== 'undefined' && document.hidden;

        if (!isHiddenBg) {
          setCurrentTime(now);
        }

        if (!audio.paused) {
          const prevTs = lastTimeUpdateTsRef.current || ts;
          const dtSec = Math.min(2, Math.max(0, (ts - prevTs) / 1000));
          lastTimeUpdateTsRef.current = ts;
          listenedSecondsRef.current += dtSec;

          if (!isHiddenBg && ts - lastMediaPosSyncRef.current >= 5000) {
            lastMediaPosSyncRef.current = ts;
            syncMediaSessionPositionState(audio);
          }

          // When screen is off (document.hidden), wake the Web Audio bridge shortly before the
          // track ends and only swap early if the standby deck is actually buffered (readyState >= 2).
          const dur = Number(audio.duration);
          const remaining = Number.isFinite(dur) && dur > 3 ? dur - now : Infinity;
          if (isHiddenBg && remaining > 0 && remaining <= 2.5) {
            ensureBackgroundAudioKeepaliveRef.current?.();
          }

          const curAttempt = playbackAttemptIdRef.current;
          const standby = preloadAudioRef.current;
          const standbyBuffered = Boolean(standby && standby !== audio && standby.readyState >= 2);
          if (
            isHiddenBg &&
            repeatModeRef.current !== 'one' &&
            isPlayingRef.current &&
            trackStartedPlayingRef.current &&
            remaining > 0 &&
            ((standbyBuffered && remaining <= 1.0) || remaining <= 0.35) &&
            earlyAdvancedAttemptIdRef.current !== curAttempt
          ) {
            earlyAdvancedAttemptIdRef.current = curAttempt;
            ensureBackgroundAudioKeepaliveRef.current?.();
            try {
              if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
                navigator.mediaSession.playbackState = 'playing';
              }
            } catch {}
            playNextRef.current?.();
            return;
          }
        } else {
          lastTimeUpdateTsRef.current = ts;
        }
        const activeTrack = currentTrackRef.current;
        const activeSource = effectiveSourceRef.current;
        const activeUid = uidRef.current;
        if (
          activeTrack &&
          playLoggedForSessionRef.current !== activeTrack.id &&
          listenedSecondsRef.current >= (activeSource?.isPreview ? 8 : 12)
        ) {
          playLoggedForSessionRef.current = activeTrack.id;
          recordRecentlyPlayedLocalAndFirestore(activeUid, activeTrack).then((updatedRecent) => {
            if (Array.isArray(updatedRecent) && updatedRecent.length > 0) {
              setRecentlyPlayed(updatedRecent);
            }
          });
          fetch('/api/music/stats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: activeUid,
              song: activeTrack,
              listenedSeconds: Math.round(listenedSecondsRef.current),
            }),
          }).catch(() => {});
        }
      };

      const onLoadedMeta = () => {
        if (audio !== audioRef.current) return;
        try {
          audio.playbackRate = playbackRateRef.current || 1;
          if ('preservesPitch' in audio) audio.preservesPitch = true;
        } catch {}
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
          syncMediaSessionPositionState(audio);
        }
        setIsBuffering(false);
      };

      const onEnded = () => {
        if (audio !== audioRef.current) return;
        const curAttempt = playbackAttemptIdRef.current;
        if (!trackStartedPlayingRef.current || earlyAdvancedAttemptIdRef.current === curAttempt) return;
        earlyAdvancedAttemptIdRef.current = curAttempt;
        // Keep Web Audio bridge + MediaSession active synchronously inside the ended tick
        // so Android Chrome / TWA never drops background audio locks between tracks
        ensureBackgroundAudioKeepaliveRef.current?.();
        try {
          if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            navigator.mediaSession.playbackState = 'playing';
          }
        } catch {}
        setIsBuffering(true);
        playNextRef.current?.();
      };

      const onWaiting = () => {
        if (audio !== audioRef.current) return;
        // Avoid unnecessary mediaSession / React re-render churn during transient background stalls
        if (typeof document !== 'undefined' && document.hidden && isPlayingRef.current) return;
        setIsBuffering(true);
      };
      const onCanPlay = () => {
        if (audio !== audioRef.current) return;
        setIsBuffering(false);
      };
      const onPlaying = () => {
        if (audio !== audioRef.current) return;
        unlockedDecksRef.current.add(audio);
        lastTimeUpdateTsRef.current = Date.now();
        try {
          if (audio.playbackRate !== (playbackRateRef.current || 1)) {
            audio.playbackRate = playbackRateRef.current || 1;
          }
        } catch {}
        trackStartedPlayingRef.current = true;
        consecutiveFailCountRef.current = 0;
        clearPlaybackRetryTimers();
        setPlaybackError('');
        setIsBuffering(false);
        setIsPlaying(true);
        syncMediaSessionPositionState(audio);
        scheduleSuspendKeepalive(1200);
      };
      const onError = () => {
        if (audio !== audioRef.current) return;
        // Ignore error fired when src is intentionally cleared on logout/clearQueue
        if (!audio.getAttribute('src')) return;
        const activeTrack = currentTrackRef.current;
        if (activeTrack) {
          scheduleRetryAndNextRef.current?.(activeTrack, playbackAttemptIdRef.current);
        } else {
          setIsPlaying(false);
          setIsBuffering(false);
          setPlaybackError('Audio stream error.');
        }
      };

      audio.addEventListener('timeupdate', onTimeUpdate);
      audio.addEventListener('loadedmetadata', onLoadedMeta);
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('waiting', onWaiting);
      audio.addEventListener('canplay', onCanPlay);
      audio.addEventListener('playing', onPlaying);
      audio.addEventListener('error', onError);

      return () => {
        audio.removeEventListener('timeupdate', onTimeUpdate);
        audio.removeEventListener('loadedmetadata', onLoadedMeta);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('waiting', onWaiting);
        audio.removeEventListener('canplay', onCanPlay);
        audio.removeEventListener('playing', onPlaying);
        audio.removeEventListener('error', onError);
      };
    });

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [clearPlaybackRetryTimers, scheduleSuspendKeepalive]);

  // Browser Media Session API integration (lock-screen / TWA / Bluetooth / desktop media keys)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (currentTrack) {
      syncMediaSessionMetadata(currentTrack);
    }
    try {
      // Keep 'playing' during brief buffering transitions so Android does not tear down lock-screen service
      navigator.mediaSession.playbackState =
        isPlaying || (currentTrack && isBuffering) ? 'playing' : currentTrack ? 'paused' : 'none';
    } catch {
      // Ignore unsupported playbackState environments
    }
  }, [currentTrack, isPlaying, isBuffering]);

  // Re-sync UI & lock-screen progress when unlocking screen / returning to foreground,
  // and persist state cleanly when moving into background.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibilityChange = () => {
      if (document.hidden) {
        persistPlayerState();
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      setCurrentTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      syncMediaSessionPositionState(audio);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [persistPlayerState]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.setActionHandler('play', async () => {
        ensureBackgroundAudioKeepaliveRef.current?.();
        const audio = audioRef.current;
        if (!audio || !audio.src) {
          await startTrackInAudio(currentTrackRef.current);
          return;
        }
        try {
          await audio.play();
          trackStartedPlayingRef.current = true;
          consecutiveFailCountRef.current = 0;
          clearPlaybackRetryTimers();
          setPlaybackError('');
          setIsPlaying(true);
          syncMediaSessionPositionState(audio);
        } catch {
          const attemptId = ++playbackAttemptIdRef.current;
          scheduleRetryAndNextRef.current?.(currentTrackRef.current, attemptId);
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        clearPlaybackRetryTimers();
        playbackAttemptIdRef.current += 1;
        suspendBackgroundAudioKeepaliveRef.current?.();
        if (audioRef.current) audioRef.current.pause();
        setIsPlaying(false);
        setIsBuffering(false);
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        clearPlaybackRetryTimers();
        playbackAttemptIdRef.current += 1;
        suspendBackgroundAudioKeepaliveRef.current?.();
        if (audioRef.current) audioRef.current.pause();
        setIsPlaying(false);
        setIsBuffering(false);
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => playNextRef.current?.());
      navigator.mediaSession.setActionHandler('previoustrack', playPrevious);
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const audio = audioRef.current;
        if (!audio) return;
        seekTo((audio.currentTime || 0) - (details?.seekOffset || 10));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const audio = audioRef.current;
        if (!audio) return;
        seekTo((audio.currentTime || 0) + (details?.seekOffset || 10));
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekTo(details.seekTime);
      });
    } catch {
      // Ignore unsupported handlers
    }
  }, [currentTrack, playPrevious, seekTo, startTrackInAudio, clearPlaybackRetryTimers]);

  // Library actions
  const handleToggleFavorite = useCallback(
    async (song) => {
      const target = song || currentTrack;
      if (!target) return false;
      const res = await toggleFavoriteSong(uid, target);
      setFavorites(res.items);
      return res.isFavorite;
    },
    [currentTrack, uid]
  );

  const handleToggleFollowArtist = useCallback(
    async (artist) => {
      if (!artist) return false;
      const res = await toggleFollowArtist(uid, artist);
      setFollowedArtists(res.items);
      return res.isFollowed;
    },
    [uid]
  );

  const handleCreatePlaylist = useCallback(
    async (payload) => {
      const created = await createUserPlaylist(uid, payload);
      const list = await getUserPlaylists(uid);
      setPlaylists(list);
      return created;
    },
    [uid]
  );

  const handleAddToPlaylist = useCallback(
    async (playlistId, songsOrSingle) => {
      await addTrackToUserPlaylist(uid, playlistId, songsOrSingle);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleRemoveFromPlaylist = useCallback(
    async (playlistId, songId) => {
      await removeTrackFromUserPlaylist(uid, playlistId, songId);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleUpdatePlaylist = useCallback(
    async (playlistId, patch) => {
      await updateUserPlaylist(uid, playlistId, patch);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleDeletePlaylist = useCallback(
    async (playlistId) => {
      const next = await deleteUserPlaylist(uid, playlistId);
      setPlaylists(next);
    },
    [uid]
  );

  const handleReorderPlaylistTrack = useCallback(
    async (playlistId, fromIdx, toIdx) => {
      await reorderPlaylistTrack(uid, playlistId, fromIdx, toIdx);
      setPlaylists(await getUserPlaylists(uid));
    },
    [uid]
  );

  const handleSaveSettings = useCallback(
    async (partial) => {
      const next = await saveMusicSettings(uid, partial);
      setSettings(next);
      return next;
    },
    [uid]
  );

  const value = {
    queue,
    queueIndex,
    currentTrack,
    effectiveSource,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isExpanded,
    setIsExpanded,
    isLyricsFullscreen,
    setIsLyricsFullscreen,
    showQueueDrawer,
    setShowQueueDrawer,
    showLyricsModal,
    setShowLyricsModal,
    playbackError,
    setPlaybackError,
    youtubeMode,
    setYoutubeMode,
    sleepTimerMinutes,
    sleepTimerRemainingSec,
    setSleepTimer,
    playSong,
    playAlbumOrPlaylist,
    addToQueue,
    playSongNext,
    reorderQueue,
    removeFromQueue,
    clearQueue,
    playNext,
    playPrevious,
    togglePlayPause,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    playbackRate,
    setPlaybackRate,
    pauseForVoiceInput,
    resumeAfterVoiceInput,
    settings,
    saveSettings: handleSaveSettings,
    favorites,
    favoriteIds,
    toggleFavorite: handleToggleFavorite,
    recentlyPlayed,
    recentPlaylists,
    recordRecentPlaylist,
    playlists,
    smartPlaylists,
    followedArtists,
    followedArtistIds,
    toggleFollowArtist: handleToggleFollowArtist,
    createPlaylist: handleCreatePlaylist,
    addToPlaylist: handleAddToPlaylist,
    removeFromPlaylist: handleRemoveFromPlaylist,
    updatePlaylist: handleUpdatePlaylist,
    deletePlaylist: handleDeletePlaylist,
    reorderPlaylistTrack: handleReorderPlaylistTrack,
    playlistPickerSong,
    openPlaylistPicker: (songOrList) => setPlaylistPickerSong(songOrList),
    closePlaylistPicker: () => setPlaylistPickerSong(null),
    shareItem,
    openShareModal: (payload) => setShareItem(payload || null),
    closeShareModal: () => setShareItem(null),
    settingsModalOpen,
    setSettingsModalOpen,
    ytDlpAvailable,
    refreshUserLibrary: () => reloadUserLibrary(uid),
  };

  return (
    <MusicPlayerContext.Provider value={value}>
      {children}
      {/* Dual alternating HTML5 Audio decks for gapless background transitions on mobile/TWA */}
      <audio
        ref={(el) => {
          deck0Ref.current = el;
          if (el && !audioRef.current) audioRef.current = el;
        }}
        preload="auto"
        playsInline
        className="hidden"
      />
      <audio
        ref={(el) => {
          deck1Ref.current = el;
          if (el && !preloadAudioRef.current) preloadAudioRef.current = el;
        }}
        preload="auto"
        playsInline
        className="hidden"
        aria-hidden="true"
      />
    </MusicPlayerContext.Provider>
  );
}

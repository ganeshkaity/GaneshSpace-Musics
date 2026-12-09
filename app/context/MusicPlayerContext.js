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
import { fetchAlgorithmicQueue, getNormalizedTitleKey } from '../lib/music/queueAlgorithm';

const MusicPlayerContext = createContext(null);

const getPlayerStorageKey = (uid) => (uid ? `gs_music_player_state_v1_${uid}` : '');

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

export function MusicPlayerProvider({ children }) {
  const { currentUser, userProfile } = useAuth();
  const uid = currentUser?.uid || '';

  const audioRef = useRef(null);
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
  const playNextRef = useRef(null);
  const radioRequestIdRef = useRef(0);
  const endlessPrefetchingRef = useRef(false);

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

  useEffect(() => {
    queueRef.current = queue;
    queueIndexRef.current = queueIndex;
  }, [queue, queueIndex]);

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

  // Save user-specific queue/volume/playback state safely
  useEffect(() => {
    if (typeof window === 'undefined' || !uid) return;
    if (playerRestoredUidRef.current !== uid) return;
    try {
      const storageKey = getPlayerStorageKey(uid);
      if (!storageKey) return;
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          queue: queue.slice(0, 60),
          queueIndex,
          currentTime: Math.floor(currentTime || 0),
          volume,
          isMuted,
          shuffle,
          repeatMode,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [uid, queue, queueIndex, Math.floor(currentTime / 5), volume, isMuted, shuffle, repeatMode]);

  // Sync Audio volume & mute
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : Math.min(1, Math.max(0, volume));
  }, [volume, isMuted]);

  const enrichMissingStreamIfNeeded = useCallback(async (song, forceRefresh = false) => {
    if (!song) return song;
    if (song.customMediaUrl) return song;
    const needsFullUpgrade =
      forceRefresh ||
      (song.provider === 'jiosaavn' &&
        (song.isPreviewOnly || !song.streamUrl || !song.streamUrlsByQuality || Object.keys(song.streamUrlsByQuality).length === 0));
    if (!needsFullUpgrade && (song.streamUrl || song.itunesPreviewUrl)) return song;
    try {
      const res = await fetch(
        `/api/music/song/${encodeURIComponent(song.id)}?artworkSource=${settings.artworkSource || 'jiosaavn'}`
      );
      if (!res.ok) return song;
      const data = await res.json();
      if (data?.song) {
        setQueue((prev) => prev.map((t) => (t.id === song.id ? { ...t, ...data.song } : t)));
        return { ...song, ...data.song };
      }
    } catch {
      // Handled by 5s retry & next-song fallback
    }
    return song;
  }, [settings.artworkSource]);

  const scheduleRetryAndNext = useCallback(
    (songObj, attemptId) => {
      if (!songObj) return;
      if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
      // Avoid scheduling multiple parallel retry loops for the same attempt
      if (retryActiveForAttemptRef.current === attemptId) return;
      retryActiveForAttemptRef.current = attemptId;

      setIsPlaying(false);
      setIsBuffering(true);
      setPlaybackError('Track playback issue — retrying for 5s...');

      const attemptRetry = async (fallbackQuality) => {
        if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
        const audio = audioRef.current;
        if (!audio) return;
        try {
          const refreshed = await enrichMissingStreamIfNeeded(songObj, true);
          if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
          const qMap = refreshed?.streamUrlsByQuality || {};
          const altUrl =
            (fallbackQuality && qMap[fallbackQuality]) ||
            getEffectiveStreamUrl(refreshed, settings).url ||
            refreshed?.itunesPreviewUrl ||
            '';
          if (altUrl) {
            audio.src = altUrl;
            audio.load();
            await audio.play();
            if (attemptId === playbackAttemptIdRef.current) {
              trackStartedPlayingRef.current = true;
              consecutiveFailCountRef.current = 0;
              clearPlaybackRetryTimers();
              setPlaybackError('');
              setIsPlaying(true);
              setIsBuffering(false);
            }
          }
        } catch {
          // Stay silent during retry window; 5s skip timer handles fallback
        }
      };

      const t1 = setTimeout(() => attemptRetry('160kbps'), 1500);
      const t2 = setTimeout(() => attemptRetry('96kbps'), 3200);
      retryTimersRef.current.push(t1, t2);

      skipTimerRef.current = setTimeout(() => {
        if (attemptId !== playbackAttemptIdRef.current || trackStartedPlayingRef.current) return;
        clearPlaybackRetryTimers();
        setIsBuffering(false);
        setIsPlaying(false);

        const q = queueRef.current || [];
        consecutiveFailCountRef.current += 1;

        if (q.length > 1 && consecutiveFailCountRef.current < q.length) {
          setPlaybackError('Track unavailable — playing next song...');
          playNextRef.current?.({ forceAdvance: true });
        } else {
          setPlaybackError('Track unavailable from provider. Try YouTube Embed or another song.');
        }
      }, 5000);
    },
    [clearPlaybackRetryTimers, enrichMissingStreamIfNeeded, settings]
  );

  const startTrackInAudio = useCallback(async (song) => {
    if (!song) return;
    clearPlaybackRetryTimers();
    const attemptId = ++playbackAttemptIdRef.current;
    trackStartedPlayingRef.current = false;

    setPlaybackError('');
    setYoutubeMode(false);
    setCurrentTime(0);
    setDuration(Number(song.durationSec || 0));
    listenedSecondsRef.current = 0;
    playLoggedForSessionRef.current = '';
    setIsBuffering(true);

    const resolvedSong = await enrichMissingStreamIfNeeded(song);
    if (attemptId !== playbackAttemptIdRef.current) return;

    const srcInfo = getEffectiveStreamUrl(resolvedSong, settings);
    const audio = audioRef.current;
    if (!audio) return;

    if (!srcInfo.url) {
      scheduleRetryAndNext(resolvedSong, attemptId);
      return;
    }

    try {
      if (audio.src !== srcInfo.url) {
        audio.src = srcInfo.url;
        audio.load();
      }
      await audio.play();
      if (attemptId !== playbackAttemptIdRef.current) return;
      trackStartedPlayingRef.current = true;
      consecutiveFailCountRef.current = 0;
      clearPlaybackRetryTimers();
      setPlaybackError('');
      setIsPlaying(true);
      setIsBuffering(false);
    } catch {
      if (attemptId !== playbackAttemptIdRef.current) return;
      scheduleRetryAndNext(resolvedSong, attemptId);
    }
  }, [clearPlaybackRetryTimers, enrichMissingStreamIfNeeded, scheduleRetryAndNext, settings]);

  const fetchAndAppendRadioTracks = useCallback(
    async (seedSong, baseQueue = [], reqId = null) => {
      if (!seedSong) return [];
      const activeQueue = Array.isArray(baseQueue) && baseQueue.length > 0 ? baseQueue : queueRef.current;
      const excludeIds = activeQueue.map((t) => t?.id).filter(Boolean);
      const excludeTitles = activeQueue.map((t) => t?.title).filter(Boolean);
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
        limit: 15,
      });

      if (reqId !== null && reqId !== radioRequestIdRef.current) return [];
      if (!Array.isArray(incoming) || incoming.length === 0) return [];

      let addedTracks = [];
      setQueue((prev) => {
        const seenIds = new Set(prev.map((t) => String(t?.id || '')));
        const seenTitles = new Set(prev.map((t) => getNormalizedTitleKey(t)).filter(Boolean));
        const uniqueIncoming = incoming.filter((t) => {
          if (!t?.id || seenIds.has(String(t.id))) return false;
          const tk = getNormalizedTitleKey(t);
          if (tk && seenTitles.has(tk)) return false;
          seenIds.add(String(t.id));
          if (tk) seenTitles.add(tk);
          return true;
        });
        addedTracks = uniqueIncoming;
        if (uniqueIncoming.length === 0) return prev;
        return [...prev, ...uniqueIncoming].slice(0, 120);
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
      const shouldUseRadio =
        Boolean(options?.useRadioQueue) || !Array.isArray(newQueue) || newQueue.length <= 1;

      if (!shouldUseRadio) {
        radioRequestIdRef.current += 1;
        const idx = newQueue.findIndex((t) => t.id === song.id);
        setQueue(newQueue);
        setQueueIndex(idx >= 0 ? idx : 0);
        await startTrackInAudio(song);
        return;
      }

      const reqId = ++radioRequestIdRef.current;
      const initialQueue = [song];
      setQueue(initialQueue);
      setQueueIndex(0);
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
      if (playlistMeta?.id) {
        recordRecentPlaylist(playlistMeta);
      }
      const list = shuffleStart
        ? [...tracks].sort(() => Math.random() - 0.5)
        : [...tracks];
      if (shuffleStart) setShuffle(true);
      const targetIdx = Math.min(Math.max(0, startIndex), list.length - 1);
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
      if (prev.length === 0) setQueueIndex(0);
      return merged;
    });
  }, []);

  const removeFromQueue = useCallback(
    (index) => {
      setQueue((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        const next = prev.filter((_, i) => i !== index);
        if (next.length === 0) {
          setQueueIndex(-1);
          setIsPlaying(false);
          if (audioRef.current) audioRef.current.pause();
        } else if (index < queueIndex) {
          setQueueIndex((i) => Math.max(0, i - 1));
        } else if (index === queueIndex) {
          const nextIdx = Math.min(index, next.length - 1);
          setQueueIndex(nextIdx);
          startTrackInAudio(next[nextIdx]);
        }
        return next;
      });
    },
    [queueIndex, startTrackInAudio]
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
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    setQueue([]);
    setQueueIndex(-1);
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError('');
    setCurrentTime(0);
    setDuration(0);
    setIsExpanded(false);
  }, [clearPlaybackRetryTimers, setIsExpanded]);

  const playNext = useCallback(async ({ forceAdvance = false } = {}) => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;
    if (!forceAdvance && repeatMode === 'one' && currentTrack) {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        await audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }

    let nextIdx = idx + 1;
    if (shuffle && q.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * q.length);
      } while (nextIdx === idx);
    } else if (nextIdx >= q.length) {
      if (repeatMode === 'all' && q.length > 0 && !forceAdvance) {
        nextIdx = 0;
      } else {
        // Endless radio fallback: never stop playing when a playlist or queue finishes
        const seed = q[q.length - 1] || currentTrack;
        if (seed) {
          setIsBuffering(true);
          const reqId = radioRequestIdRef.current;
          const appended = await fetchAndAppendRadioTracks(seed, q, reqId);
          if (appended.length > 0) {
            setQueueIndex(q.length);
            await startTrackInAudio(appended[0]);
            return;
          }
        }
        if (q.length > 1) {
          nextIdx = 0;
        } else {
          setIsBuffering(false);
          setIsPlaying(false);
          return;
        }
      }
    }

    setQueueIndex(nextIdx);
    await startTrackInAudio(q[nextIdx]);
  }, [repeatMode, shuffle, currentTrack, startTrackInAudio, fetchAndAppendRadioTracks]);

  // Proactively prefetch next algorithmic radio tracks when nearing the end of any queue/playlist
  useEffect(() => {
    if (!uid || !isPlaying || queue.length === 0 || repeatMode === 'one') return;
    if (queueIndex < queue.length - 2) return;
    if (endlessPrefetchingRef.current) return;

    endlessPrefetchingRef.current = true;
    const seed = queue[queue.length - 1] || currentTrack;
    const reqId = radioRequestIdRef.current;
    fetchAndAppendRadioTracks(seed, queue, reqId).finally(() => {
      endlessPrefetchingRef.current = false;
    });
  }, [uid, isPlaying, queue, queueIndex, repeatMode, currentTrack, fetchAndAppendRadioTracks]);

  useEffect(() => {
    playNextRef.current = playNext;
  }, [playNext]);

  const playPrevious = useCallback(async () => {
    if (queue.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    const prevIdx = queueIndex - 1 < 0 ? (repeatMode === 'all' ? queue.length - 1 : 0) : queueIndex - 1;
    setQueueIndex(prevIdx);
    await startTrackInAudio(queue[prevIdx]);
  }, [queue, queueIndex, repeatMode, startTrackInAudio]);

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!currentTrack) return;
    if (!audio || !audio.src) {
      await startTrackInAudio(currentTrack);
      return;
    }
    if (isPlaying) {
      clearPlaybackRetryTimers();
      playbackAttemptIdRef.current += 1;
      audio.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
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

  // Track active audio time + log validated listening event for Recently Played & Weekly Top 20
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
      if (!audio.paused) {
        listenedSecondsRef.current += 0.25;
      }
      if (
        currentTrack &&
        playLoggedForSessionRef.current !== currentTrack.id &&
        listenedSecondsRef.current >= (effectiveSource.isPreview ? 8 : 12)
      ) {
        playLoggedForSessionRef.current = currentTrack.id;
        recordRecentlyPlayedLocalAndFirestore(uid, currentTrack).then((updatedRecent) => {
          if (Array.isArray(updatedRecent) && updatedRecent.length > 0) {
            setRecentlyPlayed(updatedRecent);
          }
        });
        fetch('/api/music/stats', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: uid,
            song: currentTrack,
            listenedSeconds: Math.round(listenedSecondsRef.current),
          }),
        }).catch(() => {});
      }
    };

    const onLoadedMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      setIsBuffering(false);
    };

    const onEnded = () => {
      // Never stop playback when a song or playlist finishes — always advance to next/algorithmic track
      playNext();
    };

    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onPlaying = () => {
      trackStartedPlayingRef.current = true;
      consecutiveFailCountRef.current = 0;
      clearPlaybackRetryTimers();
      setPlaybackError('');
      setIsBuffering(false);
      setIsPlaying(true);
    };
    const onError = () => {
      // Ignore error fired when src is intentionally cleared on logout/clearQueue
      if (!audio.getAttribute('src')) return;
      if (currentTrack) {
        scheduleRetryAndNext(currentTrack, playbackAttemptIdRef.current);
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
  }, [currentTrack, effectiveSource.isPreview, playNext, repeatMode, settings.autoplayQueue, uid, clearPlaybackRetryTimers, scheduleRetryAndNext]);

  // Browser Media Session API integration (lock-screen / desktop media keys)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title || 'Unknown Track',
        artist: currentTrack.primaryArtistsText || 'GaneshSpace Music',
        album: currentTrack.albumName || 'GaneshSpace',
        artwork: currentTrack.image
          ? [{ src: currentTrack.image, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', togglePlayPause);
      navigator.mediaSession.setActionHandler('pause', togglePlayPause);
      navigator.mediaSession.setActionHandler('nexttrack', playNext);
      navigator.mediaSession.setActionHandler('previoustrack', playPrevious);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seekTo(details.seekTime);
      });
    } catch {
      // Ignore unsupported handlers
    }
  }, [currentTrack, playNext, playPrevious, seekTo, togglePlayPause]);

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
    settingsModalOpen,
    setSettingsModalOpen,
    ytDlpAvailable,
    refreshUserLibrary: () => reloadUserLibrary(uid),
  };

  return (
    <MusicPlayerContext.Provider value={value}>
      {children}
      {/* Single persistent HTML5 Audio element shared across the entire GaneshSpace app */}
      <audio ref={audioRef} preload="metadata" className="hidden" />
    </MusicPlayerContext.Provider>
  );
}

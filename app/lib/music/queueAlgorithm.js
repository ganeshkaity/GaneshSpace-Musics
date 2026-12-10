/**
 * @file app/lib/music/queueAlgorithm.js
 * Smart radio & next-up queue generation algorithm.
 * Builds deduplicated queues from seed track genre/language/artist,
 * user followed/selected artists, and language preferences.
 */

import { normalizeTextForMatch } from './matchers';

export function getNormalizedTitleKey(song) {
  const raw = String(song?.title || '');
  const stripped = raw
    .replace(/\s+[-–—|]\s+(from|feat\.?|ft\.?|ost|soundtrack|version|remix|reprise|lofi|lo-fi|slowed|reverb|acoustic|unplugged|instrumental|karaoke|female|male|sad|chill|hindi|bengali|punjabi|tamil|telugu|cover).*$/i, '')
    .trim();
  const norm = normalizeTextForMatch(stripped || raw);
  return norm || raw.trim().toLowerCase();
}

export function scoreCandidateTrack(
  candidate,
  {
    seedSong = null,
    followedArtistIds = new Set(),
    followedArtistNames = new Set(),
    preferredLanguages = [],
    sourceTag = 'search',
  } = {}
) {
  if (!candidate || !candidate.id) return -1;

  let score = 10;

  // 1. Source weight
  if (sourceTag === 'reco') score += 22;
  else if (sourceTag === 'followed_artist') score += 18;
  else if (sourceTag === 'seed_artist') score += 16;
  else if (sourceTag === 'genre') score += 14;

  // 2. Language alignment with seed track or user's preferred languages
  const candLang = String(candidate.language || '').toLowerCase();
  const seedLang = String(seedSong?.language || '').toLowerCase();
  const prefLangSet = new Set(preferredLanguages.map((l) => String(l || '').toLowerCase()));

  if (seedLang && candLang && candLang === seedLang) {
    score += 24;
  } else if (candLang && prefLangSet.has(candLang)) {
    score += 18;
  }

  // 3. Genre / album similarity
  const candGenre = String(candidate.genre || '').toLowerCase();
  const seedGenre = String(seedSong?.genre || '').toLowerCase();
  if (seedGenre && candGenre && (candGenre === seedGenre || candGenre.includes(seedGenre) || seedGenre.includes(candGenre))) {
    score += 18;
  }

  // 4. Followed / selected artist boost
  const candArtists = Array.isArray(candidate.artists) ? candidate.artists : [];
  const candArtistText = String(candidate.primaryArtistsText || '').toLowerCase();
  const matchesFollowed =
    candArtists.some(
      (a) =>
        followedArtistIds.has(String(a?.id || '')) ||
        followedArtistNames.has(String(a?.name || '').toLowerCase())
    ) ||
    Array.from(followedArtistNames).some((name) => name && candArtistText.includes(name));

  if (matchesFollowed) {
    score += 24;
  }

  // 5. Shared artist with seed song
  const seedArtistNames = new Set(
    (seedSong?.artists || [])
      .map((a) => String(a?.name || '').toLowerCase())
      .filter(Boolean)
  );
  if (
    seedArtistNames.size > 0 &&
    candArtists.some((a) => seedArtistNames.has(String(a?.name || '').toLowerCase()))
  ) {
    score += 16;
  }

  // 6. Popularity boost + mild jitter for variety
  const playCount = Number(candidate.playCount || 0);
  if (playCount > 0) {
    score += Math.min(20, Math.log10(playCount + 1) * 3.5);
  }
  score += Math.random() * 6;

  return score;
}

/**
 * Deduplicate strictly by ID & normalized title, rank by score,
 * and interleave artists so the same artist doesn't repeat back-to-back.
 */
export function rankAndDeduplicateQueueTracks(
  taggedCandidates = [],
  {
    seedSong = null,
    excludeIds = [],
    excludeTitles = [],
    followedArtists = [],
    preferredLanguages = [],
    limit = 15,
  } = {}
) {
  const seenIds = new Set(excludeIds.map((id) => String(id)));
  const seenTitles = new Set(excludeTitles.map((t) => normalizeTextForMatch(t) || String(t).toLowerCase()).filter(Boolean));

  if (seedSong?.id) seenIds.add(String(seedSong.id));
  if (seedSong?.title) {
    const seedTitleKey = getNormalizedTitleKey(seedSong);
    if (seedTitleKey) seenTitles.add(seedTitleKey);
  }

  const followedArtistIds = new Set(followedArtists.map((a) => String(a?.id || '')).filter(Boolean));
  const followedArtistNames = new Set(
    followedArtists.map((a) => String(a?.name || '').trim().toLowerCase()).filter(Boolean)
  );

  const uniqueMap = new Map();
  for (const entry of taggedCandidates) {
    const song = entry?.song || entry;
    const sourceTag = entry?.sourceTag || 'search';
    if (!song?.id) continue;

    const idStr = String(song.id);
    const titleKey = getNormalizedTitleKey(song);
    if (seenIds.has(idStr)) continue;
    if (titleKey && seenTitles.has(titleKey)) continue;

    const sc = scoreCandidateTrack(song, {
      seedSong,
      followedArtistIds,
      followedArtistNames,
      preferredLanguages,
      sourceTag,
    });

    const existing = uniqueMap.get(titleKey || idStr);
    if (!existing || sc > existing.score) {
      uniqueMap.set(titleKey || idStr, { song, score: sc });
    }
  }

  const ranked = Array.from(uniqueMap.values())
    .sort((a, b) => b.score - a.score)
    .map((x) => x.song);

  // Artist-aware interleaving to avoid >1 consecutive song by same primary artist when alternatives exist
  const finalQueue = [];
  const pool = [...ranked];
  let lastArtist = String(seedSong?.artists?.[0]?.name || seedSong?.primaryArtistsText || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  while (pool.length > 0 && finalQueue.length < limit) {
    let pickIdx = pool.findIndex((s) => {
      const primary = String(s?.artists?.[0]?.name || s?.primaryArtistsText || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      return !lastArtist || primary !== lastArtist;
    });
    if (pickIdx === -1) pickIdx = 0;

    const [picked] = pool.splice(pickIdx, 1);
    const pTitle = getNormalizedTitleKey(picked);
    if (!seenIds.has(String(picked.id)) && (!pTitle || !seenTitles.has(pTitle))) {
      seenIds.add(String(picked.id));
      if (pTitle) seenTitles.add(pTitle);
      finalQueue.push(picked);
      lastArtist = String(picked?.artists?.[0]?.name || picked?.primaryArtistsText || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
    }
  }

  return finalQueue;
}

export async function fetchAlgorithmicQueue({
  seedSong,
  excludeIds = [],
  excludeTitles = [],
  followedArtists = [],
  selectedArtists = [],
  preferredLanguages = ['hindi'],
  artworkSource = 'jiosaavn',
  limit = 15,
} = {}) {
  try {
    const res = await fetch('/api/music/queue/next', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        seedSong,
        excludeIds: excludeIds.slice(-200),
        excludeTitles: excludeTitles.slice(-200),
        followedArtists: followedArtists.slice(0, 20),
        selectedArtists: selectedArtists.slice(0, 20),
        preferredLanguages: preferredLanguages.slice(0, 5),
        artworkSource,
        limit,
      }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.tracks) ? data.tracks : [];
  } catch {
    return [];
  }
}

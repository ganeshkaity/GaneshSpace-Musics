import {
  firestoreDeleteDoc,
  firestoreGetDoc,
  firestorePatchDoc,
  firestoreQueryCollection,
  getMessagingAccessToken,
} from '../music/firebaseAdmin';
import { getHomeSectionPage, getMusicHomeFeed } from '../music/musicService';
import { searchSaavnSongs } from '../music/providers/jiosaavn';
import { createTitleMatcher, getNormalizedTitleKey } from '../music/queueAlgorithm';

const OPENROUTER_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
  'google/gemma-4-31b-it:free',
];

const SCHEDULER_DOC = 'systemConfig/notificationScheduler';
const MONTHLY_HISTORY_DOC = 'systemConfig/notificationSentSongs';
const MIN_INTERVAL_MS = 90 * 60 * 1000; // 1.5 hours
const MAX_INTERVAL_MS = 240 * 60 * 1000; // 4 hours
const INDIAN_NOTIFICATION_LANGUAGES = [
  'hindi',
  'bengali',
  'punjabi',
  'tamil',
  'telugu',
  'marathi',
  'kannada',
  'malayalam',
  'gujarati',
  'odia',
];
const INDIAN_LANGUAGE_SET = new Set(INDIAN_NOTIFICATION_LANGUAGES);
const MEMORY_MONTHLY_SENT = {
  monthKey: '',
  songIds: new Set(),
  titleKeys: new Set(),
  rawTitles: [],
};
let activeDispatchInFlight = null;

function getCurrentMonthKey(date = new Date()) {
  // Use UTC+5:30 (IST) calendar month so monthly reset matches Indian user calendar
  const istMs = date.getTime() + 330 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 7);
}

async function loadMonthlySentHistory() {
  const monthKey = getCurrentMonthKey();
  if (MEMORY_MONTHLY_SENT.monthKey !== monthKey) {
    MEMORY_MONTHLY_SENT.monthKey = monthKey;
    MEMORY_MONTHLY_SENT.songIds = new Set();
    MEMORY_MONTHLY_SENT.titleKeys = new Set();
    MEMORY_MONTHLY_SENT.rawTitles = [];
  }

  const doc = await firestoreGetDoc(MONTHLY_HISTORY_DOC).catch(() => null);
  if (doc && doc.monthKey === monthKey) {
    for (const id of Array.isArray(doc.songIds) ? doc.songIds : []) {
      if (id) MEMORY_MONTHLY_SENT.songIds.add(String(id));
    }
    for (const tk of Array.isArray(doc.titleKeys) ? doc.titleKeys : []) {
      if (tk) MEMORY_MONTHLY_SENT.titleKeys.add(String(tk));
    }
    for (const rawTitle of Array.isArray(doc.rawTitles) ? doc.rawTitles : []) {
      if (rawTitle && !MEMORY_MONTHLY_SENT.rawTitles.includes(rawTitle)) {
        MEMORY_MONTHLY_SENT.rawTitles.push(rawTitle);
      }
    }
  } else if (doc && doc.monthKey && doc.monthKey !== monthKey) {
    // New month started: reset stale previous-month ledger cleanly
    await firestorePatchDoc(MONTHLY_HISTORY_DOC, {
      monthKey,
      songIds: [],
      titleKeys: [],
      rawTitles: [],
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
  }

  return {
    monthKey,
    songIds: new Set(MEMORY_MONTHLY_SENT.songIds),
    titleMatcher: createTitleMatcher([
      ...MEMORY_MONTHLY_SENT.rawTitles,
      ...Array.from(MEMORY_MONTHLY_SENT.titleKeys),
    ]),
  };
}

async function recordMonthlySentSong(song) {
  if (!song?.id) return;
  const monthKey = getCurrentMonthKey();
  if (MEMORY_MONTHLY_SENT.monthKey !== monthKey) {
    MEMORY_MONTHLY_SENT.monthKey = monthKey;
    MEMORY_MONTHLY_SENT.songIds = new Set();
    MEMORY_MONTHLY_SENT.titleKeys = new Set();
    MEMORY_MONTHLY_SENT.rawTitles = [];
  }

  const idStr = String(song.id);
  const titleStr = String(song.title || '').trim();
  const titleKey = getNormalizedTitleKey(song);

  MEMORY_MONTHLY_SENT.songIds.add(idStr);
  if (titleKey) MEMORY_MONTHLY_SENT.titleKeys.add(titleKey);
  if (titleStr && !MEMORY_MONTHLY_SENT.rawTitles.includes(titleStr)) {
    MEMORY_MONTHLY_SENT.rawTitles.push(titleStr);
  }

  await firestorePatchDoc(MONTHLY_HISTORY_DOC, {
    monthKey,
    songIds: Array.from(MEMORY_MONTHLY_SENT.songIds).slice(-1000),
    titleKeys: Array.from(MEMORY_MONTHLY_SENT.titleKeys).slice(-1000),
    rawTitles: MEMORY_MONTHLY_SENT.rawTitles.slice(-1000),
    lastSongId: idStr,
    lastSongTitle: titleStr,
    updatedAt: new Date().toISOString(),
  }).catch(() => {});
}

async function pickFreshIndianSongForMonth(requestedLang = '') {
  const { songIds: sentIds, titleMatcher } = await loadMonthlySentHistory();
  const cleanRequestedLang = String(requestedLang || '').toLowerCase().trim();
  const primaryLang = INDIAN_LANGUAGE_SET.has(cleanRequestedLang)
    ? cleanRequestedLang
    : ['hindi', 'bengali', 'hindi', 'punjabi', 'tamil', 'telugu'][Math.floor(Math.random() * 6)];

  const isEligibleFreshIndianSong = (s) => {
    if (!s?.id || !s?.title) return false;
    const idStr = String(s.id);
    if (idStr.startsWith('itunes_') || sentIds.has(idStr)) return false;
    if (titleMatcher.has(s)) return false;
    if (s.language && !INDIAN_LANGUAGE_SET.has(String(s.language).toLowerCase())) return false;
    return true;
  };

  const candidates = [];
  const localSeenIds = new Set();
  const collect = (list = []) => {
    for (const s of Array.isArray(list) ? list : []) {
      if (!isEligibleFreshIndianSong(s)) continue;
      const sid = String(s.id);
      if (localSeenIds.has(sid)) continue;
      localSeenIds.add(sid);
      candidates.push(s);
    }
  };

  // 1. Check home trending feed for chosen language
  const homeFeed = await getMusicHomeFeed({
    language: primaryLang,
    artworkSource: 'jiosaavn',
  }).catch(() => null);
  collect(homeFeed?.trendingSongs);

  // 2. Pull deeper trending pages & mood/era search pages so we never exhaust after the top 15
  const searchSuffixes = ['hits', 'romantic', 'latest songs', 'unplugged', 'party', 'evergreen'];
  const randPage = Math.floor(Math.random() * 5) + 2;
  const randSuffix = searchSuffixes[Math.floor(Math.random() * searchSuffixes.length)];

  const [pagedTrending, deepSearch] = await Promise.all([
    getHomeSectionPage({
      section: 'trending',
      language: primaryLang,
      page: randPage,
      limit: 20,
      artworkSource: 'jiosaavn',
    }).catch(() => null),
    searchSaavnSongs(`${primaryLang} ${randSuffix}`, {
      page: Math.floor(Math.random() * 6) + 1,
      limit: 20,
    }).catch(() => null),
  ]);
  collect(pagedTrending?.items);
  collect(deepSearch?.results);

  // 3. If still sparse (e.g. many songs sent this month), scan other Indian languages & pages
  if (candidates.length < 4) {
    const fallbackLangs = ['hindi', 'punjabi', 'bengali', 'tamil', 'telugu'].filter(
      (l) => l !== primaryLang
    );
    for (const altLang of fallbackLangs) {
      if (candidates.length >= 12) break;
      const [altHome, altSearch] = await Promise.all([
        getHomeSectionPage({
          section: 'trending',
          language: altLang,
          page: Math.floor(Math.random() * 4) + 1,
          limit: 20,
          artworkSource: 'jiosaavn',
        }).catch(() => null),
        searchSaavnSongs(`${altLang} ${searchSuffixes[Math.floor(Math.random() * searchSuffixes.length)]}`, {
          page: Math.floor(Math.random() * 5) + 1,
          limit: 20,
        }).catch(() => null),
      ]);
      collect(altHome?.items);
      collect(altSearch?.results);
    }
  }

  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function randomNextDelayMs() {
  return Math.floor(MIN_INTERVAL_MS + Math.random() * (MAX_INTERVAL_MS - MIN_INTERVAL_MS));
}

function pickFallbackCornyCopy(song) {
  const title = song?.title || 'this track';
  const artist = song?.primaryArtistsText || 'your favorite artist';
  const templates = [
    {
      title: `Too hot to skip "${title}"`,
      body: `Drop what you are doing — ${artist} just set your whole mood on fire.`,
      bannerTagline: 'Turn the volume all the way up',
    },
    {
      title: `Warning: "${title}" is dangerously catchy`,
      body: `Zero skips allowed. Hit play and let ${artist} steal your attention.`,
      bannerTagline: 'Your next obsession starts now',
    },
    {
      title: `Is it hot in here or is it ${artist}?`,
      body: `Your headphones miss you — press play on "${title}" right now.`,
      bannerTagline: 'Instant mood upgrade inside',
    },
    {
      title: `Cancel your plans, "${title}" is calling`,
      body: `${artist} brought pure main-character energy. One tap and you are hooked.`,
      bannerTagline: 'Pure heat for your playlist',
    },
  ];
  return templates[Math.floor(Math.random() * templates.length)];
}

/**
 * Generates hot, corny, catchy English notification copy using OpenRouter free AI models.
 */
export async function generateCornyNotificationCopy(song) {
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const title = song?.title || 'Trending Hits';
  const artist = song?.primaryArtistsText || song?.subtitle || 'Top Artists';

  if (!apiKey) {
    return pickFallbackCornyCopy(song);
  }

  const prompt = [
    `Write a bold, hot, delightfully corny, and ultra-catchy ENGLISH push notification promoting the song "${title}" by ${artist} on GaneshSpace Music.`,
    'Rules:',
    '- Write strictly in crisp natural ENGLISH only (no Hinglish, no non-English words except the song or artist name).',
    '- Make it cheeky, flirty-fun, witty, and irresistible to tap — never boring or robotic.',
    '- Return strictly valid JSON with keys: "title", "body", "bannerTagline".',
    '- "title": <= 50 characters, punchy hook (no hashtags).',
    '- "body": <= 115 characters, clever/corny one-liner tempting them to press play now.',
    '- "bannerTagline": <= 42 characters, crisp poster headline.',
    '- No markdown fences, no extra text outside JSON.',
  ].join('\n');

  for (const model of OPENROUTER_MODELS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'https://ganeshspace.app',
          'X-Title': 'GaneshSpace Music',
        },
        body: JSON.stringify({
          model,
          temperature: 0.95,
          max_tokens: 700,
          reasoning: { effort: 'none' },
          messages: [
            {
              role: 'system',
              content:
                'You are a witty, cheeky music copywriter. Respond strictly in crisp natural English as valid JSON only.',
            },
            { role: 'user', content: prompt },
          ],
        }),
      }).finally(() => clearTimeout(timer));

      if (!res.ok) continue;
      const data = await res.json();
      const rawContent = String(data?.choices?.[0]?.message?.content || '').trim();
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (!jsonMatch) continue;
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed?.title && parsed?.body) {
        return {
          title: String(parsed.title).trim().slice(0, 68),
          body: String(parsed.body).trim().slice(0, 155),
          bannerTagline: String(parsed.bannerTagline || parsed.title).trim().slice(0, 56),
          modelUsed: model,
        };
      }
    } catch {
      // Try next free model
    }
  }

  return pickFallbackCornyCopy(song);
}

/**
 * Picks a real Indian song, builds AI copy, attaches its cover image directly,
 * and sends push via FCM HTTP v1 API.
 */
export async function dispatchRandomPushNotification({
  forceBanner = null,
  targetToken = '',
  targetUid = '',
  language = '',
} = {}) {
  const messagingAuth = await getMessagingAccessToken();
  if (!messagingAuth?.token || !messagingAuth?.projectId) {
    throw new Error('Firebase Admin messaging credentials are not configured.');
  }

  // Gather active device tokens from Firestore
  const allTokens = await firestoreQueryCollection('fcmNotificationTokens', { limit: 500 });
  const recipients = allTokens.filter((entry) => {
    if (!entry?.token || entry.enabled === false) return false;
    if (targetToken && entry.token !== targetToken) return false;
    if (targetUid && entry.uid !== targetUid) return false;
    return true;
  });

  if (recipients.length === 0) {
    return {
      sentCount: 0,
      failedCount: 0,
      totalRecipients: 0,
      skipped: true,
      reason: 'No active registered notification devices.',
    };
  }

  // Always pick a fresh Indian song not yet sent in the current calendar month
  const pickedSong = await pickFreshIndianSongForMonth(language);

  const copy = await generateCornyNotificationCopy(pickedSong);
  const rawCover = String(pickedSong?.image || '').trim();
  const imageUrl = rawCover.startsWith('http')
    ? rawCover.replace(/([-_])(?:50x50|150x150|250x250)\.(jpg|jpeg|png|webp)$/i, '$1500x500.$2')
    : '';
  const bannerGenerated = false;
  void forceBanner;

  const targetUrl = pickedSong?.id
    ? `/musics/song/${encodeURIComponent(pickedSong.id)}`
    : '/musics';

  let sentCount = 0;
  let failedCount = 0;
  let lastError = '';
  const endpoint = `https://fcm.googleapis.com/v1/projects/${messagingAuth.projectId}/messages:send`;

  await Promise.all(
    recipients.map(async (device) => {
      const fcmNotification = {
        title: copy.title,
        body: copy.body,
        ...(imageUrl ? { image: imageUrl } : {}),
      };

      const message = {
        token: device.token,
        notification: fcmNotification,
        data: {
          url: targetUrl,
          songId: pickedSong?.id ? String(pickedSong.id) : '',
          title: copy.title,
          body: copy.body,
          image: imageUrl || '',
          type: 'ai_song_cover_push',
        },
        webpush: {
          notification: {
            title: copy.title,
            body: copy.body,
            icon: '/icons/icon-192x192.png',
            badge: '/icons/icon-96x96.png',
            ...(imageUrl ? { image: imageUrl } : {}),
          },
          fcm_options: {
            link: targetUrl,
          },
        },
        android: {
          notification: {
            ...(imageUrl ? { image: imageUrl } : {}),
          },
        },
      };

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${messagingAuth.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ message }),
        });

        if (res.ok) {
          sentCount += 1;
        } else {
          failedCount += 1;
          const errJson = await res.json().catch(() => ({}));
          lastError = errJson?.error?.message || `FCM HTTP ${res.status}`;
          const statusStr = JSON.stringify(errJson);
          if (
            (statusStr.includes('UNREGISTERED') || statusStr.includes('NOT_FOUND')) &&
            device.tokenHash
          ) {
            await firestoreDeleteDoc(`fcmNotificationTokens/${device.tokenHash}`).catch(() => {});
          }
        }
      } catch (sendErr) {
        failedCount += 1;
        lastError = sendErr?.message || 'FCM network error';
      }
    })
  );

  if (sentCount > 0 && pickedSong?.id) {
    await recordMonthlySentSong(pickedSong);
  }

  return {
    sentCount,
    failedCount,
    lastError,
    totalRecipients: recipients.length,
    title: copy.title,
    body: copy.body,
    imageUrl: imageUrl || '',
    bannerGenerated,
    songTitle: pickedSong?.title || '',
    targetUrl,
    modelUsed: copy.modelUsed || 'fallback',
  };
}

/**
 * Returns or initializes the global push scheduler metadata from Firestore.
 */
export async function getSchedulerStatus() {
  const now = Date.now();
  const state = await firestoreGetDoc(SCHEDULER_DOC).catch(() => null);
  let nextTriggerAt = Number(state?.nextTriggerAt || 0);

  if (!nextTriggerAt) {
    nextTriggerAt = now + randomNextDelayMs();
    await firestorePatchDoc(SCHEDULER_DOC, {
      nextTriggerAt,
      pendingQueued: false,
      lastCheckedAt: new Date(now).toISOString(),
    }).catch(() => {});
  }

  return {
    nextTriggerAt,
    msRemaining: Math.max(0, nextTriggerAt - now),
    pendingQueued: Boolean(state?.pendingQueued),
    pendingSince: state?.pendingSince || '',
    lastSentAt: state?.lastSentAt || '',
    lastTitle: state?.lastTitle || '',
    lastSongTitle: state?.lastSongTitle || '',
  };
}

/**
 * Checks whether the random push cooldown has elapsed (or an offline-queued push is waiting)
 * and dispatches to all registered devices once any device is online.
 */
export async function checkAndRunScheduledPush() {
  if (activeDispatchInFlight) {
    return activeDispatchInFlight;
  }

  activeDispatchInFlight = (async () => {
    const now = Date.now();
    const state = await firestoreGetDoc(SCHEDULER_DOC).catch(() => null);
    const nextTriggerAt = Number(state?.nextTriggerAt || 0);
    const pendingQueued = Boolean(state?.pendingQueued);

    // Initialize schedule on first run without firing an unscheduled push immediately
    if (!nextTriggerAt && !pendingQueued) {
      const initialNextAt = now + randomNextDelayMs();
      await firestorePatchDoc(SCHEDULER_DOC, {
        nextTriggerAt: initialNextAt,
        pendingQueued: false,
        lastCheckedAt: new Date(now).toISOString(),
      }).catch(() => {});
      return {
        due: false,
        nextTriggerAt: initialNextAt,
        msRemaining: initialNextAt - now,
        pendingQueued: false,
      };
    }

    if (nextTriggerAt && now < nextTriggerAt && !pendingQueued) {
      return {
        due: false,
        nextTriggerAt,
        msRemaining: nextTriggerAt - now,
        pendingQueued: false,
      };
    }

    // Advance nextTriggerAt temporarily with pendingQueued=false lock to prevent double concurrent dispatch
    const tentativeNextAt = now + randomNextDelayMs();
    await firestorePatchDoc(SCHEDULER_DOC, {
      nextTriggerAt: tentativeNextAt,
      pendingQueued: false,
      lastCheckedAt: new Date(now).toISOString(),
    }).catch(() => {});

    const result = await dispatchRandomPushNotification().catch((err) => ({
      sentCount: 0,
      failedCount: 1,
      totalRecipients: 0,
      lastError: err?.message || 'Dispatch failed',
    }));

    if (result.sentCount > 0) {
      await firestorePatchDoc(SCHEDULER_DOC, {
        nextTriggerAt: tentativeNextAt,
        pendingQueued: false,
        pendingSince: '',
        lastSentAt: new Date().toISOString(),
        lastTitle: result.title || '',
        lastBody: result.body || '',
        lastImageUrl: result.imageUrl || '',
        lastSongTitle: result.songTitle || '',
      }).catch(() => {});
      return {
        due: true,
        nextTriggerAt: tentativeNextAt,
        pendingQueued: false,
        ...result,
      };
    }

    // If delivery failed or was skipped while overdue, keep queued so the next online device flushes it
    const keepPending = !result.skipped;
    if (keepPending) {
      await firestorePatchDoc(SCHEDULER_DOC, {
        nextTriggerAt: nextTriggerAt || now,
        pendingQueued: true,
        pendingSince: state?.pendingSince || new Date(now).toISOString(),
      }).catch(() => {});
    }

    return {
      due: true,
      nextTriggerAt: keepPending ? nextTriggerAt || now : tentativeNextAt,
      pendingQueued: keepPending,
      ...result,
    };
  })().finally(() => {
    activeDispatchInFlight = null;
  });

  return activeDispatchInFlight;
}

import {
  firestoreDeleteDoc,
  firestoreGetDoc,
  firestorePatchDoc,
  firestoreQueryCollection,
  getMessagingAccessToken,
} from '../music/firebaseAdmin';
import { getMusicHomeFeed } from '../music/musicService';

const OPENROUTER_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free',
  'google/gemma-4-31b-it:free',
];

const SCHEDULER_DOC = 'systemConfig/notificationScheduler';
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
  language = 'hindi',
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

  // Always pick Indian songs (Hindi, Bengali, Punjabi, regional) — never foreign-language tracks
  const cleanRequestedLang = String(language || '').toLowerCase().trim();
  const indianPickLang = INDIAN_LANGUAGE_SET.has(cleanRequestedLang)
    ? cleanRequestedLang
    : ['hindi', 'bengali', 'hindi', 'punjabi', 'bengali'][Math.floor(Math.random() * 5)];

  const feed = await getMusicHomeFeed({
    language: indianPickLang,
    artworkSource: 'jiosaavn',
  }).catch(() => null);

  let pool = (feed?.trendingSongs || []).filter(
    (s) =>
      s?.id &&
      s?.title &&
      !String(s.id).startsWith('itunes_') &&
      (!s.language || INDIAN_LANGUAGE_SET.has(String(s.language).toLowerCase()))
  );

  // If current language returned sparse results, fallback to Hindi trending feed cleanly
  if (pool.length === 0 && indianPickLang !== 'hindi') {
    const hindiFeed = await getMusicHomeFeed({
      language: 'hindi',
      artworkSource: 'jiosaavn',
    }).catch(() => null);
    pool = (hindiFeed?.trendingSongs || []).filter(
      (s) =>
        s?.id &&
        s?.title &&
        !String(s.id).startsWith('itunes_') &&
        (!s.language || INDIAN_LANGUAGE_SET.has(String(s.language).toLowerCase()))
    );
  }

  const pickedSong =
    pool.length > 0 ? pool[Math.floor(Math.random() * Math.min(pool.length, 15))] : null;

  const copy = await generateCornyNotificationCopy(pickedSong);
  const rawCover = String(pickedSong?.image || '').trim();
  const imageUrl = rawCover.startsWith('http')
    ? rawCover.replace(/-(?:50x50|150x150|250x250)\.(jpg|jpeg|png|webp)$/i, '-500x500.$1')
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

  // Advance nextTriggerAt temporarily with pendingQueued=true lock to prevent double concurrent dispatch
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
}

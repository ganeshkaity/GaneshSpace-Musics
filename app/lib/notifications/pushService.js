import sharp from 'sharp';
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

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text = '', maxCharsPerLine = 26, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 2) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1)}...` : last;
  }
  return lines;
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

async function fetchImageAsDataUrl(url) {
  if (!url || !url.startsWith('http')) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
    if (!res.ok) return null;
    const ctype = res.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${ctype};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Composites a 1200x630 notification banner PNG via sharp + SVG with song poster artwork & Hinglish text,
 * then uploads it directly to ImgBB via NEXT_SECRET_IMGBB_API_KEY.
 */
export async function generateAndUploadSongBanner({ song, bannerTagline = '' }) {
  const imgbbKey = (process.env.NEXT_SECRET_IMGBB_API_KEY || '').trim();
  if (!imgbbKey || !song) return null;

  try {
    const posterDataUrl = await fetchImageAsDataUrl(song.image || '');
    const headlineLines = wrapTextLines(bannerTagline || 'Turn up the heat and hit play', 24, 2);
    const songTitle = String(song.title || 'Trending Mix').slice(0, 34);
    const artistText = String(song.primaryArtistsText || song.subtitle || 'GaneshSpace Music').slice(0, 44);

    const headlineSvg = headlineLines
      .map(
        (line, idx) =>
          `<text x="510" y="${255 + idx * 58}" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="44" font-weight="800" fill="#ffffff">${escapeXml(
            line
          )}</text>`
      )
      .join('');

    const titleY = headlineLines.length > 1 ? 395 : 345;
    const artistY = titleY + 46;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#17422c" />
          <stop offset="52%" stop-color="#0d1712" />
          <stop offset="100%" stop-color="#070809" />
        </linearGradient>
        <clipPath id="posterClip">
          <rect x="64" y="120" width="390" height="390" rx="28" ry="28" />
        </clipPath>
      </defs>

      <rect width="1200" height="630" fill="url(#bgGrad)" />
      <circle cx="1050" cy="110" r="240" fill="#1ed760" fill-opacity="0.08" />

      <rect x="61" y="117" width="396" height="396" rx="30" ry="30" fill="#16221c" stroke="#1ed760" stroke-opacity="0.45" stroke-width="3" />
      ${
        posterDataUrl
          ? `<image href="${posterDataUrl}" x="64" y="120" width="390" height="390" clip-path="url(#posterClip)" preserveAspectRatio="xMidYMid slice" />`
          : `<text x="259" y="328" text-anchor="middle" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#1ed760">GaneshSpace</text>`
      }

      <rect x="510" y="138" width="256" height="44" rx="8" ry="8" fill="#1ed760" fill-opacity="0.16" stroke="#1ed760" stroke-opacity="0.5" stroke-width="1.5" />
      <text x="638" y="167" text-anchor="middle" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="18" font-weight="800" fill="#1ed760" letter-spacing="1.5">GANESHSPACE MUSIC</text>

      ${headlineSvg}

      <text x="510" y="${titleY}" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="32" font-weight="800" fill="#1ed760">${escapeXml(
      songTitle
    )}</text>
      <text x="510" y="${artistY}" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="22" font-weight="600" fill="#b8c2bc">${escapeXml(
      artistText
    )}</text>
    </svg>`;

    const pngBuffer = await sharp(Buffer.from(svg)).png().toBuffer();
    const form = new URLSearchParams();
    form.set('image', pngBuffer.toString('base64'));
    form.set('name', `gs-banner-${Date.now()}`);

    const uploadRes = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(imgbbKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!uploadRes.ok) return null;
    const uploadJson = await uploadRes.json();
    return uploadJson?.data?.display_url || uploadJson?.data?.url || null;
  } catch (err) {
    console.error('[Push Banner] ImgBB upload failed:', err);
    return null;
  }
}

/**
 * Picks a real song, builds AI copy + optional ImgBB banner, and sends push via FCM HTTP v1 API.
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
  const shouldGenerateBanner =
    forceBanner === true || (forceBanner !== false && Math.random() < 0.6);

  let imageUrl = pickedSong?.image || '';
  let bannerGenerated = false;
  if (shouldGenerateBanner && pickedSong) {
    const uploadedBanner = await generateAndUploadSongBanner({
      song: pickedSong,
      bannerTagline: copy.bannerTagline,
    });
    if (uploadedBanner) {
      imageUrl = uploadedBanner;
      bannerGenerated = true;
    }
  }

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
          type: bannerGenerated ? 'ai_banner_push' : 'ai_text_push',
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

import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../lib/admin/adminAuth';
import {
  firestoreGetDoc,
  firestoreQueryCollection,
  getTimeBucketKeys,
} from '../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const { dailyKey: todayKey, weeklyKey } = getTimeBucketKeys();
    const requestedDate = (searchParams.get('date') || todayKey).trim();
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : todayKey;
    const range = (searchParams.get('range') || 'daily').toLowerCase() === 'weekly' ? 'weekly' : 'daily';
    const langFilter = (searchParams.get('language') || 'all').trim().toLowerCase();

    const [dailyDoc, weeklyDoc, recentEvents] = await Promise.all([
      firestoreGetDoc(`musicDailyStats/${validDate}`).catch(() => null),
      firestoreGetDoc(`musicWeeklyStats/${weeklyKey}`).catch(() => null),
      firestoreQueryCollection('musicPlayEvents', {
        orderByField: 'playedAt',
        direction: 'DESCENDING',
        limit: 120,
      }).catch(() => []),
    ]);

    const sourceDoc = range === 'weekly' ? weeklyDoc : dailyDoc;
    const allSongs = Object.values(sourceDoc?.songs || {})
      .filter((s) => s && s.id && Number(s.playCount || 0) > 0)
      .sort((a, b) => Number(b.playCount || 0) - Number(a.playCount || 0));

    const languageTotals = new Map();
    const availableLanguages = new Set();
    let totalPlays = 0;
    let totalSeconds = 0;

    for (const s of allSongs) {
      const lang = String(s.language || 'unknown').toLowerCase();
      const plays = Number(s.playCount || 0);
      const secs = Number(s.totalSeconds || 0);
      totalPlays += plays;
      totalSeconds += secs;
      availableLanguages.add(lang);
      const prev = languageTotals.get(lang) || { language: lang, plays: 0, seconds: 0, tracks: 0 };
      prev.plays += plays;
      prev.seconds += secs;
      prev.tracks += 1;
      languageTotals.set(lang, prev);
    }

    const languages = Array.from(languageTotals.values())
      .map((item) => ({
        ...item,
        sharePct: totalPlays > 0 ? Math.round((item.plays / totalPlays) * 100) : 0,
      }))
      .sort((a, b) => b.plays - a.plays);

    const filteredSongs = allSongs.filter((s) =>
      langFilter === 'all' ? true : String(s.language || 'unknown').toLowerCase() === langFilter
    );

    const matchingEvents = recentEvents.filter((ev) => {
      if (range === 'daily') {
        return String(ev?.dailyKey || ev?.playedAt || '').startsWith(validDate);
      }
      return ev?.weeklyKey === weeklyKey;
    });

    const uniqueListeners = new Set(
      matchingEvents.map((ev) => ev?.userId).filter(Boolean)
    ).size;

    return NextResponse.json({
      success: true,
      date: validDate,
      todayKey,
      weeklyKey,
      range,
      summary: {
        totalPlays,
        totalSeconds,
        uniqueSongs: allSongs.length,
        uniqueListeners,
        topLanguage: languages[0]?.language || 'none',
      },
      availableLanguages: Array.from(availableLanguages).sort(),
      languages,
      songs: filteredSongs.slice(0, 60),
      recentEvents: matchingEvents.slice(0, 35),
    });
  } catch (err) {
    console.error('[/api/admin/trends GET] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch trend statistics.' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../lib/admin/adminAuth';
import { fetchMergedUsers } from '../../../lib/admin/adminUsers';
import {
  firestoreGetDoc,
  firestoreListCollection,
  firestoreQueryCollection,
  getTimeBucketKeys,
} from '../../../lib/music/firebaseAdmin';
import { getSchedulerStatus } from '../../../lib/notifications/pushService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { dailyKey, weeklyKey } = getTimeBucketKeys();
    const todayPrefix = dailyKey;
    const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

    const [users, dailyDoc, weeklyDoc, recentPlayEvents, concerns, fcmTokens, scheduler] =
      await Promise.all([
        fetchMergedUsers(),
        firestoreGetDoc(`musicDailyStats/${dailyKey}`).catch(() => null),
        firestoreGetDoc(`musicWeeklyStats/${weeklyKey}`).catch(() => null),
        firestoreQueryCollection('musicPlayEvents', {
          orderByField: 'playedAt',
          direction: 'DESCENDING',
          limit: 60,
        }).catch(() => []),
        firestoreListCollection('privacyConcerns', { maxDocs: 200 }).catch(() => []),
        firestoreListCollection('fcmNotificationTokens', { maxDocs: 300 }).catch(() => []),
        getSchedulerStatus().catch(() => null),
      ]);

    const dailySongs = Object.values(dailyDoc?.songs || {})
      .filter((s) => s && Number(s.playCount || 0) > 0)
      .sort((a, b) => Number(b.playCount || 0) - Number(a.playCount || 0));

    const weeklySongs = Object.values(weeklyDoc?.songs || {})
      .filter((s) => s && Number(s.playCount || 0) > 0)
      .sort((a, b) => Number(b.playCount || 0) - Number(a.playCount || 0));

    const playsToday = dailySongs.reduce((acc, s) => acc + Number(s.playCount || 0), 0);
    const listenedSecToday = dailySongs.reduce((acc, s) => acc + Number(s.totalSeconds || 0), 0);
    const playsWeekly = weeklySongs.reduce((acc, s) => acc + Number(s.playCount || 0), 0);

    const uniqueListenersToday = new Set(
      recentPlayEvents
        .filter((ev) => String(ev?.dailyKey || ev?.playedAt || '').startsWith(todayPrefix) && ev?.userId)
        .map((ev) => ev.userId)
    ).size;

    const sortedConcerns = [...concerns].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    const openConcernsCount = sortedConcerns.filter(
      (c) => (c?.status || 'open') === 'open' || c?.status === 'in_progress'
    ).length;

    const recentSignups = [...users]
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 6);

    const newSignupsToday = users.filter((u) => String(u.createdAt || '').startsWith(todayPrefix)).length;
    const newSignups7d = users.filter((u) => {
      const ts = Date.parse(u.createdAt || '');
      return !Number.isNaN(ts) && ts >= sevenDaysAgoMs;
    }).length;

    return NextResponse.json({
      success: true,
      dailyKey,
      weeklyKey,
      metrics: {
        totalUsers: users.length,
        adminCount: users.filter((u) => u.isAdmin).length,
        bannedCount: users.filter((u) => u.banned).length,
        twoFactorCount: users.filter((u) => u.twoFactorEnabled).length,
        newSignupsToday,
        newSignups7d,
        playsToday,
        listenedSecToday,
        uniqueListenersToday,
        playsWeekly,
        totalConcerns: sortedConcerns.length,
        openConcernsCount,
        totalPushDevices: fcmTokens.length,
        enabledPushDevices: fcmTokens.filter((d) => d?.enabled !== false).length,
      },
      topDailySongs: dailySongs.slice(0, 8),
      recentConcerns: sortedConcerns.slice(0, 6),
      recentSignups,
      recentPlayEvents: recentPlayEvents.slice(0, 10),
      scheduler,
    });
  } catch (err) {
    console.error('[/api/admin/overview GET] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load admin dashboard overview.' },
      { status: 500 }
    );
  }
}

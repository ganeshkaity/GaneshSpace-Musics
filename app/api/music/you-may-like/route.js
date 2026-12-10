import { NextResponse } from 'next/server';
import { getYouMayLikeFeed } from '../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const artists = Array.isArray(body?.artists) ? body.artists : [];
    const language = (body?.language || 'hindi').toLowerCase();
    const page = Math.max(1, Number(body?.page || 1));
    const limit = Math.min(24, Math.max(6, Number(body?.limit || 12)));
    const artworkSource = body?.artworkSource === 'itunes' ? 'itunes' : 'jiosaavn';
    const excludeIds = Array.isArray(body?.excludeIds) ? body.excludeIds : [];
    const excludeTitles = Array.isArray(body?.excludeTitles) ? body.excludeTitles : [];

    const data = await getYouMayLikeFeed({
      artists,
      language,
      page,
      limit,
      artworkSource,
      excludeIds,
      excludeTitles,
    });

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (err) {
    console.error('[/api/music/you-may-like POST] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load recommendations', songs: [], hasMore: false },
      { status: 500 }
    );
  }
}

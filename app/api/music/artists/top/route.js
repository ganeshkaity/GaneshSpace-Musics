import { NextResponse } from 'next/server';
import { getTopArtistsForPreferences } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const langsParam = searchParams.get('languages') || searchParams.get('language') || 'hindi';
    const languages = langsParam
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const limit = Math.min(30, Math.max(1, Number(searchParams.get('limit') || 20)));

    const artists = await getTopArtistsForPreferences({ languages, limit });

    return NextResponse.json({
      success: true,
      artists,
      total: artists.length,
    });
  } catch (err) {
    console.error('[/api/music/artists/top] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Unable to load top artists', artists: [] },
      { status: 500 }
    );
  }
}

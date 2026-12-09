import { NextResponse } from 'next/server';
import { getRelatedArtistsForSelection } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const artistId = searchParams.get('id') || '';
    const artistName = searchParams.get('name') || '';
    const language = searchParams.get('language') || 'hindi';
    const excludeParam = searchParams.get('exclude') || '';
    const excludeIds = excludeParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const artists = await getRelatedArtistsForSelection({
      artistId,
      artistName,
      language,
      excludeIds,
      limit: 5,
    });

    return NextResponse.json({
      success: true,
      artists,
    });
  } catch (err) {
    console.error('[/api/music/artists/related] error:', err);
    return NextResponse.json(
      { success: false, artists: [], error: err?.message || 'Failed to load related artists' },
      { status: 500 }
    );
  }
}

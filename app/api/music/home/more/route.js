import { NextResponse } from 'next/server';
import { getHomeSectionPage } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

const ALLOWED_SECTIONS = new Set([
  'trending',
  'new_releases',
  'popular_artists',
  'recommended_playlists',
]);

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const section = (searchParams.get('section') || '').toLowerCase();
    if (!ALLOWED_SECTIONS.has(section)) {
      return NextResponse.json(
        { success: false, error: 'Invalid section', items: [], hasMore: false },
        { status: 400 }
      );
    }

    const language = (searchParams.get('language') || 'hindi').toLowerCase();
    const page = Math.max(1, Number(searchParams.get('page') || 2));
    const limit = Math.min(24, Math.max(8, Number(searchParams.get('limit') || 16)));
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const data = await getHomeSectionPage({
      section,
      language,
      page,
      limit,
      artworkSource,
    });

    return NextResponse.json({
      success: true,
      section,
      ...data,
    });
  } catch (err) {
    console.error('[/api/music/home/more] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Unable to load more items', items: [], hasMore: false },
      { status: 500 }
    );
  }
}

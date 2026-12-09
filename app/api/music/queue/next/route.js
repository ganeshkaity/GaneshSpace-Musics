import { NextResponse } from 'next/server';
import { generateAlgorithmicNextQueue } from '../../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const tracks = await generateAlgorithmicNextQueue({
      seedSong: body?.seedSong || null,
      excludeIds: Array.isArray(body?.excludeIds) ? body.excludeIds : [],
      excludeTitles: Array.isArray(body?.excludeTitles) ? body.excludeTitles : [],
      followedArtists: Array.isArray(body?.followedArtists) ? body.followedArtists : [],
      selectedArtists: Array.isArray(body?.selectedArtists) ? body.selectedArtists : [],
      preferredLanguages: Array.isArray(body?.preferredLanguages) ? body.preferredLanguages : ['hindi'],
      artworkSource: body?.artworkSource === 'itunes' ? 'itunes' : 'jiosaavn',
      limit: Math.min(25, Math.max(5, Number(body?.limit || 15))),
    });

    return NextResponse.json({
      success: true,
      tracks,
    });
  } catch (err) {
    console.error('[/api/music/queue/next POST] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Queue generation failed', tracks: [] },
      { status: 500 }
    );
  }
}

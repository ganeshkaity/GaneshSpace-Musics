import { NextResponse } from 'next/server';
import { getJustArrivedByLanguages } from '../../../lib/music/musicService';

export const dynamic = 'force-dynamic';

const DEFAULT_FALLBACK_LANGS = ['hindi', 'punjabi', 'bengali', 'english', 'tamil', 'telugu'];

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawLangs = searchParams.get('languages') || '';
    const artworkSource = searchParams.get('artworkSource') === 'itunes' ? 'itunes' : 'jiosaavn';

    const requested = rawLangs
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const ordered = [];
    for (const lang of [...requested, ...DEFAULT_FALLBACK_LANGS]) {
      if (!ordered.includes(lang)) ordered.push(lang);
      if (ordered.length >= 5) break;
    }

    const cards = await getJustArrivedByLanguages({
      languages: ordered,
      artworkSource,
    });

    return NextResponse.json({
      success: true,
      cards,
    });
  } catch (err) {
    console.error('[/api/music/just-arrived GET] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load Just Arrived releases.', cards: [] },
      { status: 500 }
    );
  }
}

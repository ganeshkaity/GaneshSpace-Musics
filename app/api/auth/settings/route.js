import { NextResponse } from 'next/server';
import { firestoreGetDoc } from '../../../lib/music/firebaseAdmin';
import { DEFAULT_AUTH_SETTINGS, normalizeAuthSettings } from '../../../lib/auth/authSettings';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const doc = await firestoreGetDoc('appSettings/authConfig').catch(() => null);
    const settings = doc ? normalizeAuthSettings(doc) : DEFAULT_AUTH_SETTINGS;
    return NextResponse.json(
      {
        success: true,
        settings,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: true,
        settings: DEFAULT_AUTH_SETTINGS,
        fallback: true,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  }
}

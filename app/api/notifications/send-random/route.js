import { NextResponse } from 'next/server';
import { dispatchRandomPushNotification } from '../../../lib/notifications/pushService';

export const dynamic = 'force-dynamic';

async function handleSend(request) {
  try {
    let body = {};
    if (request.method === 'POST') {
      body = await request.json().catch(() => ({}));
    }
    const { searchParams } = new URL(request.url);
    const language = (body?.language || searchParams.get('language') || 'hindi').toLowerCase();
    const forceBanner =
      typeof body?.forceBanner === 'boolean'
        ? body.forceBanner
        : searchParams.get('banner') === 'true'
          ? true
          : null;
    const targetToken = String(body?.targetToken || '').trim();
    const targetUid = String(body?.targetUid || '').trim();

    const result = await dispatchRandomPushNotification({
      forceBanner,
      targetToken,
      targetUid,
      language,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    console.error('[/api/notifications/send-random] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Could not dispatch push notification.' },
      { status: 500 }
    );
  }
}

export async function GET(request) {
  return handleSend(request);
}

export async function POST(request) {
  return handleSend(request);
}

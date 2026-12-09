import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { firestoreGetDoc, firestorePatchDoc, getServiceAccountConfig } from '../../../lib/music/firebaseAdmin';
import { getSchedulerStatus } from '../../../lib/notifications/pushService';

export const dynamic = 'force-dynamic';

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex').slice(0, 32);
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const token = String(body?.token || '').trim();
    const uid = String(body?.uid || '').trim();
    const deviceId = String(body?.deviceId || '').trim().slice(0, 80);
    const deviceName = String(body?.deviceName || 'Web Browser').trim().slice(0, 80);
    const platform = String(body?.platform || 'web').trim().slice(0, 40);

    if (!token || token.length < 20) {
      return NextResponse.json(
        { success: false, error: 'Valid FCM device token is required.' },
        { status: 400 }
      );
    }

    const adminCfg = getServiceAccountConfig();
    if (!adminCfg?.client_email) {
      return NextResponse.json(
        { success: false, error: 'Firebase Admin credentials unavailable.' },
        { status: 503 }
      );
    }

    const tokenHash = hashToken(token);
    const docPath = `fcmNotificationTokens/${tokenHash}`;
    const existing = await firestoreGetDoc(docPath).catch(() => null);
    const now = new Date().toISOString();

    const saved = await firestorePatchDoc(docPath, {
      tokenHash,
      token,
      uid: uid || existing?.uid || '',
      deviceId: deviceId || existing?.deviceId || tokenHash,
      deviceName,
      platform,
      enabled: true,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });

    if (!saved) {
      return NextResponse.json(
        { success: false, error: 'Could not save device token.' },
        { status: 502 }
      );
    }

    const scheduler = await getSchedulerStatus().catch(() => null);

    return NextResponse.json({
      success: true,
      tokenHash,
      deviceId: deviceId || existing?.deviceId || tokenHash,
      scheduler,
    });
  } catch (err) {
    console.error('[/api/notifications/register] error:', err);
    return NextResponse.json(
      { success: false, error: 'Unexpected registration error.' },
      { status: 500 }
    );
  }
}

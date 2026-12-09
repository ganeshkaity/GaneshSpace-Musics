import { NextResponse } from 'next/server';
import {
  firestoreDeleteDoc,
  firestoreGetDoc,
  firestorePatchDoc,
  firestoreQueryCollection,
} from '../../../lib/music/firebaseAdmin';
import { getSchedulerStatus } from '../../../lib/notifications/pushService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const uid = (searchParams.get('uid') || '').trim();
    const deviceId = (searchParams.get('deviceId') || '').trim();

    if (!uid && !deviceId) {
      return NextResponse.json({ success: true, devices: [] });
    }

    const [all, scheduler] = await Promise.all([
      firestoreQueryCollection('fcmNotificationTokens', { limit: 300 }),
      getSchedulerStatus().catch(() => null),
    ]);
    const devices = all
      .filter((d) => (uid ? d.uid === uid : d.deviceId === deviceId))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
      .map((d) => ({
        tokenHash: d.tokenHash,
        deviceId: d.deviceId,
        deviceName: d.deviceName || 'Web Browser',
        platform: d.platform || 'web',
        enabled: d.enabled !== false,
        tokenPreview: d.token ? `${String(d.token).slice(0, 14)}...${String(d.token).slice(-8)}` : '',
        updatedAt: d.updatedAt || d.createdAt || '',
      }));

    return NextResponse.json({ success: true, devices, scheduler });
  } catch (err) {
    console.error('[/api/notifications/devices] GET error:', err);
    return NextResponse.json({ success: false, error: 'Failed to load devices.' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const tokenHash = String(body?.tokenHash || '').trim();
    const uid = String(body?.uid || '').trim();
    if (!tokenHash) {
      return NextResponse.json({ success: false, error: 'tokenHash is required.' }, { status: 400 });
    }

    const existing = await firestoreGetDoc(`fcmNotificationTokens/${tokenHash}`);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Device not found.' }, { status: 404 });
    }
    if (uid && existing.uid && existing.uid !== uid) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 403 });
    }

    const patch = { updatedAt: new Date().toISOString() };
    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (typeof body.deviceName === 'string' && body.deviceName.trim()) {
      patch.deviceName = body.deviceName.trim().slice(0, 80);
    }

    await firestorePatchDoc(`fcmNotificationTokens/${tokenHash}`, patch);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[/api/notifications/devices] PATCH error:', err);
    return NextResponse.json({ success: false, error: 'Failed to update device.' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const tokenHash = (searchParams.get('tokenHash') || '').trim();
    const uid = (searchParams.get('uid') || '').trim();
    if (!tokenHash) {
      return NextResponse.json({ success: false, error: 'tokenHash is required.' }, { status: 400 });
    }

    const existing = await firestoreGetDoc(`fcmNotificationTokens/${tokenHash}`);
    if (existing && uid && existing.uid && existing.uid !== uid) {
      return NextResponse.json({ success: false, error: 'Unauthorized.' }, { status: 403 });
    }

    await firestoreDeleteDoc(`fcmNotificationTokens/${tokenHash}`);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[/api/notifications/devices] DELETE error:', err);
    return NextResponse.json({ success: false, error: 'Failed to delete device.' }, { status: 500 });
  }
}

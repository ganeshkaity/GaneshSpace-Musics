import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../lib/admin/adminAuth';
import {
  firestoreDeleteDoc,
  firestoreListCollection,
  firestorePatchDoc,
} from '../../../lib/music/firebaseAdmin';
import {
  dispatchRandomPushNotification,
  getSchedulerStatus,
} from '../../../lib/notifications/pushService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const [devices, scheduler] = await Promise.all([
      firestoreListCollection('fcmNotificationTokens', { maxDocs: 400 }),
      getSchedulerStatus().catch(() => null),
    ]);

    const sorted = [...devices]
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
      .map((d) => ({
        tokenHash: d.tokenHash || d.id,
        uid: d.uid || '',
        deviceId: d.deviceId || '',
        deviceName: d.deviceName || 'Web Browser',
        platform: d.platform || 'web',
        enabled: d.enabled !== false,
        updatedAt: d.updatedAt || d.createdAt || '',
      }));

    return NextResponse.json({
      success: true,
      devices: sorted,
      scheduler,
    });
  } catch (err) {
    console.error('[/api/admin/notifications GET] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load push notification status.' },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const body = await request.json().catch(() => ({}));
    const withBanner = Boolean(body?.withBanner);
    const result = await dispatchRandomPushNotification({
      forceBanner: withBanner,
    });
    return NextResponse.json({ success: true, result });
  } catch (err) {
    console.error('[/api/admin/notifications POST] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to dispatch notification.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const body = await request.json().catch(() => ({}));
    const tokenHash = String(body?.tokenHash || '').trim();
    if (!tokenHash) {
      return NextResponse.json({ success: false, error: 'tokenHash is required.' }, { status: 400 });
    }
    await firestorePatchDoc(`fcmNotificationTokens/${tokenHash}`, {
      enabled: Boolean(body?.enabled),
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[/api/admin/notifications PATCH] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update device.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const tokenHash = (searchParams.get('tokenHash') || '').trim();
    if (!tokenHash) {
      return NextResponse.json({ success: false, error: 'tokenHash is required.' }, { status: 400 });
    }
    await firestoreDeleteDoc(`fcmNotificationTokens/${tokenHash}`);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[/api/admin/notifications DELETE] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete token.' },
      { status: 500 }
    );
  }
}

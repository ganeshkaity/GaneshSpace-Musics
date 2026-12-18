import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../lib/admin/adminAuth';
import { firestoreGetDoc, firestorePatchDoc } from '../../../lib/music/firebaseAdmin';
import {
  DEFAULT_AUTH_SETTINGS,
  isValidApkDownloadUrl,
  normalizeAuthSettings,
} from '../../../lib/auth/authSettings';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const doc = await firestoreGetDoc('appSettings/authConfig').catch(() => null);
    const settings = doc ? normalizeAuthSettings(doc) : DEFAULT_AUTH_SETTINGS;
    return NextResponse.json({
      success: true,
      settings,
      updatedAt: doc?.updatedAt || null,
      updatedBy: doc?.updatedBy || null,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load settings.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const body = await request.json();
    if (
      body &&
      Object.prototype.hasOwnProperty.call(body, 'apkDownloadUrl') &&
      typeof body.apkDownloadUrl === 'string' &&
      body.apkDownloadUrl.trim().length > 0 &&
      !isValidApkDownloadUrl(body.apkDownloadUrl)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please enter a valid http:// or https:// APK download link.',
        },
        { status: 400 }
      );
    }
    const settings = normalizeAuthSettings(body);
    const updatedAt = new Date().toISOString();
    const updatedBy = check.adminUser?.email || check.adminUser?.uid || 'admin';

    const ok = await firestorePatchDoc('appSettings/authConfig', {
      ...settings,
      updatedAt,
      updatedBy,
    });

    if (!ok) {
      return NextResponse.json(
        { success: false, error: 'Failed to save authentication settings to Firestore.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      settings,
      updatedAt,
      updatedBy,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Invalid settings payload.' },
      { status: 400 }
    );
  }
}

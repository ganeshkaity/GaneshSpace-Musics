import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { firestorePatchDoc, getServiceAccountConfig } from '../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

const ALLOWED_SOURCES = new Set(['privacy-policy', 'data-deletion', 'contact-us', 'terms', 'other']);

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body?.name || '').trim().slice(0, 120);
    const email = String(body?.email || '').trim().slice(0, 180);
    const category = String(body?.category || 'Privacy Concern').trim().slice(0, 80);
    const subject = String(body?.subject || '').trim().slice(0, 180);
    const message = String(body?.message || '').trim().slice(0, 4000);
    const uid = body?.uid ? String(body.uid).trim().slice(0, 128) : '';
    const rawSource = String(body?.sourcePage || 'other').trim().toLowerCase();
    const sourcePage = ALLOWED_SOURCES.has(rawSource) ? rawSource : 'other';

    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Please enter your full name.' },
        { status: 400 }
      );
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (!message || message.length < 10) {
      return NextResponse.json(
        { success: false, error: 'Please describe your concern or message (at least 10 characters).' },
        { status: 400 }
      );
    }

    const adminConfig = getServiceAccountConfig();
    if (!adminConfig?.client_email || !adminConfig?.private_key || !adminConfig?.project_id) {
      return NextResponse.json(
        { success: false, code: 'FIREBASE_ADMIN_UNAVAILABLE', error: 'Server Firestore configuration missing.' },
        { status: 503 }
      );
    }

    const referenceId = `PRV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const createdAt = new Date().toISOString();

    const payload = {
      referenceId,
      name,
      email,
      category,
      subject: subject || category,
      message,
      sourcePage,
      uid: uid || null,
      status: 'open',
      createdAt,
      updatedAt: createdAt,
    };

    const ok = await firestorePatchDoc(`privacyConcerns/${referenceId}`, payload);
    if (!ok) {
      return NextResponse.json(
        { success: false, error: 'Could not store concern in database. Please try again later.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      referenceId,
      createdAt,
    });
  } catch (err) {
    console.error('Support concern route error:', err);
    return NextResponse.json(
      { success: false, error: 'Unexpected error while submitting your message.' },
      { status: 500 }
    );
  }
}

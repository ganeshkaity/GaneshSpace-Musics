import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../../lib/admin/adminAuth';
import {
  firestoreDeleteDoc,
  firestoreGetDoc,
  firestorePatchDoc,
} from '../../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['open', 'in_progress', 'resolved', 'closed']);

export async function PATCH(request, context) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { id } = await Promise.resolve(context.params);
    const body = await request.json().catch(() => ({}));
    if (!id) {
      return NextResponse.json({ success: false, error: 'Concern ID is required.' }, { status: 400 });
    }

    const existing = await firestoreGetDoc(`privacyConcerns/${id}`);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Concern not found.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const patch = {
      updatedAt: nowIso,
      updatedBy: check.email || check.uid,
    };

    if (typeof body.status === 'string') {
      const normalized = body.status.trim().toLowerCase();
      if (!VALID_STATUSES.has(normalized)) {
        return NextResponse.json({ success: false, error: 'Invalid status value.' }, { status: 400 });
      }
      patch.status = normalized;
      if (normalized === 'resolved' || normalized === 'closed') {
        patch.resolvedAt = nowIso;
        patch.resolvedBy = check.email || check.uid;
      }
    }

    if (typeof body.adminNote === 'string') {
      patch.adminNote = body.adminNote.trim().slice(0, 2000);
    }

    const ok = await firestorePatchDoc(`privacyConcerns/${id}`, patch);
    if (!ok) {
      return NextResponse.json({ success: false, error: 'Failed to update concern.' }, { status: 502 });
    }

    const updated = await firestoreGetDoc(`privacyConcerns/${id}`);
    return NextResponse.json({ success: true, concern: updated });
  } catch (err) {
    console.error('[/api/admin/concerns/[id] PATCH] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update concern.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request, context) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { id } = await Promise.resolve(context.params);
    if (!id) {
      return NextResponse.json({ success: false, error: 'Concern ID is required.' }, { status: 400 });
    }
    await firestoreDeleteDoc(`privacyConcerns/${id}`);
    return NextResponse.json({ success: true, deletedId: id });
  } catch (err) {
    console.error('[/api/admin/concerns/[id] DELETE] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete concern.' },
      { status: 500 }
    );
  }
}

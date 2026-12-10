import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../lib/admin/adminAuth';
import { firestoreListCollection } from '../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get('status') || 'all').trim().toLowerCase();
    const sourceFilter = (searchParams.get('source') || 'all').trim().toLowerCase();
    const q = (searchParams.get('q') || '').trim().toLowerCase();

    const all = await firestoreListCollection('privacyConcerns', { maxDocs: 400 });
    const sorted = [...all].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );

    const counts = {
      all: sorted.length,
      open: sorted.filter((c) => (c.status || 'open') === 'open').length,
      in_progress: sorted.filter((c) => c.status === 'in_progress').length,
      resolved: sorted.filter((c) => c.status === 'resolved').length,
      closed: sorted.filter((c) => c.status === 'closed').length,
    };

    const filtered = sorted.filter((c) => {
      const st = String(c.status || 'open').toLowerCase();
      const src = String(c.sourcePage || 'other').toLowerCase();
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (sourceFilter !== 'all' && src !== sourceFilter) return false;
      if (!q) return true;
      const haystack = [c.referenceId, c.id, c.name, c.email, c.category, c.subject, c.message]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return NextResponse.json({
      success: true,
      counts,
      concerns: filtered,
    });
  } catch (err) {
    console.error('[/api/admin/concerns GET] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch user concerns.' },
      { status: 500 }
    );
  }
}

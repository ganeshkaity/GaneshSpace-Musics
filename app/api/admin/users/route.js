import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../lib/admin/adminAuth';
import { fetchMergedUsers } from '../../../lib/admin/adminUsers';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const filter = (searchParams.get('filter') || 'all').trim().toLowerCase();

    const allUsers = await fetchMergedUsers();

    const counts = {
      all: allUsers.length,
      admins: allUsers.filter((u) => u.isAdmin).length,
      banned: allUsers.filter((u) => u.banned).length,
      twoFactor: allUsers.filter((u) => u.twoFactorEnabled).length,
      unverified: allUsers.filter((u) => u.email && !u.emailVerified).length,
    };

    const filtered = allUsers.filter((u) => {
      if (filter === 'admins' && !u.isAdmin) return false;
      if (filter === 'banned' && !u.banned) return false;
      if (filter === '2fa' && !u.twoFactorEnabled) return false;
      if (filter === 'unverified' && (!u.email || u.emailVerified)) return false;

      if (!q) return true;
      const haystack = [
        u.displayName,
        u.email,
        u.phoneNumber,
        u.uid,
        u.preferredLanguage,
        ...(u.preferredLanguages || []),
        ...(u.providers || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    return NextResponse.json({
      success: true,
      counts,
      users: filtered,
    });
  } catch (err) {
    console.error('[/api/admin/users GET] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch users list.' },
      { status: 500 }
    );
  }
}

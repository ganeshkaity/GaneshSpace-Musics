import { NextResponse } from 'next/server';
import { requireAdminRequest } from '../../../lib/admin/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  return NextResponse.json({
    success: true,
    isAdmin: true,
    uid: check.uid,
    email: check.email,
    displayName:
      check.userDoc?.displayName || check.authUser?.displayName || check.email || 'Admin',
  });
}

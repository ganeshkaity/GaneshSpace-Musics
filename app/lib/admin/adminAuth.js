import { NextResponse } from 'next/server';
import {
  firestoreGetDoc,
  verifyFirebaseIdToken,
} from '../music/firebaseAdmin';

export function parseCustomAttributes(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return {};
  }
}

export function isRecordAdmin(authUser, userDoc) {
  const claims = parseCustomAttributes(authUser?.customAttributes);
  if (authUser?.disabled || userDoc?.banned === true) return false;
  return Boolean(
    claims.admin === true ||
      claims.role === 'admin' ||
      userDoc?.isAdmin === true ||
      userDoc?.role === 'admin'
  );
}

/**
 * Verifies the caller's Firebase ID token and ensures they hold active Admin privileges.
 */
export async function requireAdminRequest(request) {
  try {
    const authHeader = request.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: 'Authentication token required.' },
          { status: 401 }
        ),
      };
    }

    const authUser = await verifyFirebaseIdToken(token);
    if (!authUser?.localId) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: 'Invalid or expired session token.' },
          { status: 401 }
        ),
      };
    }

    if (authUser.disabled) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: 'Your account has been suspended.' },
          { status: 403 }
        ),
      };
    }

    const uid = authUser.localId;
    const userDoc = await firestoreGetDoc(`users/${uid}`);
    if (!isRecordAdmin(authUser, userDoc)) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: 'Admin permission required.' },
          { status: 403 }
        ),
      };
    }

    return {
      uid,
      email: authUser.email || userDoc?.email || '',
      authUser,
      userDoc,
    };
  } catch (err) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: err?.message || 'Unable to verify admin authorization.' },
        { status: 401 }
      ),
    };
  }
}

import { NextResponse } from 'next/server';
import { parseCustomAttributes, requireAdminRequest } from '../../../../lib/admin/adminAuth';
import {
  deleteUserDataCompletely,
  fetchUserLibraryDetails,
  normalizeMergedUser,
} from '../../../../lib/admin/adminUsers';
import {
  firestoreGetDoc,
  firestorePatchDoc,
  getFirebaseAuthUserByUid,
  updateFirebaseAuthUser,
} from '../../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { uid } = await Promise.resolve(context.params);
    if (!uid) {
      return NextResponse.json({ success: false, error: 'User UID is required.' }, { status: 400 });
    }

    const [authUser, userDoc, library] = await Promise.all([
      getFirebaseAuthUserByUid(uid).catch(() => null),
      firestoreGetDoc(`users/${uid}`).catch(() => null),
      fetchUserLibraryDetails(uid),
    ]);

    if (!authUser && !userDoc) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      user: normalizeMergedUser(authUser, userDoc),
      library,
    });
  } catch (err) {
    console.error('[/api/admin/users/[uid] GET] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load user details.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request, context) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { uid } = await Promise.resolve(context.params);
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || '').trim();

    if (!uid || !action) {
      return NextResponse.json(
        { success: false, error: 'uid and action are required.' },
        { status: 400 }
      );
    }

    if (
      uid === check.uid &&
      (action === 'ban' || action === 'revokeAdmin')
    ) {
      return NextResponse.json(
        { success: false, error: 'You cannot ban or demote your own admin account.' },
        { status: 400 }
      );
    }

    const [authUser, existingDoc] = await Promise.all([
      getFirebaseAuthUserByUid(uid).catch(() => null),
      firestoreGetDoc(`users/${uid}`).catch(() => null),
    ]);

    if (!authUser && !existingDoc) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const docPatch = { uid, updatedAt: nowIso };
    const authPatch = {};

    if (action === 'promoteAdmin') {
      const prevClaims = parseCustomAttributes(authUser?.customAttributes);
      authPatch.customAttributes = JSON.stringify({
        ...prevClaims,
        admin: true,
        role: 'admin',
      });
      docPatch.role = 'admin';
      docPatch.isAdmin = true;
      docPatch.adminGrantedAt = nowIso;
      docPatch.adminGrantedBy = check.email || check.uid;
    } else if (action === 'revokeAdmin') {
      const prevClaims = parseCustomAttributes(authUser?.customAttributes);
      const nextClaims = { ...prevClaims };
      delete nextClaims.admin;
      nextClaims.role = 'user';
      authPatch.customAttributes = JSON.stringify(nextClaims);
      docPatch.role = 'user';
      docPatch.isAdmin = false;
    } else if (action === 'ban') {
      const reason = String(body?.reason || 'Suspended by administrator').trim().slice(0, 240);
      authPatch.disableUser = true;
      docPatch.banned = true;
      docPatch.banReason = reason;
      docPatch.bannedAt = nowIso;
      docPatch.bannedBy = check.email || check.uid;
    } else if (action === 'unban') {
      authPatch.disableUser = false;
      docPatch.banned = false;
      docPatch.banReason = '';
      docPatch.unbannedAt = nowIso;
    } else if (action === 'verifyEmail') {
      authPatch.emailVerified = true;
      docPatch.emailVerified = true;
    } else if (action === 'disable2FA') {
      docPatch.twoFactorEnabled = false;
    } else if (action === 'updateDisplayName') {
      const nextName = String(body?.displayName || '').trim().slice(0, 80);
      if (!nextName) {
        return NextResponse.json({ success: false, error: 'Display name cannot be empty.' }, { status: 400 });
      }
      authPatch.displayName = nextName;
      docPatch.displayName = nextName;
      docPatch.avatarLetter = nextName.charAt(0).toUpperCase();
    } else {
      return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
    }

    if (authUser && Object.keys(authPatch).length > 0) {
      await updateFirebaseAuthUser(uid, authPatch);
    }

    if (existingDoc?.email || authUser?.email) {
      docPatch.email = existingDoc?.email || authUser?.email || '';
    }
    await firestorePatchDoc(`users/${uid}`, docPatch);

    const [updatedAuth, updatedDoc] = await Promise.all([
      getFirebaseAuthUserByUid(uid).catch(() => null),
      firestoreGetDoc(`users/${uid}`).catch(() => null),
    ]);

    return NextResponse.json({
      success: true,
      user: normalizeMergedUser(updatedAuth, updatedDoc),
    });
  } catch (err) {
    console.error('[/api/admin/users/[uid] PATCH] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to update user.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request, context) {
  const check = await requireAdminRequest(request);
  if (check.errorResponse) return check.errorResponse;

  try {
    const { uid } = await Promise.resolve(context.params);
    if (!uid) {
      return NextResponse.json({ success: false, error: 'User UID is required.' }, { status: 400 });
    }
    if (uid === check.uid) {
      return NextResponse.json(
        { success: false, error: 'You cannot delete your own active admin account from here.' },
        { status: 400 }
      );
    }

    await deleteUserDataCompletely(uid);
    return NextResponse.json({ success: true, deletedUid: uid });
  } catch (err) {
    console.error('[/api/admin/users/[uid] DELETE] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete user account.' },
      { status: 500 }
    );
  }
}

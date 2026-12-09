import { NextResponse } from 'next/server';
import { checkAndRunScheduledPush } from '../../../lib/notifications/pushService';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const result = await checkAndRunScheduledPush();
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    console.error('[/api/notifications/heartbeat] error:', err);
    return NextResponse.json(
      { success: false, due: false, error: err?.message || 'Heartbeat failed.' },
      { status: 500 }
    );
  }
}

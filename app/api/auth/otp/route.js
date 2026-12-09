import crypto from 'crypto';
import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { firestoreGetDoc, firestorePatchDoc } from '../../../lib/music/firebaseAdmin';

export const dynamic = 'force-dynamic';

const memoryOtpFallback = new Map();

function getSmtpConfig() {
  const user = (
    process.env.ADMIN_GMAIL_EMAIL ||
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    ''
  ).trim();
  const rawPass =
    process.env.ADMIN_GMAIL_APP_PASSWORD ||
    process.env.SMTP_PASS ||
    process.env.GMAIL_APP_PASSWORD ||
    '';
  const pass = rawPass.replace(/\s+/g, '').trim();
  return { user, pass };
}

function hashOtp(email, otp) {
  return crypto
    .createHash('sha256')
    .update(`${String(email).trim().toLowerCase()}:${String(otp).trim()}`)
    .digest('hex');
}

function getEmailDocKey(email) {
  return crypto
    .createHash('sha256')
    .update(String(email).trim().toLowerCase())
    .digest('hex')
    .slice(0, 32);
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || 'send').toLowerCase();
    const email = String(body?.email || '').trim().toLowerCase();
    const purpose = String(body?.purpose || '2FA Verification').trim();

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'A valid email address is required.' },
        { status: 400 }
      );
    }

    const docKey = getEmailDocKey(email);
    const docPath = `authEmailOtps/${docKey}`;

    if (action === 'send') {
      const { user, pass } = getSmtpConfig();
      if (!user || !pass) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Admin Gmail SMTP is not configured. Set ADMIN_GMAIL_EMAIL and ADMIN_GMAIL_APP_PASSWORD in .env.local.',
          },
          { status: 503 }
        );
      }

      const otp = String(crypto.randomInt(10000000, 100000000)); // 8-digit OTP
      const otpHash = hashOtp(email, otp);
      const expiresAt = Date.now() + 10 * 60 * 1000;

      const record = {
        email,
        otpHash,
        expiresAt,
        attempts: 0,
        used: false,
        updatedAt: new Date().toISOString(),
      };

      memoryOtpFallback.set(docKey, record);
      await firestorePatchDoc(docPath, record).catch(() => {});

      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
      });

      await transporter.sendMail({
        from: `"GaneshSpace Music" <${user}>`,
        to: email,
        subject: `Your GaneshSpace Music 8-Digit Verification Code: ${otp}`,
        text: `Your GaneshSpace Music ${purpose} code is: ${otp}\n\nThis 8-digit OTP expires in 10 minutes. If you did not request this, you can safely ignore this email.`,
        html: `
          <div style="font-family: Arial, sans-serif; background:#121212; color:#ffffff; padding:28px; border-radius:12px; max-width:480px; margin:0 auto;">
            <h2 style="margin:0 0 8px; color:#1ed760;">GaneshSpace Music</h2>
            <p style="margin:0 0 18px; color:#b3b3b3; font-size:14px;">${purpose}</p>
            <div style="background:#1c1c1c; border:1px solid #2e2e2e; padding:18px; border-radius:8px; text-align:center; margin-bottom:18px;">
              <span style="font-size:28px; font-weight:800; letter-spacing:6px; color:#1ed760;">${otp}</span>
            </div>
            <p style="margin:0; color:#a3a3a3; font-size:12px;">Enter this 8-digit OTP to continue. It expires in 10 minutes.</p>
          </div>
        `,
      });

      return NextResponse.json({
        success: true,
        message: `8-digit OTP sent to ${email}`,
        expiresInSec: 600,
      });
    }

    if (action === 'verify') {
      const otpInput = String(body?.otp || '').replace(/\s+/g, '').trim();
      if (!/^\d{8}$/.test(otpInput)) {
        return NextResponse.json(
          { success: false, error: 'Please enter a valid 8-digit numeric OTP.' },
          { status: 400 }
        );
      }

      const storedDoc =
        (await firestoreGetDoc(docPath).catch(() => null)) || memoryOtpFallback.get(docKey) || null;

      if (!storedDoc || storedDoc.used) {
        return NextResponse.json(
          { success: false, error: 'No active OTP found. Please request a new code.' },
          { status: 400 }
        );
      }

      if (Date.now() > Number(storedDoc.expiresAt || 0)) {
        return NextResponse.json(
          { success: false, error: 'OTP expired. Please request a new 8-digit code.' },
          { status: 400 }
        );
      }

      const attempts = Number(storedDoc.attempts || 0);
      if (attempts >= 5) {
        return NextResponse.json(
          { success: false, error: 'Too many invalid attempts. Request a new OTP.' },
          { status: 429 }
        );
      }

      const incomingHash = hashOtp(email, otpInput);
      const expectedBuf = Buffer.from(String(storedDoc.otpHash || ''), 'utf8');
      const incomingBuf = Buffer.from(incomingHash, 'utf8');
      const isMatch =
        expectedBuf.length === incomingBuf.length && crypto.timingSafeEqual(expectedBuf, incomingBuf);

      if (!isMatch) {
        const nextAttempts = attempts + 1;
        memoryOtpFallback.set(docKey, { ...storedDoc, attempts: nextAttempts });
        await firestorePatchDoc(docPath, { attempts: nextAttempts }).catch(() => {});
        return NextResponse.json(
          { success: false, error: 'Incorrect 8-digit OTP. Please try again.' },
          { status: 400 }
        );
      }

      memoryOtpFallback.delete(docKey);
      await firestorePatchDoc(docPath, {
        used: true,
        verifiedAt: new Date().toISOString(),
      }).catch(() => {});

      return NextResponse.json({
        success: true,
        verified: true,
      });
    }

    return NextResponse.json({ success: false, error: 'Invalid OTP action.' }, { status: 400 });
  } catch (err) {
    console.error('[/api/auth/otp] error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'OTP operation failed.' },
      { status: 500 }
    );
  }
}

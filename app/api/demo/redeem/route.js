import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashDemoToken } from '@/lib/demo-access';

export async function GET(request) {
  const url = new URL(request.url);
  const token = url.searchParams.get('token') || '';
  if (token.length < 32 || token.length > 200) return NextResponse.redirect(new URL('/login?demo=invalid', request.url));

  try {
    const db = await getDb();
    const tokenHash = hashDemoToken(token);
    const now = new Date();
    const record = await db.collection('demoAccessTokens').findOneAndUpdate(
      { tokenHash, usedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now, redeemedAt: now } },
      { returnDocument: 'before' },
    );
    const access = record && record.value !== undefined ? record.value : record;
    if (!access) return NextResponse.redirect(new URL('/login?demo=expired', request.url));

    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is not configured');
    const session = jwt.sign({
      userId: access.userId,
      agencyId: access.agencyId,
      role: access.role || 'manager',
      demo: true,
      demoExpiresAt: access.demoExpiresAt,
    }, secret, { expiresIn: '7d' });

    const response = NextResponse.redirect(new URL('/dashboard', request.url));
    response.cookies.set({
      name: 'safaros_session',
      value: session,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: Math.max(0, Math.floor((new Date(access.demoExpiresAt).getTime() - Date.now()) / 1000)),
    });
    return response;
  } catch (error) {
    console.error('[safaros] demo redemption failed:', error.message);
    return NextResponse.redirect(new URL('/login?demo=unavailable', request.url));
  }
}

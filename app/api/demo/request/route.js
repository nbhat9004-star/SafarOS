import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { createIsolatedDemoWorkspace } from '@/lib/demo-access';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  return forwarded.split(',')[0].trim() || request.headers.get('x-real-ip') || '';
}

const corsHeaders = () => ({
  'Access-Control-Allow-Origin': process.env.DEMO_LANDING_ORIGIN || '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Vary': 'Origin',
});

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    if (body.website) return NextResponse.json({ ok: true }, { headers: corsHeaders() });
    const email = String(body.email || '').trim().toLowerCase();
    const name = String(body.name || '').trim().slice(0, 120);
    const agencyName = String(body.agencyName || name || 'SafarOS Demo Agency').trim().slice(0, 120);
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: 'Please enter a valid business email.' }, { status: 400, headers: corsHeaders() });

    const db = await getDb();
    const ip = clientIp(request);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    if (ip) {
      const count = await db.collection('demoRequests').countDocuments({ ip, createdAt: { $gte: since } });
      if (count >= 5) return NextResponse.json({ error: 'Too many demo requests from this connection. Please try again tomorrow.' }, { status: 429, headers: corsHeaders() });
    }

    await db.collection('demoRequests').createIndex({ requestRef: 1 }, { unique: true, name: 'demo_request_ref_unique' });
    await db.collection('demoRequests').createIndex({ createdAt: 1 }, { name: 'demo_request_created' });
    const requestRef = crypto.randomBytes(6).toString('hex').toUpperCase();
    const workspace = await createIsolatedDemoWorkspace(db, { name: agencyName, email, ip });
    const now = new Date().toISOString();
    await db.collection('demoRequests').insertOne({
      id: crypto.randomUUID(),
      requestRef,
      name,
      agencyName,
      email,
      ip,
      agencyId: workspace.agencyId,
      userId: workspace.userId,
      demoExpiresAt: workspace.expiresAt,
      status: 'awaiting_whatsapp',
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      ok: true,
      requestRef,
      whatsappText: [
        'Hello SafarOS team, please activate my instant demo.',
        `Demo reference: SAFAROS-DEMO-${requestRef}`,
        `Name: ${name || 'Not provided'}`,
        `Business: ${agencyName}`,
        `Email: ${email}`,
      ].join('\n'),
    }, { status: 201, headers: corsHeaders() });
  } catch (error) {
    console.error('[safaros] demo request failed:', error.message);
    return NextResponse.json({ error: 'We could not prepare your demo right now. Please try again shortly.' }, { status: 500, headers: corsHeaders() });
  }
}

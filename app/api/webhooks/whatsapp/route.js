import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashDemoToken } from '@/lib/demo-access';

export const runtime = 'nodejs';

function validSignature(rawBody, signature) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function sendWhatsAppText(phoneNumberId, recipient, message) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!accessToken || !phoneNumberId) throw new Error('WhatsApp Cloud API is not configured.');
  const response = await fetch(`https://graph.facebook.com/v23.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'text',
      text: { preview_url: false, body: message },
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`WhatsApp send failed (${response.status}): ${detail.slice(0, 300)}`);
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  if (mode === 'subscribe' && process.env.WHATSAPP_VERIFY_TOKEN && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge || '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request) {
  const rawBody = await request.text();
  if (!validSignature(rawBody, request.headers.get('x-hub-signature-256'))) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  try {
    const payload = JSON.parse(rawBody);
    const messages = (payload.entry || []).flatMap((entry) =>
      (entry.changes || []).flatMap((change) => change.value?.messages || []),
    );
    const db = await getDb();

    for (const message of messages) {
      if (message.type !== 'text' || !message.from) continue;
      const text = String(message.text?.body || '');
      const match = text.match(/SAFAROS-DEMO-([A-F0-9]{12})/i);
      if (!match) continue;

      const requestRef = match[1].toUpperCase();
      const demoRequest = await db.collection('demoRequests').findOne({ requestRef, status: 'awaiting_whatsapp' });
      if (!demoRequest) continue;
      const now = new Date();
      if (new Date(demoRequest.demoExpiresAt).getTime() <= now.getTime()) continue;

      const rawToken = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);
      await db.collection('demoAccessTokens').createIndex({ tokenHash: 1 }, { unique: true, name: 'demo_token_hash_unique' });
      await db.collection('demoAccessTokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'demo_token_ttl' });
      await db.collection('demoAccessTokens').insertOne({
        tokenHash: hashDemoToken(rawToken),
        requestRef,
        agencyId: demoRequest.agencyId,
        userId: demoRequest.userId,
        role: 'manager',
        demoExpiresAt: demoRequest.demoExpiresAt,
        expiresAt,
        usedAt: null,
        createdAt: now,
      });

      const baseUrl = (process.env.DEMO_APP_BASE_URL || process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_BASE_URL || '').replace(/\/$/, '');
      if (!baseUrl) throw new Error('DEMO_APP_BASE_URL is not configured.');
      const link = `${baseUrl}/api/demo/redeem?token=${encodeURIComponent(rawToken)}`;
      await sendWhatsAppText(
        process.env.WHATSAPP_PHONE_NUMBER_ID,
        message.from,
        `Welcome to SafarOS! Your interactive demo is ready.\n\nOpen your secure demo link (valid for 15 minutes):\n${link}\n\nNo username or password is needed. Your demo workspace is separate from live businesses and expires after 7 days.\n\nHappy exploring! — Team SafarOS`,
      );
      await db.collection('demoRequests').updateOne(
        { _id: demoRequest._id, status: 'awaiting_whatsapp' },
        { $set: { status: 'link_sent', whatsappPhone: message.from, linkSentAt: now.toISOString(), updatedAt: now.toISOString() } },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[safaros] WhatsApp demo webhook failed:', error.message);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

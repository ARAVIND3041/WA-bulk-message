import { NextResponse } from 'next/server';
import { verifyWebhook } from '@/lib/whatsapp';

// GET — Webhook verification (Meta sends a GET request to verify)
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const result = verifyWebhook(mode, token, challenge);

  if (result.valid) {
    return new Response(challenge, { status: 200 });
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

// POST — Receive webhook notifications from WhatsApp
export async function POST(request) {
  try {
    const body = await request.json();
    
    // We log the webhook payload but don't perform database updates 
    // since the app runs fully on frontend localStorage.
    console.log("Received Webhook Payload: ", JSON.stringify(body, null, 2));

    return NextResponse.json({ status: 'ok' });
  } catch (error) {
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}


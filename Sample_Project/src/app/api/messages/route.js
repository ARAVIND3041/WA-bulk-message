import { NextResponse } from 'next/server';
import { sendTextMessage, sendTemplateMessage, sendImageMessage } from '@/lib/whatsapp';

// POST — Send a message
export async function POST(request) {
  try {
    const { templateId, contactId, phone, message, campaignName, imageUrl } = await request.json();

    if (!phone) {
      return NextResponse.json(
        { error: 'Phone is required' },
        { status: 400 }
      );
    }

    // Try to send via WhatsApp API
    let result;
    
    if (!message && !imageUrl) {
      return NextResponse.json(
        { error: 'Message or image is required' },
        { status: 400 }
      );
    }
    
    // The "templates" in this app are locally generated rich text formats, NOT Meta API Templates.
    // So we try sending them as standard text messages or image messages.
    if (imageUrl) {
      result = await sendImageMessage(phone, imageUrl, message || '');
    } else {
      result = await sendTextMessage(phone, message);
    }
    
    // DEMO FALLBACK: Error 131047 means "Reaching the user is not supported. Use a template message."
    // This happens constantly with testing tokens when the user hasn't messaged within 24h.
    if (!result.success && result.errorData && result.errorData.code === 131047) {
      console.log(`[DEMO FALLBACK] Text message to ${phone} failed due to 24h window. Sending 'hello_world' template instead.`);
      result = await sendTemplateMessage(phone, 'hello_world');
    }

    // Logging is handled by the frontend via localStorage
    console.log(`Message to ${phone}: ${result.success ? 'SENT' : 'FAILED'}`);

    if (result.success) {
      return NextResponse.json({
        success: true,
        messageId: result.messageId,
      });
    } else {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 400 }
      );
    }
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to send message' },
      { status: 500 }
    );
  }
}

// GET — Get message logs
export async function GET(request) {
  try {
    // Backend DB has been disabled. The frontend handles message logs via localStorage.
    return NextResponse.json([]);
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch message logs' },
      { status: 500 }
    );
  }
}

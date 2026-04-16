const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';
const PHONE_ID = process.env.WHATSAPP_PHONE_ID;
const API_TOKEN = process.env.WHATSAPP_API_TOKEN;

/**
 * Send a text message via WhatsApp Business API
 */
export async function sendTextMessage(phone, message) {
  const url = `${WHATSAPP_API_URL}/${PHONE_ID}/messages`;
  
  try {
    let cleanPhone = phone.replace(/\D/g, ''); // Ensure pure numeric phone number
    if (cleanPhone.length === 10) cleanPhone = '91' + cleanPhone; // Auto add country code
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanPhone,
        type: 'text',
        text: { body: message },
      }),
    });

    const data = await response.json();
    console.log("[WhatsApp API] Text Message Response:", JSON.stringify(data, null, 2));

    if (!response.ok) {
      return {
        success: false,
        error: data.error?.message || 'Failed to send message',
        errorData: data.error,
        messageId: null,
      };
    }

    return {
      success: true,
      error: null,
      messageId: data.messages?.[0]?.id || null,
    };
  } catch (error) {
    console.error("[WhatsApp API] Exception:", error);
    return {
      success: false,
      error: error.message,
      messageId: null,
    };
  }
}

/**
 * Send a template message via WhatsApp Business API
 */
export async function sendTemplateMessage(phone, templateName = 'hello_world', languageCode = 'en_US') {
  const url = `${WHATSAPP_API_URL}/${PHONE_ID}/messages`;
  
  try {
    let cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length === 10) cleanPhone = '91' + cleanPhone; // Auto add country code
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanPhone,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: languageCode
          }
        }
      }),
    });

    const data = await response.json();
    console.log("[WhatsApp API] Template Message Response:", JSON.stringify(data, null, 2));

    if (!response.ok) {
      return {
        success: false,
        error: data.error?.message || 'Failed to send template',
        errorData: data.error,
        messageId: null,
      };
    }

    return {
      success: true,
      error: null,
      messageId: data.messages?.[0]?.id || null,
    };
  } catch (error) {
    console.error("[WhatsApp API] Exception:", error);
    return {
      success: false,
      error: error.message,
      messageId: null,
    };
  }
}

/**
 * Send an image message with optional caption via WhatsApp Business API
 */
export async function sendImageMessage(phone, imageUrl, caption = '') {
  const url = `${WHATSAPP_API_URL}/${PHONE_ID}/messages`;
  const uploadUrl = `${WHATSAPP_API_URL}/${PHONE_ID}/media`;

  try {
    let cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length === 10) cleanPhone = '91' + cleanPhone; // Auto add country code

    let imagePayload = { link: imageUrl };

    // If it's a base64 data URI, we must upload it to Meta first
    if (imageUrl.startsWith('data:image')) {
      const mimeMatches = imageUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (mimeMatches && mimeMatches.length === 3) {
        const mimeType = mimeMatches[1];
        const base64Data = mimeMatches[2];
        const buffer = Buffer.from(base64Data, 'base64');
        const blob = new Blob([buffer], { type: mimeType });

        const formData = new FormData();
        formData.append('file', blob, mimeType === 'image/png' ? 'image.png' : 'image.jpg');
        formData.append('type', mimeType);
        formData.append('messaging_product', 'whatsapp');

        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${API_TOKEN}`,
            // Do not set Content-Type, fetch will set it correctly with the boundary for FormData
          },
          body: formData,
        });

        const uploadData = await uploadRes.json();
        if (uploadData.id) {
          imagePayload = { id: uploadData.id };
        } else {
          throw new Error('Failed to upload image to Meta: ' + JSON.stringify(uploadData));
        }
      }
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanPhone,
        type: 'image',
        image: {
          ...imagePayload,
          caption: caption,
        },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: data.error?.message || 'Failed to send image',
        messageId: null,
      };
    }

    return {
      success: true,
      error: null,
      messageId: data.messages?.[0]?.id || null,
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      messageId: null,
    };
  }
}

/**
 * Verify webhook (used during Meta webhook setup)
 */
export function verifyWebhook(mode, token, challenge) {
  const VERIFY_TOKEN = process.env.WHATSAPP_WEBHOOK_TOKEN;

  if (mode === 'subscribe' && token === VERIFY_TOKEN) {
    return { valid: true, challenge };
  }
  return { valid: false };
}

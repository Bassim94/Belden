/**
 * Minimal shape of a Meta WhatsApp Cloud API webhook POST body — only the fields this intake
 * pipeline reads. See https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks for the
 * full schema; everything else (status callbacks, non-text message types) is ignored for now.
 */
export interface WhatsappWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
        messages?: Array<{
          from?: string;
          id?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
        }>;
      };
    }>;
  }>;
}

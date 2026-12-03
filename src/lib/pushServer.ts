import { createRequire } from 'module';

// web-push is a CommonJS package with no ESM default export — load it
// through createRequire (and keep it external in next.config.ts).
const webpush = createRequire(import.meta.url)('web-push') as typeof import('web-push');

// Server-side Web Push sending (VAPID). Used only by the push-dispatch
// API route. Dead endpoints (404/410 from the push service) are
// reported back so the caller can delete those subscription rows.

let configured = false;

export function configureWebPush(): boolean {
  if (configured) return true;
  const publicKey = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:mrfaisal795@gmail.com';
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return true;
}

export interface PushSubscriptionRow {
  id: number;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushSendResult {
  sent: number;
  deadSubscriptionIds: number[];
  failed: number;
}

export async function sendPushToSubscriptions(
  rows: PushSubscriptionRow[],
  payload: { title: string; body: string; url?: string; tag?: string }
): Promise<PushSendResult> {
  const result: PushSendResult = { sent: 0, deadSubscriptionIds: [], failed: 0 };
  if (!rows.length) return result;
  if (!configureWebPush()) throw new Error('VAPID keys are not configured on the server.');
  const body = JSON.stringify(payload);
  await Promise.all(rows.map(async (row) => {
    try {
      await webpush.sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        body,
        { TTL: 60 * 60 * 24 }
      );
      result.sent++;
    } catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        result.deadSubscriptionIds.push(row.id);
      } else {
        result.failed++;
      }
    }
  }));
  return result;
}

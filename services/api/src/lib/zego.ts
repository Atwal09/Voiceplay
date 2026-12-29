import crypto from 'node:crypto';

/**
 * ZEGO Token04 (server-side). Follows ZEGO's published token04 layout:
 *  version(1) + zero(1) + app_id(4, BE) + expire(4, BE) + nonce_len(1) + nonce
 *  + payload_len(2, BE) + payload(base64) + sig_len(2, BE) + signature(base64)
 * signature = HMAC-SHA256(server_secret, app_id + nonce + payload + expire)
 *
 * Only used when ZEGO_APP_ID / ZEGO_SERVER_SECRET are configured; otherwise the app
 * falls back to browser WebRTC mesh voice.
 */
export function generateZegoToken04(appId: number, serverSecret: string, userId: string, expireSeconds = 3600): string {
  const expire = Math.floor(Date.now() / 1000) + expireSeconds;
  const nonce = crypto.randomBytes(12).toString('hex'); // 24 chars
  const payload = Buffer.from(
    JSON.stringify({ user_id: userId, effective_time: expireSeconds, privilege: { 1: 1, 2: 1 } }),
    'utf8',
  ).toString('base64');
  const signature = crypto.createHmac('sha256', serverSecret).update(`${appId}${nonce}${payload}${expire}`).digest('base64');

  const parts: Buffer[] = [];
  const u32 = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(n >>> 0, 0);
    return b;
  };
  const u16 = (n: number) => {
    const b = Buffer.alloc(2);
    b.writeUInt16BE(n, 0);
    return b;
  };
  parts.push(Buffer.from([0x04, 0x00]));
  parts.push(u32(appId));
  parts.push(u32(expire));
  parts.push(Buffer.from([Buffer.byteLength(nonce)]));
  parts.push(Buffer.from(nonce, 'utf8'));
  parts.push(u16(Buffer.byteLength(payload)));
  parts.push(Buffer.from(payload, 'utf8'));
  parts.push(u16(Buffer.byteLength(signature)));
  parts.push(Buffer.from(signature, 'utf8'));
  return Buffer.concat(parts).toString('base64');
}

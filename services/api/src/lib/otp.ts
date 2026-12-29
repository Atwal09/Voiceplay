import { config } from '../config.js';
import { many, one } from '../db/index.js';
import { ApiError } from './http.js';
import { hmac, randomCode } from './events.js';

const OTP_TTL_SECONDS = 300;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const HOURLY_LIMIT = 5;

export interface IssuedOtp {
  expiresIn: number;
  resendAfter: number;
  devCode?: string;
}

/**
 * Create and deliver a one-time code. Rate limits: one per minute and five per hour per destination.
 */
export async function issueOtp(destination: string, channel: 'sms' | 'email', purpose: string): Promise<IssuedOtp> {
  const recent = await many<{ created_at: string }>(
    'select created_at from otps where destination = $1 and created_at > now() - interval \'1 hour\' order by created_at desc',
    [destination],
  );
  if (recent.length >= HOURLY_LIMIT) throw ApiError.tooMany('Too many codes requested. Please try again later.', 'otp_hourly_limit', 3600);

  if (recent[0]) {
    const age = (Date.now() - new Date(recent[0].created_at).getTime()) / 1000;
    if (age < RESEND_COOLDOWN_SECONDS) {
      throw ApiError.tooMany('Please wait before requesting another code', 'otp_cooldown', Math.ceil(RESEND_COOLDOWN_SECONDS - age));
    }
  }

  const code = config.isProd ? randomCode(6) : config.otpDevCode;
  await one(
    `insert into otps (id, destination, channel, purpose, code_hash, expires_at)
     values (gen_random_uuid(), $1, $2, $3, $4, now() + ($5 || ' seconds')::interval)`,
    [destination, channel, purpose, hmac(config.jwt.accessSecret, `${destination}:${purpose}:${code}`), OTP_TTL_SECONDS],
  );

  await deliverCode(destination, channel, code, purpose);
  return { expiresIn: OTP_TTL_SECONDS, resendAfter: RESEND_COOLDOWN_SECONDS, devCode: config.isProd ? undefined : code };
}

export async function verifyOtp(destination: string, channel: 'sms' | 'email', code: string, purpose: string): Promise<void> {
  const row = await many<{
    id: string;
    code_hash: string;
    attempts: number;
    expires_at: string;
  }>(
    `select id, code_hash, attempts, expires_at from otps
     where destination = $1 and channel = $2 and purpose = $3 and consumed_at is null
     order by created_at desc limit 1`,
    [destination, channel, purpose],
  );
  const otp = row[0];
  if (!otp) throw ApiError.unauthorized('Code is invalid or has expired', 'otp_invalid');
  if (new Date(otp.expires_at) < new Date()) throw ApiError.unauthorized('Code has expired, request a new one', 'otp_expired');
  if (otp.attempts >= MAX_ATTEMPTS) throw ApiError.unauthorized('Too many attempts, request a new code', 'otp_too_many_attempts');

  const expected = hmac(config.jwt.accessSecret, `${destination}:${purpose}:${code}`);
  if (expected !== otp.code_hash) {
    await one('update otps set attempts = attempts + 1 where id = $1', [otp.id]);
    throw ApiError.unauthorized('Incorrect code', 'otp_invalid');
  }
  await one('update otps set consumed_at = now() where id = $1', [otp.id]);
}

async function deliverCode(destination: string, channel: 'sms' | 'email', code: string, purpose: string) {
  const subject = purpose === 'reset' ? 'Reset your VoicePlay password' : 'Your VoicePlay verification code';
  if (channel === 'email') {
    if (config.mail.provider === 'smtp' && config.mail.smtpUrl) {
      const nodemailer = (await import('nodemailer')).default;
      const transporter = nodemailer.createTransport(config.mail.smtpUrl);
      await transporter.sendMail({
        from: config.mail.from,
        to: destination,
        subject,
        text: `Your VoicePlay verification code is ${code}. It expires in 5 minutes. If you did not request this, you can ignore this email.`,
      });
      return;
    }
  } else {
    if (config.sms.provider === 'twilio' && config.sms.twilioSid) {
      const auth = Buffer.from(`${config.sms.twilioSid}:${config.sms.twilioToken}`).toString('base64');
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.sms.twilioSid}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ To: destination, From: config.sms.twilioFrom, Body: `Your VoicePlay code is ${code}. It expires in 5 minutes.` }),
      });
      if (!res.ok) console.error('[otp] sms provider error', res.status, await res.text());
      return;
    }
  }
  if (!config.isProd) {
    console.log(`\n[otp] ${channel.toUpperCase()} code for ${destination} (${purpose}): ${code}\n`);
  } else {
    console.warn(`[otp] no ${channel} provider configured – code for ${destination} was not delivered`);
  }
}

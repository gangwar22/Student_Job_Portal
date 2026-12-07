import crypto from 'crypto';
import { Otp } from '../models/Otp.js';

const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
const OTP_EXPIRY_MINUTES = 5;
const MAX_OTP_ATTEMPTS = 5;

export function isValidIndianPhone(phone) {
  return INDIAN_PHONE_REGEX.test(String(phone || '').trim());
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 999999));
}

function hasTwilioCreds() {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const sender =
    process.env.TWILIO_VERIFY_SERVICE_SID?.trim() || process.env.TWILIO_PHONE_NUMBER?.trim();
  return Boolean(sid && token && sender);
}

function resolveOtpMode() {
  const configured = (process.env.OTP_PROVIDER || '').toLowerCase().trim();
  if (configured === 'demo' || configured === 'free' || configured === 'mock') {
    return 'demo';
  }
  if (configured === 'twilio') {
    return hasTwilioCreds() ? 'twilio' : 'demo';
  }
  return hasTwilioCreds() ? 'twilio' : 'demo';
}

function getTwilioAuthHeader() {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!sid || !token) {
    throw new Error('TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN must be set in server/.env.');
  }
  return {
    sid,
    auth: Buffer.from(`${sid}:${token}`).toString('base64'),
  };
}

/**
 * Send OTP via Twilio Verify v2 API.
 */
async function sendViaTwilioVerify(phone) {
  const verifySid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  const { auth } = getTwilioAuthHeader();

  const body = new URLSearchParams({
    To: `+91${phone}`,
    Channel: 'sms',
  });

  const resp = await fetch(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifySid)}/Verifications`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    }
  );

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.message || `Twilio Verify send failed (${resp.status}).`);
  }
  return data;
}

/**
 * Verify OTP code via Twilio Verify v2 API.
 */
async function checkViaTwilioVerify(phone, code) {
  const verifySid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  const { auth } = getTwilioAuthHeader();

  const body = new URLSearchParams({
    To: `+91${phone}`,
    Code: String(code).trim(),
  });

  const resp = await fetch(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifySid)}/VerificationCheck`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    }
  );

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.message || 'Twilio OTP verification failed.');
  }
  if (data.status !== 'approved') {
    throw new Error('Incorrect or expired OTP. Please try again.');
  }
  return true;
}

/**
 * Send OTP via Twilio Programmable SMS API (uses TWILIO_PHONE_NUMBER + MongoDB Otp).
 */
async function sendViaTwilioSms(phone, code) {
  const from = process.env.TWILIO_PHONE_NUMBER?.trim();
  if (!from) {
    throw new Error(
      'Set either TWILIO_VERIFY_SERVICE_SID or TWILIO_PHONE_NUMBER in server/.env.'
    );
  }
  const { sid, auth } = getTwilioAuthHeader();

  const body = new URLSearchParams({
    To: `+91${phone}`,
    From: from,
    Body: `Your Rozgar verification code is ${code}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`,
  });

  const resp = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    }
  );

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.message || `Twilio SMS failed (${resp.status}).`);
  }
}

/**
 * Generate and dispatch an OTP via Twilio (when configured) or built-in Demo OTP mode.
 */
export async function sendOtp(phone) {
  const mode = resolveOtpMode();

  if (mode === 'twilio' && process.env.TWILIO_VERIFY_SERVICE_SID?.trim()) {
    await sendViaTwilioVerify(phone);
    return {
      provider: 'twilio_verify',
      message: `OTP sent via SMS to +91 ${phone}.`,
    };
  }

  const code = generateSixDigitOtp();
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await Otp.deleteMany({ phone });
  await Otp.create({ phone, code, expiresAt, attempts: 0 });

  if (mode === 'twilio') {
    await sendViaTwilioSms(phone, code);
    return {
      provider: 'twilio_sms',
      message: `OTP sent via SMS to +91 ${phone}.`,
    };
  }

  console.log(`[OTP-DEMO] Phone: +91${phone} | Code: ${code} (expires in ${OTP_EXPIRY_MINUTES}m)`);
  return {
    provider: 'demo',
    message: `Demo OTP generated for +91 ${phone}.`,
    devOtp: code,
  };
}

/**
 * Verify the 6-digit OTP via Twilio Verify or MongoDB Otp collection.
 */
export async function verifyOtp(phone, { code }) {
  if (!code || !/^\d{6}$/.test(String(code).trim())) {
    throw new Error('Please enter a valid 6-digit OTP.');
  }

  const mode = resolveOtpMode();
  if (mode === 'twilio' && process.env.TWILIO_VERIFY_SERVICE_SID?.trim()) {
    return checkViaTwilioVerify(phone, code);
  }

  const record = await Otp.findOne({ phone }).sort({ createdAt: -1 });
  if (!record) {
    throw new Error('OTP expired or not requested. Please request a new OTP.');
  }

  if (record.expiresAt < new Date()) {
    await Otp.deleteOne({ _id: record._id });
    throw new Error('OTP has expired. Please request a new OTP.');
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await Otp.deleteOne({ _id: record._id });
    throw new Error('Too many failed attempts. Please request a new OTP.');
  }

  if (record.code !== String(code).trim()) {
    record.attempts += 1;
    await record.save();
    throw new Error('Incorrect OTP. Please try again.');
  }

  await Otp.deleteMany({ phone });
  return true;
}

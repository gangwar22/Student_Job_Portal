import express from 'express';
import { User } from '../models/User.js';
import {
  authenticate,
  signAuthToken,
  signSignupToken,
  verifySignupToken,
} from '../middleware/auth.js';
import { isValidIndianPhone, sendOtp, verifyOtp } from '../services/otpService.js';

const router = express.Router();

function serializeUser(user) {
  return {
    id: user._id.toString(),
    phone: user.phone,
    name: user.name,
    role: user.role,
    averageRating: user.averageRating,
    ratingCount: user.ratingCount,
  };
}

/**
 * POST /api/auth/send-otp
 * Request an OTP for a 10-digit Indian mobile number.
 */
router.post('/send-otp', async (req, res, next) => {
  try {
    const phone = String(req.body.phone || '').trim();
    if (!isValidIndianPhone(phone)) {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit Indian mobile number starting with 6-9.',
      });
    }

    const result = await sendOtp(phone);
    res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    if (err.message?.includes('TWILIO') || err.message?.includes('Twilio')) {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});

/**
 * POST /api/auth/verify-otp
 * Verify OTP. Returning users receive a session JWT immediately.
 * New users receive a short-lived signupToken to pick role and name.
 */
router.post('/verify-otp', async (req, res, next) => {
  try {
    const phone = String(req.body.phone || '').trim();
    if (!isValidIndianPhone(phone)) {
      return res.status(400).json({ error: 'Invalid 10-digit Indian mobile number.' });
    }

    await verifyOtp(phone, {
      code: req.body.otp,
    });

    const existingUser = await User.findOne({ phone });
    if (existingUser) {
      const token = signAuthToken(existingUser);
      return res.json({
        isNewUser: false,
        token,
        user: serializeUser(existingUser),
      });
    }

    const signupToken = signSignupToken(phone);
    return res.json({
      isNewUser: true,
      signupToken,
      phone,
    });
  } catch (err) {
    if (
      err.message?.includes('OTP') ||
      err.message?.includes('Twilio') ||
      err.message?.includes('Firebase') ||
      err.message?.includes('attempts') ||
      err.message?.includes('Incorrect')
    ) {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});

/**
 * POST /api/auth/complete-signup
 * Finalize registration for a verified phone number with role (worker/recruiter) and name.
 */
router.post('/complete-signup', async (req, res, next) => {
  try {
    const { signupToken, role, name } = req.body;
    if (!signupToken) {
      return res.status(400).json({ error: 'Verification token is required.' });
    }

    let phone;
    try {
      phone = verifySignupToken(signupToken);
    } catch {
      return res.status(401).json({ error: 'Signup session expired. Please verify OTP again.' });
    }

    if (!['worker', 'recruiter'].includes(role)) {
      return res.status(400).json({ error: 'Role must be either worker or recruiter.' });
    }

    const cleanName = String(name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    }

    const existing = await User.findOne({ phone });
    if (existing) {
      return res.status(409).json({
        error: 'An account already exists for this phone number.',
      });
    }

    const user = await User.create({
      phone,
      name: cleanName,
      role,
    });

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 * Get the currently authenticated user's profile.
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    res.json({ user: serializeUser(user) });
  } catch (err) {
    next(err);
  }
});

export default router;

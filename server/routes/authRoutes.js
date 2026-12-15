import express from 'express';
import multer from 'multer';
import { User } from '../models/User.js';
import {
  authenticate,
  requireRole,
  signAuthToken,
  signSignupToken,
  verifySignupToken,
} from '../middleware/auth.js';
import { isValidIndianPhone, sendOtp, verifyOtp } from '../services/otpService.js';
import { indexProfileChunk } from '../services/ragService.js';

const router = express.Router();
const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).single('resume');

const PROFILE_LINK_FIELDS = {
  linkedinUrl: 'LinkedIn',
  githubUrl: 'GitHub',
  portfolioUrl: 'Portfolio',
};

const SAMPLE_WORKER_PROFILE = {
  skills: ['Cook', 'Helper'],
  experience: 'Fresher',
  preferredArea: 'Indiranagar, Bengaluru',
  availability: 'Full-time',
  languages: ['Hindi', 'English'],
  bio: 'Sample profile details — replace these with your own information.',
  profileIsSample: true,
};

function validateProfileUrl(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (clean.length > 500) return null;

  try {
    const url = new URL(clean);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
  } catch {
    return null;
  }
  return clean;
}

function handleResumeUpload(req, res, next) {
  resumeUpload(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Resume PDF must be 5 MB or smaller.'
        : err.message || 'Resume upload failed.';
    return res.status(400).json({ error: message });
  });
}

function computeProfileCompletion(user) {
  let score = 20; // name + phone + role
  if (user.skills?.length > 0) score += 20;
  if (user.experience) score += 15;
  if (user.preferredArea) score += 15;
  if (user.availability) score += 10;
  if (user.languages?.length > 0) score += 10;
  if (user.bio) score += 10;
  return Math.min(100, score);
}

export function serializeUser(user) {
  return {
    id: user._id.toString(),
    phone: user.phone,
    name: user.name,
    role: user.role,
    skills: user.skills || [],
    profileIsSample: Boolean(user.profileIsSample),
    ...(user.role === 'worker'
      ? {
          linkedinUrl: user.linkedinUrl || '',
          githubUrl: user.githubUrl || '',
          portfolioUrl: user.portfolioUrl || '',
          hasResumeFile: Boolean(user.resumeFile?.originalName),
          resumeFileName: user.resumeFile?.originalName || '',
        }
      : {}),
    experience: user.experience || '',
    preferredArea: user.preferredArea || '',
    availability: user.availability || '',
    languages: user.languages || [],
    bio: user.bio || '',
    profileCompletion: computeProfileCompletion(user),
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
      ...(role === 'worker' ? SAMPLE_WORKER_PROFILE : {}),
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

/**
 * PUT /api/auth/profile
 * Update the logged-in user's profile and worker links.
 */
router.put('/profile', authenticate, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const hasProfileLinks = Object.keys(PROFILE_LINK_FIELDS).some(
      (field) => req.body[field] !== undefined
    );
    if (hasProfileLinks && user.role !== 'worker') {
      return res.status(403).json({ error: 'Only workers can update worker profile links.' });
    }

    for (const [field, label] of Object.entries(PROFILE_LINK_FIELDS)) {
      if (req.body[field] === undefined) continue;
      const clean = validateProfileUrl(req.body[field]);
      if (clean === null) {
        return res.status(400).json({
          error: `${label} must be a valid HTTP or HTTPS URL (maximum 500 characters).`,
        });
      }
      user[field] = clean;
    }

    if (req.body.name !== undefined) {
      const cleanName = String(req.body.name).trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      }
      user.name = cleanName;
    }

    if (Array.isArray(req.body.skills)) {
      user.skills = req.body.skills
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 15);
    }
    if (req.body.experience !== undefined) {
      user.experience = String(req.body.experience).trim().slice(0, 60);
    }
    if (req.body.preferredArea !== undefined) {
      user.preferredArea = String(req.body.preferredArea).trim().slice(0, 120);
    }
    if (req.body.availability !== undefined) {
      user.availability = String(req.body.availability).trim().slice(0, 60);
    }
    if (Array.isArray(req.body.languages)) {
      user.languages = req.body.languages
        .map((l) => String(l).trim())
        .filter(Boolean)
        .slice(0, 10);
    }
    if (req.body.bio !== undefined) {
      user.bio = String(req.body.bio).trim().slice(0, 300);
    }
    if (
      user.role === 'worker' &&
      req.body.confirmRealProfile === true &&
      ['skills', 'experience', 'preferredArea', 'availability', 'languages', 'bio'].every(
        (field) => req.body[field] !== undefined
      )
    ) {
      user.profileIsSample = false;
    }

    await user.save();

    if (user.role === 'worker') {
      try {
        await indexProfileChunk(user._id);
      } catch (ragErr) {
        console.warn('[RAG] Profile chunk indexing skipped:', ragErr.message);
      }
    }

    res.json({ user: serializeUser(user) });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/profile/resume',
  authenticate,
  requireRole('worker'),
  handleResumeUpload,
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Choose a PDF resume to upload.' });
      }
      if (
        req.file.mimetype !== 'application/pdf' ||
        req.file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
      ) {
        return res.status(400).json({ error: 'Resume must be a valid PDF file.' });
      }

      const user = await User.findById(req.user.userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found.' });
      }

      const originalName = req.file.originalname
        .replace(/[\\/\0-\x1f\x7f]/g, '')
        .slice(0, 255);
      user.resumeFile = {
        originalName: originalName || 'resume.pdf',
        contentType: 'application/pdf',
        data: req.file.buffer,
      };
      await user.save();

      res.json({
        hasResumeFile: true,
        resumeFileName: user.resumeFile.originalName,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/profile/resume', authenticate, requireRole('worker'), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    user.resumeFile = undefined;
    await user.save();
    res.json({ hasResumeFile: false, resumeFileName: '' });
  } catch (err) {
    next(err);
  }
});

export default router;

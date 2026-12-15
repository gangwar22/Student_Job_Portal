import express from 'express';
import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { Rating } from '../models/Rating.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { indexApplicationChunk } from '../services/ragService.js';

const router = express.Router();

/**
 * POST /api/applications
 * Worker applies to an open job in one tap (no cover letter).
 */
router.post('/', authenticate, requireRole('worker'), async (req, res, next) => {
  try {
    const { jobId } = req.body;
    if (!mongoose.isValidObjectId(jobId)) {
      return res.status(400).json({ error: 'Valid jobId is required.' });
    }

    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (job.status !== 'open') {
      return res.status(400).json({ error: 'This job is no longer accepting applications.' });
    }

    const existing = await Application.findOne({ job: jobId, worker: req.user.userId });
    if (existing) {
      return res.status(409).json({ error: 'You have already applied to this job.' });
    }

    const application = await Application.create({
      job: jobId,
      worker: req.user.userId,
      status: 'applied',
    });

    try {
      await indexApplicationChunk(application._id);
    } catch (ragErr) {
      console.warn('[RAG] Failed to index application chunk:', ragErr.message);
    }

    res.status(201).json({ application });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'You have already applied to this job.' });
    }
    next(err);
  }
});

/**
 * GET /api/applications/my
 * Worker views all their applications and statuses.
 */
router.get('/my', authenticate, requireRole('worker'), async (req, res, next) => {
  try {
    const applications = await Application.find({ worker: req.user.userId })
      .sort({ updatedAt: -1 })
      .populate({
        path: 'job',
        populate: { path: 'recruiter', select: 'name averageRating ratingCount' },
      })
      .lean();

    const jobIds = applications.map((a) => a.job?._id).filter(Boolean);
    const myRatings = await Rating.find({
      job: { $in: jobIds },
      fromUser: req.user.userId,
    }).lean();
    const ratedJobIds = new Set(myRatings.map((r) => r.job.toString()));

    const result = applications.map((app) => ({
      ...app,
      hasRatedRecruiter: app.job ? ratedJobIds.has(app.job._id.toString()) : false,
    }));

    res.json({ applications: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/applications/job/:jobId?sort=rating|newest
 * Recruiter views all applicants for a specific job they posted.
 */
router.get('/job/:jobId', authenticate, requireRole('recruiter', 'admin'), async (req, res, next) => {
  try {
    const { jobId } = req.params;
    if (!mongoose.isValidObjectId(jobId)) {
      return res.status(400).json({ error: 'Invalid job ID.' });
    }

    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (req.user.role !== 'admin' && job.recruiter.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'You can only view applicants for your own jobs.' });
    }

    const applications = await Application.find({ job: jobId })
      .populate(
        'worker',
        'name averageRating ratingCount skills profileIsSample linkedinUrl githubUrl portfolioUrl experience preferredArea availability languages bio'
      )
      .lean();

    const myRatings = await Rating.find({
      job: jobId,
      fromUser: req.user.userId,
    }).lean();
    const ratedWorkerIds = new Set(myRatings.map((r) => r.toUser.toString()));

    const enriched = applications.map((app) => ({
      ...app,
      worker: app.worker,
      hasRatedWorker: app.worker ? ratedWorkerIds.has(app.worker._id.toString()) : false,
    }));

    const sortBy = req.query.sort === 'newest' ? 'newest' : 'rating';
    if (sortBy === 'rating') {
      enriched.sort((a, b) => {
        const avgDiff = (b.worker?.averageRating || 0) - (a.worker?.averageRating || 0);
        if (avgDiff !== 0) return avgDiff;
        const countDiff = (b.worker?.ratingCount || 0) - (a.worker?.ratingCount || 0);
        if (countDiff !== 0) return countDiff;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
    } else {
      enriched.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    res.json({ job, applicants: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/applications/:id/status
 * Recruiter shortlists, rejects, or hires an applicant. Hiring moves job to "in_progress".
 */
router.patch('/:id/status', authenticate, requireRole('recruiter', 'admin'), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['shortlisted', 'rejected', 'hired'].includes(status)) {
      return res.status(400).json({
        error: 'Status must be shortlisted, rejected, or hired.',
      });
    }
    const rejectionFeedback = req.body.rejectionFeedback ?? '';
    if (typeof rejectionFeedback !== 'string' || rejectionFeedback.length > 500) {
      return res.status(400).json({
        error: 'Rejection feedback must be text with a maximum of 500 characters.',
      });
    }

    const application = await Application.findById(req.params.id).populate('job');
    if (!application || !application.job) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    if (req.user.role !== 'admin' && application.job.recruiter.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'Only the job owner can update applicant status.' });
    }

    if (['completed', 'closed'].includes(application.job.status)) {
      return res.status(400).json({ error: 'Cannot change applicant status for a closed or completed job.' });
    }

    if (status === 'hired') {
      const existingHired = await Application.findOne({
        job: application.job._id,
        status: 'hired',
        _id: { $ne: application._id },
      });
      if (existingHired) {
        return res.status(409).json({ error: 'A worker has already been hired for this job.' });
      }
      application.job.status = 'in_progress';
      await application.job.save();
    }

    application.status = status;
    application.rejectionFeedback = status === 'rejected' ? rejectionFeedback.trim() : '';
    await application.save();

    try {
      await indexApplicationChunk(application._id);
    } catch (ragErr) {
      console.warn('[RAG] Failed to re-index application chunk:', ragErr.message);
    }

    res.json({ application, jobStatus: application.job.status });
  } catch (err) {
    next(err);
  }
});

export default router;

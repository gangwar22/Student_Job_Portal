import express from 'express';
import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { Rating } from '../models/Rating.js';
import { User } from '../models/User.js';
import { authenticate } from '../middleware/auth.js';
import { indexProfileChunk, indexRatingChunk } from '../services/ragService.js';

const router = express.Router();

/**
 * POST /api/ratings
 * Submit a 1-5 star rating for a completed job the user participated in.
 * One rating per side per job. Updates recipient's averageRating & ratingCount.
 */
router.post('/', authenticate, async (req, res, next) => {
  try {
    const { jobId, stars, comment } = req.body;
    if (!mongoose.isValidObjectId(jobId)) {
      return res.status(400).json({ error: 'Valid jobId is required.' });
    }

    const parsedStars = Number(stars);
    if (!Number.isInteger(parsedStars) || parsedStars < 1 || parsedStars > 5) {
      return res.status(400).json({ error: 'Stars must be a whole number between 1 and 5.' });
    }

    const job = await Job.findById(jobId);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (job.status !== 'completed') {
      return res.status(400).json({ error: 'Ratings can only be given after the job is completed.' });
    }

    const hiredApp = await Application.findOne({
      job: jobId,
      status: { $in: ['completed', 'hired'] },
    });
    if (!hiredApp) {
      return res.status(400).json({ error: 'No hired worker found for this job.' });
    }

    const callerId = req.user.userId;
    const recruiterId = job.recruiter.toString();
    const workerId = hiredApp.worker.toString();

    let toUserId;
    if (callerId === recruiterId) {
      toUserId = workerId;
    } else if (callerId === workerId) {
      toUserId = recruiterId;
    } else {
      return res.status(403).json({
        error: 'Only participants of this completed job can rate each other.',
      });
    }

    const existing = await Rating.findOne({ job: jobId, fromUser: callerId });
    if (existing) {
      return res.status(409).json({ error: 'You have already rated this job.' });
    }

    const rating = await Rating.create({
      job: jobId,
      fromUser: callerId,
      toUser: toUserId,
      stars: parsedStars,
      comment: String(comment || '').trim().slice(0, 300),
    });

    // Recompute recipient's aggregate rating accurately
    const stats = await Rating.aggregate([
      { $match: { toUser: new mongoose.Types.ObjectId(toUserId) } },
      {
        $group: {
          _id: '$toUser',
          avg: { $avg: '$stars' },
          count: { $sum: 1 },
        },
      },
    ]);

    const avg = stats[0] ? Number(stats[0].avg.toFixed(2)) : 0;
    const count = stats[0] ? stats[0].count : 0;
    await User.findByIdAndUpdate(toUserId, {
      averageRating: avg,
      ratingCount: count,
    });

    try {
      await indexRatingChunk(rating._id);
      await indexProfileChunk(toUserId);
    } catch (ragErr) {
      console.warn('[RAG] Failed to index rating chunk:', ragErr.message);
    }

    res.status(201).json({
      rating,
      recipientRating: { averageRating: avg, ratingCount: count },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'You have already rated this job.' });
    }
    next(err);
  }
});

/**
 * GET /api/ratings/user/:userId
 * View a user's rating summary and past ratings received.
 */
router.get('/user/:userId', authenticate, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const user = await User.findById(req.params.userId).select(
      'name role phone averageRating ratingCount createdAt'
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (user._id.toString() !== req.user.userId && req.user.role !== 'admin') {
      if (req.user.role !== 'recruiter') {
        return res.status(403).json({ error: 'You can only view your own rating profile.' });
      }

      const ownedJobIds = await Job.find({ recruiter: req.user.userId }).distinct('_id');
      const isApplicant = ownedJobIds.length > 0 && await Application.exists({
        worker: user._id,
        job: { $in: ownedJobIds },
      });
      if (!isApplicant) {
        return res.status(403).json({
          error: 'Recruiters can view ratings only for workers who applied to their jobs.',
        });
      }
    }

    const ratings = await Rating.find({ toUser: user._id })
      .sort({ createdAt: -1 })
      .populate('fromUser', 'name role')
      .populate('job', 'typeOfWork address jobDate')
      .lean();

    res.json({
      profile: {
        id: user._id.toString(),
        name: user.name,
        role: user.role,
        phone: user._id.toString() === req.user.userId ? user.phone : undefined,
        averageRating: user.averageRating,
        ratingCount: user.ratingCount,
        isNewUser: user.ratingCount === 0,
        createdAt: user.createdAt,
      },
      ratings,
    });
  } catch (err) {
    next(err);
  }
});

export default router;

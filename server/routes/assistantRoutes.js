import express from 'express';
import { Chunk } from '../models/Chunk.js';
import { Job } from '../models/Job.js';
import { User } from '../models/User.js';
import { Application } from '../models/Application.js';
import { Rating } from '../models/Rating.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { generateGroundedAnswer, getActiveAiInfo } from '../services/aiService.js';
import {
  indexApplicationChunk,
  indexCompletedJobChunk,
  indexProfileChunk,
  indexRatingChunk,
  retrieveUserChunks,
  syncUserChunks,
} from '../services/ragService.js';

const router = express.Router();

/**
 * POST /api/assistant/ask
 * Ask Rozgar RAG pipeline:
 * 1. Extract userId strictly from JWT (never req.body)
 * 2. Embed question & retrieve top-k reranked chunks filtered by userId
 * 3. Optionally fetch nearby open jobs via $geoNear if coordinates are provided
 * 4. Generate short grounded plain-text answer for Piper TTS playback
 * 5. Return answer + retrieved chunks & scores for transparency/debug view
 */
router.post('/ask', authenticate, requireRole('worker'), async (req, res, next) => {
  const startedAt = Date.now();
  try {
    const question = String(req.body.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Please ask a question.' });
    }

    const userId = req.user.userId; // Always from verified JWT
    const user = await User.findById(userId).select('name role');
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const aiInfo = getActiveAiInfo();
    if (!aiInfo.provider) {
      return res.status(503).json({
        error: 'Ask Rozgar AI is not configured yet. Add GEMINI_API_KEY or OPENAI_API_KEY in server/.env.',
      });
    }

    // Repair missing or stale chunks after transient write-time embedding failures.
    await syncUserChunks(userId);

    // Retrieve & rerank user's own chunks (strictly filtered by userId)
    const retrieval = await retrieveUserChunks({
      userId,
      queryText: question,
      topK: req.body.topK,
    });

    // Nearby open jobs context (only when client shares coordinates)
    let nearbyJobs = [];
    const lat = Number(req.body.lat);
    const lng = Number(req.body.lng);
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && req.body.lat !== null && req.body.lng !== null) {
      const radiusKm = Math.min(Math.max(Number(req.body.radiusKm || 5), 1), 10);
      nearbyJobs = await Job.aggregate([
        {
          $geoNear: {
            near: { type: 'Point', coordinates: [lng, lat] },
            distanceField: 'distanceMeters',
            maxDistance: radiusKm * 1000,
            query: { status: 'open' },
            spherical: true,
          },
        },
        { $limit: 5 },
        {
          $lookup: {
            from: 'users',
            localField: 'recruiter',
            foreignField: '_id',
            as: 'recruiterInfo',
          },
        },
        { $unwind: { path: '$recruiterInfo', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            typeOfWork: 1,
            jobSector: 1,
            itRole: 1,
            technologySkills: 1,
            requiredExperience: 1,
            description: 1,
            responsibilities: 1,
            requirements: 1,
            benefits: 1,
            address: 1,
            wageAmount: 1,
            wageUnit: 1,
            employmentType: 1,
            workingHoursPerDay: 1,
            workingDaysPerWeek: 1,
            timing: 1,
            duration: 1,
            durationMonths: 1,
            durationDays: 1,
            distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
            recruiter: {
              name: '$recruiterInfo.name',
              averageRating: '$recruiterInfo.averageRating',
              ratingCount: '$recruiterInfo.ratingCount',
            },
          },
        },
      ]);
    }

    const answer = await generateGroundedAnswer({
      question,
      userName: user.name,
      retrievedChunks: retrieval.chunks,
      nearbyJobs,
      history: req.body.history,
    });

    res.json({
      answer,
      debug: {
        userIdFiltered: userId,
        retrievalMode: retrieval.retrievalMode,
        aiProvider: aiInfo.provider,
        chatModel: aiInfo.chatModel,
        embeddingModel: aiInfo.embeddingModel,
        totalUserChunks: retrieval.totalUserChunks,
        filteredOutCount: retrieval.filteredOutCount,
        retrievedChunks: retrieval.chunks,
        nearbyJobsUsed: nearbyJobs.map((j) => ({
          id: j._id.toString(),
          typeOfWork: j.typeOfWork,
          jobSector: j.jobSector,
          itRole: j.itRole,
          technologySkills: j.technologySkills,
          requiredExperience: j.requiredExperience,
          description: j.description,
          responsibilities: j.responsibilities,
          requirements: j.requirements,
          benefits: j.benefits,
          address: j.address,
          distanceKm: j.distanceKm,
          wageAmount: j.wageAmount,
          wageUnit: j.wageUnit,
          employmentType: j.employmentType,
          workingHoursPerDay: j.workingHoursPerDay,
          workingDaysPerWeek: j.workingDaysPerWeek,
          duration: j.duration,
          durationMonths: j.durationMonths,
          durationDays: j.durationDays,
        })),
        latencyMs: Date.now() - startedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/assistant/chunks
 * Retrieval debug endpoint: lists all RAG chunks indexed for the logged-in user only.
 */
router.get('/chunks', authenticate, requireRole('worker'), async (req, res, next) => {
  try {
    const chunks = await Chunk.find({ userId: req.user.userId })
      .sort({ updatedAt: -1 })
      .select('sourceType sourceId text metadata updatedAt embedding')
      .lean();

    res.json({
      userId: req.user.userId,
      count: chunks.length,
      chunks: chunks.map((c) => ({
        id: c._id.toString(),
        sourceType: c.sourceType,
        sourceId: c.sourceId.toString(),
        text: c.text,
        metadata: c.metadata,
        embeddingDims: Array.isArray(c.embedding) ? c.embedding.length : 0,
        updatedAt: c.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/assistant/reindex
 * Rebuild vector chunks for the authenticated user's own applications, completed jobs, and ratings.
 */
router.post('/reindex', authenticate, requireRole('worker'), async (req, res, next) => {
  try {
    const userId = req.user.userId;
    await indexProfileChunk(userId);
    let indexed = 1;

    const apps = await Application.find({ worker: userId }).select('_id job status');
    for (const app of apps) {
      await indexApplicationChunk(app._id);
      indexed += 1;
      if (app.status === 'completed') {
        await indexCompletedJobChunk(app.job, userId);
        indexed += 1;
      }
    }

    const ratings = await Rating.find({ toUser: userId }).select('_id');
    for (const rating of ratings) {
      await indexRatingChunk(rating._id);
      indexed += 1;
    }

    res.json({ success: true, indexed });
  } catch (err) {
    next(err);
  }
});

export default router;

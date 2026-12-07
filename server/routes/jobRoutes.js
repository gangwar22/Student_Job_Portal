import express from 'express';
import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Job, WAGE_UNITS } from '../models/Job.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { indexApplicationChunk, indexCompletedJobChunk } from '../services/ragService.js';

const router = express.Router();

function isDateInPast(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return true;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  return target < today;
}

/**
 * POST /api/jobs
 * Recruiter creates a new job posting with GeoJSON location.
 */
router.post('/', authenticate, requireRole('recruiter'), async (req, res, next) => {
  try {
    const {
      typeOfWork,
      description,
      address,
      lat,
      lng,
      wageAmount,
      wageUnit,
      timing,
      jobDate,
      duration,
    } = req.body;

    if (!typeOfWork || !address || !timing || !jobDate || !duration) {
      return res.status(400).json({
        error: 'Type of work, address, timing, date, and duration are required.',
      });
    }

    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      return res.status(400).json({
        error: 'Please provide a valid job location on the map.',
      });
    }

    const parsedWage = Number(wageAmount);
    if (Number.isNaN(parsedWage) || parsedWage <= 0) {
      return res.status(400).json({ error: 'Wage must be a positive number.' });
    }

    if (!WAGE_UNITS.includes(wageUnit || 'per_day')) {
      return res.status(400).json({ error: 'Invalid wage unit.' });
    }

    if (isDateInPast(jobDate)) {
      return res.status(400).json({ error: 'Job date cannot be in the past.' });
    }

    const job = await Job.create({
      recruiter: req.user.userId,
      typeOfWork: String(typeOfWork).trim(),
      description: String(description || '').trim(),
      address: String(address).trim(),
      location: {
        type: 'Point',
        coordinates: [parsedLng, parsedLat],
      },
      wageAmount: parsedWage,
      wageUnit: wageUnit || 'per_day',
      timing: String(timing).trim(),
      jobDate: new Date(jobDate),
      duration: String(duration).trim(),
      status: 'open',
    });

    const populated = await Job.findById(job._id).populate(
      'recruiter',
      'name averageRating ratingCount'
    );
    res.status(201).json({ job: populated });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/jobs/preview
 * Public preview of recent open jobs saved in MongoDB (no sensitive user details).
 */
router.get('/preview', async (req, res, next) => {
  try {
    const jobs = await Job.find({ status: 'open' })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('recruiter', 'name averageRating ratingCount')
      .select('typeOfWork description address wageAmount wageUnit timing jobDate duration')
      .lean();
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

/**
 * Compute distance in km between two [lat, lng] points (Haversine).
 */
function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

/**
 * GET /api/jobs/open?lat=...&lng=...&typeOfWork=...
 * Lists all open jobs (newest first) with optional distance from worker and application status.
 */
router.get('/open', authenticate, async (req, res, next) => {
  try {
    const query = { status: 'open' };
    const typeFilter = String(req.query.typeOfWork || '').trim();
    if (typeFilter && typeFilter.toLowerCase() !== 'all') {
      query.typeOfWork = {
        $regex: new RegExp(`^${typeFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      };
    }

    const jobs = await Job.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('recruiter', 'name averageRating ratingCount')
      .lean();

    let appMap = new Map();
    if (req.user.role === 'worker' && jobs.length > 0) {
      const apps = await Application.find({
        worker: req.user.userId,
        job: { $in: jobs.map((j) => j._id) },
      }).lean();
      appMap = new Map(apps.map((a) => [a.job.toString(), a.status]));
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const hasCoords =
      req.query.lat !== undefined &&
      req.query.lng !== undefined &&
      !Number.isNaN(lat) &&
      !Number.isNaN(lng);

    const enriched = jobs.map((j) => {
      const coords = j.location?.coordinates;
      const distanceKm =
        hasCoords && Array.isArray(coords) && coords.length === 2
          ? haversineKm(lat, lng, coords[1], coords[0])
          : null;
      return {
        ...j,
        distanceKm,
        myApplicationStatus: appMap.get(j._id.toString()) || null,
      };
    });

    res.json({ count: enriched.length, jobs: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/jobs/nearby?lat=...&lng=...&radius=5&typeOfWork=...
 * GeoJSON $geoNear query returning open jobs within radius (default 5 km, max 10 km).
 */
router.get('/nearby', authenticate, async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return res.status(400).json({ error: 'Valid lat and lng coordinates are required.' });
    }

    const requestedRadius = Number(req.query.radius || 5);
    const radiusKm = Math.min(Math.max(Number.isNaN(requestedRadius) ? 5 : requestedRadius, 1), 10);
    const maxDistanceMeters = radiusKm * 1000;

    const matchQuery = { status: 'open' };
    const typeFilter = String(req.query.typeOfWork || '').trim();
    if (typeFilter && typeFilter.toLowerCase() !== 'all') {
      matchQuery.typeOfWork = { $regex: new RegExp(`^${typeFilter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
    }

    const jobs = await Job.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [lng, lat] },
          distanceField: 'distanceMeters',
          maxDistance: maxDistanceMeters,
          query: matchQuery,
          spherical: true,
        },
      },
      { $limit: 50 },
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
          description: 1,
          address: 1,
          location: 1,
          wageAmount: 1,
          wageUnit: 1,
          timing: 1,
          jobDate: 1,
          duration: 1,
          status: 1,
          createdAt: 1,
          distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
          recruiter: {
            _id: '$recruiterInfo._id',
            name: '$recruiterInfo.name',
            averageRating: '$recruiterInfo.averageRating',
            ratingCount: '$recruiterInfo.ratingCount',
          },
        },
      },
    ]);

    // Attach worker's existing application status if logged in as worker
    let appMap = new Map();
    if (req.user.role === 'worker' && jobs.length > 0) {
      const jobIds = jobs.map((j) => j._id);
      const apps = await Application.find({
        worker: req.user.userId,
        job: { $in: jobIds },
      }).lean();
      appMap = new Map(apps.map((a) => [a.job.toString(), a.status]));
    }

    const enriched = jobs.map((j) => ({
      ...j,
      myApplicationStatus: appMap.get(j._id.toString()) || null,
    }));

    res.json({
      radiusKm,
      count: enriched.length,
      jobs: enriched,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/jobs/my
 * Recruiter lists their own posted jobs with applicant counts.
 */
router.get('/my', authenticate, requireRole('recruiter'), async (req, res, next) => {
  try {
    const jobs = await Job.find({ recruiter: req.user.userId }).sort({ createdAt: -1 }).lean();
    const jobIds = jobs.map((j) => j._id);

    const counts = await Application.aggregate([
      { $match: { job: { $in: jobIds } } },
      {
        $group: {
          _id: '$job',
          total: { $sum: 1 },
          shortlisted: {
            $sum: { $cond: [{ $eq: ['$status', 'shortlisted'] }, 1, 0] },
          },
          hired: {
            $sum: { $cond: [{ $in: ['$status', ['hired', 'completed']] }, 1, 0] },
          },
        },
      },
    ]);

    const countMap = new Map(counts.map((c) => [c._id.toString(), c]));
    const result = jobs.map((j) => {
      const stat = countMap.get(j._id.toString()) || { total: 0, shortlisted: 0, hired: 0 };
      return {
        ...j,
        applicantCount: stat.total,
        shortlistedCount: stat.shortlisted,
        hasHired: stat.hired > 0,
      };
    });

    res.json({ jobs: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/jobs/:id
 */
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid job ID.' });
    }
    const job = await Job.findById(req.params.id).populate(
      'recruiter',
      'name averageRating ratingCount'
    );
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/jobs/:id
 * Recruiter updates or closes their own job.
 */
router.patch('/:id', authenticate, requireRole('recruiter'), async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (job.recruiter.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'You can only edit your own job postings.' });
    }

    const allowedFields = [
      'typeOfWork',
      'description',
      'address',
      'wageAmount',
      'wageUnit',
      'timing',
      'jobDate',
      'duration',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (field === 'wageAmount') {
          const val = Number(req.body.wageAmount);
          if (Number.isNaN(val) || val <= 0) {
            return res.status(400).json({ error: 'Wage must be a positive number.' });
          }
          job.wageAmount = val;
        } else if (field === 'jobDate') {
          if (isDateInPast(req.body.jobDate)) {
            return res.status(400).json({ error: 'Job date cannot be in the past.' });
          }
          job.jobDate = new Date(req.body.jobDate);
        } else if (field === 'wageUnit') {
          if (!WAGE_UNITS.includes(req.body.wageUnit)) {
            return res.status(400).json({ error: 'Invalid wage unit.' });
          }
          job.wageUnit = req.body.wageUnit;
        } else {
          job[field] = String(req.body[field]).trim();
        }
      }
    }

    if (req.body.lat !== undefined && req.body.lng !== undefined) {
      const parsedLat = Number(req.body.lat);
      const parsedLng = Number(req.body.lng);
      if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
        return res.status(400).json({ error: 'Invalid map coordinates.' });
      }
      job.location = { type: 'Point', coordinates: [parsedLng, parsedLat] };
    }

    if (req.body.status === 'closed') {
      if (job.status === 'completed') {
        return res.status(400).json({ error: 'Completed jobs cannot be closed.' });
      }
      job.status = 'closed';
    } else if (req.body.status === 'open' && job.status === 'closed') {
      job.status = 'open';
    }

    await job.save();
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/jobs/:id/complete
 * Recruiter marks an in_progress job as completed, updates hired application, and triggers RAG indexing.
 */
router.patch('/:id/complete', authenticate, requireRole('recruiter'), async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (job.recruiter.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'Only the recruiter who posted this job can complete it.' });
    }
    if (job.status === 'completed') {
      return res.json({ job, message: 'Job is already completed.' });
    }
    if (job.status !== 'in_progress') {
      return res.status(400).json({
        error: 'Only an in-progress job with a hired worker can be marked completed.',
      });
    }

    job.status = 'completed';
    await job.save();

    const hiredApps = await Application.find({ job: job._id, status: 'hired' });
    for (const app of hiredApps) {
      app.status = 'completed';
      await app.save();

      // Index on write for RAG (non-blocking if AI key isn't configured yet)
      try {
        await indexApplicationChunk(app._id);
        await indexCompletedJobChunk(job._id, app.worker);
      } catch (ragErr) {
        console.warn('[RAG] Failed to index completed job chunk:', ragErr.message);
      }
    }

    res.json({ job, completedApplications: hiredApps.length });
  } catch (err) {
    next(err);
  }
});

export default router;

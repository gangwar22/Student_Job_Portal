import express from 'express';
import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import {
  EMPLOYMENT_TYPES,
  Job,
  LEGACY_WAGE_UNITS,
  WAGE_UNITS,
} from '../models/Job.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { indexApplicationChunk, indexCompletedJobChunk } from '../services/ragService.js';

const router = express.Router();

const JOB_DESCRIPTION_FIELD_LIMITS = {
  description: 400,
  responsibilities: 1200,
  requirements: 1000,
  benefits: 1000,
};
const JOB_SECTORS = ['general', 'it'];

function normalizeTechnologySkills(value) {
  if (!Array.isArray(value)) {
    return { error: 'Technology skills must be provided as a list.' };
  }
  const skills = [];
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== 'string') {
      return { error: 'Each technology skill must be text.' };
    }
    const skill = item.trim();
    if (!skill) continue;
    if (skill.length > 60) {
      return { error: 'Technology skills must be 60 characters or fewer.' };
    }
    const normalized = skill.toLowerCase();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      skills.push(skill);
    }
  }
  if (skills.length > 20) {
    return { error: 'A job can list up to 20 technology skills.' };
  }
  return { skills };
}

function getJobDescriptionError(fields) {
  for (const [field, maxLength] of Object.entries(JOB_DESCRIPTION_FIELD_LIMITS)) {
    if (String(fields[field] || '').trim().length > maxLength) {
      return `${field} must be ${maxLength} characters or fewer.`;
    }
  }
  return '';
}

function parseJobDurationInput({ durationMonths, durationDays }) {
  const hasMonths =
    durationMonths !== undefined && durationMonths !== null && durationMonths !== '';
  const hasDays =
    durationDays !== undefined && durationDays !== null && durationDays !== '';

  if (hasMonths && hasDays) {
    return { error: 'Provide duration in either days or months, not both.' };
  }
  if (!hasMonths && !hasDays) {
    return { error: 'Duration must be a whole number of days or months.' };
  }

  if (hasDays) {
    const parsedDays = Number(durationDays);
    if (!Number.isInteger(parsedDays) || parsedDays < 1) {
      return { error: 'Duration must be a whole number of days.' };
    }
    return {
      duration: `${parsedDays} ${parsedDays === 1 ? 'day' : 'days'}`,
      durationDays: parsedDays,
      durationMonths: null,
    };
  }

  const parsedMonths = Number(durationMonths);
  if (!Number.isInteger(parsedMonths) || parsedMonths < 1) {
    return { error: 'Duration must be a whole number of months.' };
  }
  return {
    duration: `${parsedMonths} ${parsedMonths === 1 ? 'month' : 'months'}`,
    durationMonths: parsedMonths,
    durationDays: null,
  };
}

function parseOptionalPositiveNumber(value, { min, max, integer = false, label }) {
  if (value === undefined || value === null || value === '') {
    return { value: null };
  }
  const parsed = Number(value);
  if (
    Number.isNaN(parsed) ||
    parsed < min ||
    parsed > max ||
    (integer && !Number.isInteger(parsed))
  ) {
    return {
      error: integer
        ? `${label} must be a whole number between ${min} and ${max}.`
        : `${label} must be between ${min} and ${max}.`,
    };
  }
  return { value: parsed };
}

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
router.post('/', authenticate, requireRole('recruiter', 'admin'), async (req, res, next) => {
  try {
    const {
      typeOfWork,
      jobSector = 'general',
      itRole,
      technologySkills = [],
      requiredExperience,
      description,
      responsibilities,
      requirements,
      benefits,
      address,
      lat,
      lng,
      wageAmount,
      wageUnit,
      employmentType,
      workingHoursPerDay,
      workingDaysPerWeek,
      timing,
      jobDate,
      duration,
      durationMonths,
      durationDays,
    } = req.body;

    if (!JOB_SECTORS.includes(jobSector)) {
      return res.status(400).json({ error: 'Invalid job sector.' });
    }

    if (
      jobSector === 'it' &&
      (typeof itRole !== 'string' || typeof requiredExperience !== 'string')
    ) {
      return res.status(400).json({ error: 'IT role and required experience must be text.' });
    }
    const cleanItRole = typeof itRole === 'string' ? itRole.trim() : '';
    const cleanRequiredExperience =
      typeof requiredExperience === 'string' ? requiredExperience.trim() : '';
    const normalizedTechnologySkills = normalizeTechnologySkills(technologySkills);
    if (normalizedTechnologySkills.error) {
      return res.status(400).json({ error: normalizedTechnologySkills.error });
    }
    if (jobSector === 'it') {
      if (!cleanItRole || cleanItRole.length > 80) {
        return res.status(400).json({ error: 'IT role is required and must be 80 characters or fewer.' });
      }
      if (normalizedTechnologySkills.skills.length === 0) {
        return res.status(400).json({ error: 'Select at least one technology skill for an IT job.' });
      }
      if (!cleanRequiredExperience || cleanRequiredExperience.length > 60) {
        return res.status(400).json({ error: 'Required experience is required and must be 60 characters or fewer.' });
      }
    }

    const cleanTypeOfWork = jobSector === 'it' ? cleanItRole : String(typeOfWork || '').trim();
    if (!cleanTypeOfWork || !address || !timing || !jobDate) {
      return res.status(400).json({
        error: 'Type of work, address, timing, and date are required.',
      });
    }

    const descriptionError = getJobDescriptionError({
      description,
      responsibilities,
      requirements,
      benefits,
    });
    if (descriptionError) {
      return res.status(400).json({ error: descriptionError });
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
      error: 'Please provide a valid company location.',
      });
    }

    const parsedWage = Number(wageAmount);
    if (Number.isNaN(parsedWage) || parsedWage <= 0) {
      return res.status(400).json({ error: 'Wage must be a positive number.' });
    }

    if (!WAGE_UNITS.includes(wageUnit || 'per_month')) {
      return res.status(400).json({ error: 'Invalid wage unit.' });
    }

    if (!EMPLOYMENT_TYPES.includes(employmentType || 'full_time')) {
      return res.status(400).json({ error: 'Invalid employment type.' });
    }

    const parsedHours = parseOptionalPositiveNumber(workingHoursPerDay, {
      min: 0.5,
      max: 24,
      label: 'Working hours per day',
    });
    if (parsedHours.error) {
      return res.status(400).json({ error: parsedHours.error });
    }

    const parsedDaysPerWeek = parseOptionalPositiveNumber(workingDaysPerWeek, {
      min: 1,
      max: 7,
      integer: true,
      label: 'Working days per week',
    });
    if (parsedDaysPerWeek.error) {
      return res.status(400).json({ error: parsedDaysPerWeek.error });
    }

    const parsedDuration = parseJobDurationInput({ durationMonths, durationDays });
    if (parsedDuration.error) {
      return res.status(400).json({ error: parsedDuration.error });
    }

    if (isDateInPast(jobDate)) {
      return res.status(400).json({ error: 'Job date cannot be in the past.' });
    }

    const job = await Job.create({
      recruiter: req.user.userId,
      typeOfWork: cleanTypeOfWork,
      jobSector,
      itRole: jobSector === 'it' ? cleanItRole : '',
      technologySkills: jobSector === 'it' ? normalizedTechnologySkills.skills : [],
      requiredExperience: jobSector === 'it' ? cleanRequiredExperience : '',
      description: String(description || '').trim(),
      responsibilities: String(responsibilities || '').trim(),
      requirements: String(requirements || '').trim(),
      benefits: String(benefits || '').trim(),
      address: String(address).trim(),
      location: {
        type: 'Point',
        coordinates: [parsedLng, parsedLat],
      },
      wageAmount: parsedWage,
      wageUnit: wageUnit || 'per_month',
      employmentType: employmentType || 'full_time',
      workingHoursPerDay: parsedHours.value,
      workingDaysPerWeek: parsedDaysPerWeek.value,
      timing: String(timing).trim(),
      jobDate: new Date(jobDate),
      duration: parsedDuration.duration,
      durationMonths: parsedDuration.durationMonths,
      durationDays: parsedDuration.durationDays,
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
      .select(
        'typeOfWork jobSector itRole technologySkills requiredExperience description responsibilities requirements benefits address wageAmount wageUnit employmentType workingHoursPerDay workingDaysPerWeek timing jobDate duration durationMonths durationDays'
      )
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
    const sectorFilter = String(req.query.jobSector || '').trim();
    if (sectorFilter && !JOB_SECTORS.includes(sectorFilter)) {
      return res.status(400).json({ error: 'Invalid job sector filter.' });
    }
    if (sectorFilter) query.jobSector = sectorFilter;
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
    const sectorFilter = String(req.query.jobSector || '').trim();
    if (sectorFilter && !JOB_SECTORS.includes(sectorFilter)) {
      return res.status(400).json({ error: 'Invalid job sector filter.' });
    }
    if (sectorFilter) matchQuery.jobSector = sectorFilter;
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
          jobSector: 1,
          itRole: 1,
          technologySkills: 1,
          requiredExperience: 1,
          description: 1,
          responsibilities: 1,
          requirements: 1,
          benefits: 1,
          address: 1,
          location: 1,
          wageAmount: 1,
          wageUnit: 1,
          employmentType: 1,
          workingHoursPerDay: 1,
          workingDaysPerWeek: 1,
          timing: 1,
          jobDate: 1,
          duration: 1,
          durationMonths: 1,
          durationDays: 1,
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
router.get('/my', authenticate, requireRole('recruiter', 'admin'), async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { recruiter: req.user.userId };
    const jobs = await Job.find(filter)
      .sort({ createdAt: -1 })
      .populate('recruiter', 'name')
      .lean();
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
router.patch('/:id', authenticate, requireRole('recruiter', 'admin'), async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (req.user.role !== 'admin' && job.recruiter.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'You can only edit your own job postings.' });
    }

    const allowedFields = [
      'typeOfWork',
      'description',
      'responsibilities',
      'requirements',
      'benefits',
      'address',
      'wageAmount',
      'wageUnit',
      'employmentType',
      'workingHoursPerDay',
      'workingDaysPerWeek',
      'timing',
      'jobDate',
      'duration',
    ];

    const hasDurationMonthsInput =
      req.body.durationMonths !== undefined &&
      req.body.durationMonths !== null &&
      req.body.durationMonths !== '';
    const hasDurationDaysInput =
      req.body.durationDays !== undefined &&
      req.body.durationDays !== null &&
      req.body.durationDays !== '';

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
          const unchangedLegacyUnit =
            req.body.wageUnit === job.wageUnit && LEGACY_WAGE_UNITS.includes(job.wageUnit);
          if (!WAGE_UNITS.includes(req.body.wageUnit) && !unchangedLegacyUnit) {
            return res.status(400).json({ error: 'Invalid wage unit.' });
          }
          job.wageUnit = req.body.wageUnit;
        } else if (field === 'employmentType') {
          if (!EMPLOYMENT_TYPES.includes(req.body.employmentType)) {
            return res.status(400).json({ error: 'Invalid employment type.' });
          }
          job.employmentType = req.body.employmentType;
        } else if (field === 'workingHoursPerDay') {
          const parsedHours = parseOptionalPositiveNumber(req.body.workingHoursPerDay, {
            min: 0.5,
            max: 24,
            label: 'Working hours per day',
          });
          if (parsedHours.error) {
            return res.status(400).json({ error: parsedHours.error });
          }
          job.workingHoursPerDay = parsedHours.value;
        } else if (field === 'workingDaysPerWeek') {
          const parsedDaysPerWeek = parseOptionalPositiveNumber(req.body.workingDaysPerWeek, {
            min: 1,
            max: 7,
            integer: true,
            label: 'Working days per week',
          });
          if (parsedDaysPerWeek.error) {
            return res.status(400).json({ error: parsedDaysPerWeek.error });
          }
          job.workingDaysPerWeek = parsedDaysPerWeek.value;
        } else if (Object.hasOwn(JOB_DESCRIPTION_FIELD_LIMITS, field)) {
          const value = String(req.body[field] || '').trim();
          const maxLength = JOB_DESCRIPTION_FIELD_LIMITS[field];
          if (value.length > maxLength) {
            return res.status(400).json({
              error: `${field} must be ${maxLength} characters or fewer.`,
            });
          }
          job[field] = value;
        } else {
          job[field] = String(req.body[field]).trim();
        }
      }
    }

    if (hasDurationMonthsInput || hasDurationDaysInput) {
      const parsedDuration = parseJobDurationInput({
        durationMonths: req.body.durationMonths,
        durationDays: req.body.durationDays,
      });
      if (parsedDuration.error) {
        return res.status(400).json({ error: parsedDuration.error });
      }
      job.duration = parsedDuration.duration;
      job.durationMonths = parsedDuration.durationMonths;
      job.durationDays = parsedDuration.durationDays;
    }

    if (req.body.jobSector !== undefined) {
      if (!JOB_SECTORS.includes(req.body.jobSector)) {
        return res.status(400).json({ error: 'Invalid job sector.' });
      }
      job.jobSector = req.body.jobSector;
    }

    if (req.body.itRole !== undefined) {
      if (typeof req.body.itRole !== 'string' || req.body.itRole.trim().length > 80) {
        return res.status(400).json({ error: 'IT role must be 80 characters or fewer.' });
      }
      job.itRole = req.body.itRole.trim();
    }

    if (req.body.technologySkills !== undefined) {
      const normalizedTechnologySkills = normalizeTechnologySkills(req.body.technologySkills);
      if (normalizedTechnologySkills.error) {
        return res.status(400).json({ error: normalizedTechnologySkills.error });
      }
      job.technologySkills = normalizedTechnologySkills.skills;
    }

    if (req.body.requiredExperience !== undefined) {
      if (
        typeof req.body.requiredExperience !== 'string' ||
        req.body.requiredExperience.trim().length > 60
      ) {
        return res.status(400).json({
          error: 'Required experience must be 60 characters or fewer.',
        });
      }
      job.requiredExperience = req.body.requiredExperience.trim();
    }

    if (job.jobSector === 'it') {
      if (!job.itRole) {
        return res.status(400).json({ error: 'IT role is required for an IT job.' });
      }
      if (job.technologySkills.length === 0) {
        return res.status(400).json({ error: 'Select at least one technology skill for an IT job.' });
      }
      if (!job.requiredExperience) {
        return res.status(400).json({ error: 'Required experience is required for an IT job.' });
      }
      job.typeOfWork = job.itRole;
    } else {
      job.itRole = '';
      job.technologySkills = [];
      job.requiredExperience = '';
    }

    if (req.body.lat !== undefined && req.body.lng !== undefined) {
      const parsedLat = Number(req.body.lat);
      const parsedLng = Number(req.body.lng);
      if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
        return res.status(400).json({ error: 'Invalid company location coordinates.' });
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
router.patch('/:id/complete', authenticate, requireRole('recruiter', 'admin'), async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (req.user.role !== 'admin' && job.recruiter.toString() !== req.user.userId) {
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

import express from 'express';
import mongoose from 'mongoose';
import { Application, APPLICATION_STATUSES } from '../models/Application.js';
import { Job, JOB_STATUSES } from '../models/Job.js';
import { Rating } from '../models/Rating.js';
import { User } from '../models/User.js';
import { authenticate, requireRole, signAuthToken } from '../middleware/auth.js';
import { indexApplicationChunk, indexCompletedJobChunk } from '../services/ragService.js';

const router = express.Router();

/**
 * POST /api/admin/login
 * Authenticate as platform admin using ADMIN_PASSKEY from server/.env.
 */
router.post('/login', async (req, res, next) => {
  try {
    const passkey = String(req.body.passkey || '').trim();
    const expected = String(process.env.ADMIN_PASSKEY || '').trim();
    if (!expected) {
      return res.status(503).json({ error: 'Admin access is not configured.' });
    }

    if (!passkey || passkey !== expected) {
      return res.status(401).json({ error: 'Invalid admin passkey.' });
    }

    // Ensure a dedicated Admin user record exists in MongoDB
    let adminUser = await User.findOne({ role: 'admin' });
    if (!adminUser) {
      adminUser = await User.create({
        phone: '9999999999',
        name: 'Rozgar Admin',
        role: 'admin',
      });
    }

    const token = signAuthToken(adminUser);
    res.json({
      token,
      user: {
        id: adminUser._id.toString(),
        phone: adminUser.phone,
        name: adminUser.name,
        role: adminUser.role,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/overview
 * Full platform visibility: all recruiters, students/workers, jobs (with location & recruiter),
 * applications (who applied to which job), and ratings.
 */
router.get('/overview', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const [users, jobs, applications, ratings] = await Promise.all([
      User.find({ role: { $in: ['worker', 'recruiter'] } })
        .sort({ createdAt: -1 })
        .lean(),
      Job.find({})
        .sort({ createdAt: -1 })
        .populate('recruiter', 'name phone averageRating ratingCount')
        .lean(),
      Application.find({})
        .sort({ updatedAt: -1 })
        .populate({
          path: 'job',
          select:
            'typeOfWork jobSector itRole technologySkills requiredExperience description responsibilities requirements benefits address location wageAmount wageUnit employmentType workingHoursPerDay workingDaysPerWeek timing duration durationMonths durationDays status recruiter',
          populate: { path: 'recruiter', select: 'name phone' },
        })
        .populate(
          'worker',
          'name phone averageRating ratingCount skills experience preferredArea availability languages bio'
        )
        .lean(),
      Rating.find({})
        .sort({ createdAt: -1 })
        .populate('fromUser', 'name role phone')
        .populate('toUser', 'name role phone')
        .populate('job', 'typeOfWork address')
        .lean(),
    ]);

    const appByJob = new Map();
    const appCountByWorker = new Map();
    for (const app of applications) {
      const jId = app.job?._id?.toString();
      if (jId) {
        if (!appByJob.has(jId)) appByJob.set(jId, []);
        appByJob.get(jId).push({
          _id: app._id,
          status: app.status,
          createdAt: app.createdAt,
          worker: app.worker,
        });
      }
      const wId = app.worker?._id?.toString();
      if (wId) {
        appCountByWorker.set(wId, (appCountByWorker.get(wId) || 0) + 1);
      }
    }

    const jobCountByRecruiter = new Map();
    const enrichedJobs = jobs.map((j) => {
      const rId = j.recruiter?._id?.toString();
      if (rId) {
        jobCountByRecruiter.set(rId, (jobCountByRecruiter.get(rId) || 0) + 1);
      }
      const jobApps = appByJob.get(j._id.toString()) || [];
      return {
        ...j,
        applicantCount: jobApps.length,
        applicants: jobApps,
      };
    });

    const enrichedUsers = users.map((u) => ({
      ...u,
      jobsPostedCount: jobCountByRecruiter.get(u._id.toString()) || 0,
      applicationsCount: appCountByWorker.get(u._id.toString()) || 0,
    }));

    const workers = enrichedUsers.filter((u) => u.role === 'worker');
    const recruiters = enrichedUsers.filter((u) => u.role === 'recruiter');

    res.json({
      stats: {
        totalWorkers: workers.length,
        totalRecruiters: recruiters.length,
        totalJobs: jobs.length,
        openJobs: jobs.filter((j) => j.status === 'open').length,
        inProgressJobs: jobs.filter((j) => j.status === 'in_progress').length,
        completedJobs: jobs.filter((j) => j.status === 'completed').length,
        totalApplications: applications.length,
        totalRatings: ratings.length,
      },
      jobs: enrichedJobs,
      applications,
      users: enrichedUsers,
      ratings,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users/:id/resume', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    const user = await User.findOne({ _id: req.params.id, role: 'worker' })
      .select('+resumeFile.data');
    const resumeData = user?.resumeFile?.data;
    if (!resumeData?.length) {
      return res.status(404).json({ error: 'This worker has not uploaded a PDF resume.' });
    }

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': String(resumeData.length),
      'Content-Disposition': 'attachment; filename="worker-resume.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.send(resumeData);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/jobs/:id/status
 * Admin can update any job status (open, in_progress, completed, closed).
 */
router.patch('/jobs/:id/status', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!JOB_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid job status.' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid job ID.' });
    }

    const job = await Job.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    if (status === 'completed') {
      const hiredApps = await Application.find({ job: job._id, status: 'hired' });
      for (const app of hiredApps) {
        app.status = 'completed';
        await app.save();
        try {
          await indexApplicationChunk(app._id);
          await indexCompletedJobChunk(job._id, app.worker);
        } catch (ragErr) {
          console.warn('[RAG] Admin job completion indexing failed:', ragErr.message);
        }
      }
    }

    res.json({ job });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/jobs/:id
 * Admin can delete a job and its associated applications.
 */
router.delete('/jobs/:id', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid job ID.' });
    }
    const job = await Job.findByIdAndDelete(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    await Application.deleteMany({ job: job._id });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/applications/:id/status
 * Admin can update any application status.
 */
router.patch(
  '/applications/:id/status',
  authenticate,
  requireRole('admin'),
  async (req, res, next) => {
    try {
      const { status } = req.body;
      if (!APPLICATION_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Invalid application status.' });
      }
      const app = await Application.findById(req.params.id).populate('job');
      if (!app) {
        return res.status(404).json({ error: 'Application not found.' });
      }
      app.status = status;
      if (status !== 'rejected') app.rejectionFeedback = '';
      await app.save();

      if (status === 'hired' && app.job && app.job.status === 'open') {
        app.job.status = 'in_progress';
        await app.job.save();
      }

      try {
        await indexApplicationChunk(app._id);
      } catch (ragErr) {
        console.warn('[RAG] Admin application indexing failed:', ragErr.message);
      }

      res.json({ application: app });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

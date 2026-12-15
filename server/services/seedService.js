import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Chunk } from '../models/Chunk.js';
import { Job } from '../models/Job.js';
import { Rating } from '../models/Rating.js';
import { User } from '../models/User.js';
import { getActiveAiInfo } from './aiService.js';
import {
  indexApplicationChunk,
  indexCompletedJobChunk,
  indexProfileChunk,
  indexRatingChunk,
} from './ragService.js';

function futureDate(daysFromNow) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(9, 0, 0, 0);
  return d;
}

function pastDate(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(9, 0, 0, 0);
  return d;
}

async function recalculateUserRating(userId) {
  const stats = await Rating.aggregate([
    { $match: { toUser: new mongoose.Types.ObjectId(userId) } },
    { $group: { _id: '$toUser', avg: { $avg: '$stars' }, count: { $sum: 1 } } },
  ]);
  const avg = stats[0] ? Number(stats[0].avg.toFixed(2)) : 0;
  const count = stats[0] ? stats[0].count : 0;
  await User.findByIdAndUpdate(userId, { averageRating: avg, ratingCount: count });
}

/**
 * Populate realistic sample recruiters, workers, geo-indexed jobs, applications,
 * two-way ratings, and RAG chunks.
 * When forceReset=false, only seeds if the Users collection is completely empty.
 */
export async function seedDatabase({ forceReset = false } = {}) {
  if (!forceReset) {
    const userCount = await User.countDocuments();
    if (userCount > 0) {
      return { seeded: false, reason: 'Database already contains data' };
    }
  } else {
    await Promise.all([
      User.deleteMany({}),
      Job.deleteMany({}),
      Application.deleteMany({}),
      Rating.deleteMany({}),
      Chunk.deleteMany({}),
    ]);
  }

  const [rajesh, priya, vikram, meena] = await User.create([
    { phone: '9876543210', name: 'Rajesh Sharma (Sharma Dhaba)', role: 'recruiter' },
    { phone: '9876543211', name: 'Priya Nair (FreshMart)', role: 'recruiter' },
    { phone: '9876543212', name: 'Vikram Singh (Metro Logistics)', role: 'recruiter' },
    { phone: '9876543213', name: 'Meena Patel (GreenPark Homes)', role: 'recruiter' },
  ]);

  const [ramesh, suresh, anita, deepak] = await User.create([
    {
      phone: '9123456780',
      name: 'Ramesh Kumar',
      role: 'worker',
      skills: ['Cook', 'Helper'],
      experience: '1-2 years',
      preferredArea: 'Indiranagar, Bengaluru',
      availability: 'Full-time',
      languages: ['Hindi', 'Kannada'],
      bio: 'Sample profile details — replace these with your own information.',
      profileIsSample: true,
    },
    {
      phone: '9123456781',
      name: 'Suresh Yadav',
      role: 'worker',
      skills: ['Driver'],
      experience: '3-5 years',
      preferredArea: 'Indiranagar, Bengaluru',
      availability: 'Full-time',
      languages: ['Hindi'],
      bio: 'Sample profile details — replace these with your own information.',
      profileIsSample: true,
    },
    {
      phone: '9123456782',
      name: 'Anita Devi',
      role: 'worker',
      skills: ['Cleaner', 'Helper'],
      experience: 'Fresher',
      preferredArea: 'Indiranagar, Bengaluru',
      availability: 'Part-time',
      languages: ['Hindi', 'English'],
      bio: 'Sample profile details — replace these with your own information.',
      profileIsSample: true,
    },
    {
      phone: '9123456783',
      name: 'Deepak Verma',
      role: 'worker',
      skills: ['Delivery', 'Driver'],
      experience: '1-2 years',
      preferredArea: 'Indiranagar, Bengaluru',
      availability: 'Full-time',
      languages: ['Hindi', 'English'],
      bio: 'Sample profile details — replace these with your own information.',
      profileIsSample: true,
    },
  ]);

  // Center demo coordinates: Indiranagar, Bengaluru (12.9716, 77.6412)
  const [
    openCookJob,
    openGuardJob,
    openHelperJob,
    openDeliveryJob,
    openElectricianJob,
    openFarCleanerJob,
    openVeryFarDriverJob,
    inProgressPlumberJob,
    completedCookJob,
    completedDriverJob,
  ] = await Job.create([
    {
      recruiter: rajesh._id,
      typeOfWork: 'Cook',
      description: 'Need an experienced South & North Indian breakfast and lunch cook.',
      address: '100 Feet Road, Indiranagar, Bengaluru',
      location: { type: 'Point', coordinates: [77.6408, 12.9784] }, // ~0.8 km
      wageAmount: 18000,
      wageUnit: 'per_month',
      timing: '7 AM - 3 PM',
      jobDate: futureDate(1),
      duration: '15 days',
      status: 'open',
    },
    {
      recruiter: priya._id,
      typeOfWork: 'Security Guard',
      description: 'Night shift gate security for grocery store & warehouse.',
      address: 'Domlur Layout, Bengaluru',
      location: { type: 'Point', coordinates: [77.6387, 12.961] }, // ~1.2 km
      wageAmount: 20000,
      wageUnit: 'per_month',
      timing: '8 PM - 6 AM',
      jobDate: futureDate(1),
      duration: '1 month',
      status: 'open',
    },
    {
      recruiter: priya._id,
      typeOfWork: 'Helper',
      description: 'Loading, unloading, and shelving grocery stock.',
      address: 'Ulsoor Lake Road, Bengaluru',
      location: { type: 'Point', coordinates: [77.622, 12.979] }, // ~2.2 km
      wageAmount: 16000,
      wageUnit: 'per_month',
      timing: '9 AM - 6 PM',
      jobDate: futureDate(2),
      duration: '5 days',
      status: 'open',
    },
    {
      recruiter: rajesh._id,
      typeOfWork: 'Delivery',
      description: 'Lunch tiffin parcel delivery within 3 km (cycle or scooter).',
      address: '12th Main, HAL 2nd Stage, Indiranagar',
      location: { type: 'Point', coordinates: [77.646, 12.968] }, // ~0.6 km
      wageAmount: 17000,
      wageUnit: 'per_month',
      timing: '11 AM - 4 PM',
      jobDate: futureDate(1),
      duration: '10 days',
      status: 'open',
    },
    {
      recruiter: meena._id,
      typeOfWork: 'Electrician',
      description: 'Fix 3 ceiling fans and kitchen switchboard wiring.',
      address: 'Cambridge Layout, Halasuru, Bengaluru',
      location: { type: 'Point', coordinates: [77.6295, 12.9692] }, // ~1.3 km
      wageAmount: 25000,
      wageUnit: 'per_month',
      timing: '10 AM - 2 PM',
      jobDate: futureDate(2),
      duration: '1 day',
      status: 'open',
    },
    {
      recruiter: vikram._id,
      typeOfWork: 'Cleaner',
      description: 'Deep cleaning office floor (appears at 6+ km radius, hidden at 5 km).',
      address: 'Koramangala 4th Block, Bengaluru',
      location: { type: 'Point', coordinates: [77.6245, 12.9279] }, // ~5.2 km
      wageAmount: 15000,
      wageUnit: 'per_month',
      timing: '10 AM - 4 PM',
      jobDate: futureDate(3),
      duration: '1 day',
      status: 'open',
    },
    {
      recruiter: vikram._id,
      typeOfWork: 'Driver',
      description: 'Tempo delivery driver across Whitefield industrial area.',
      address: 'ITPL Main Road, Whitefield, Bengaluru',
      location: { type: 'Point', coordinates: [77.7499, 12.9698] }, // ~11.8 km
      wageAmount: 22000,
      wageUnit: 'per_month',
      timing: '8 AM - 7 PM',
      jobDate: futureDate(2),
      duration: '10 days',
      status: 'open',
    },
    {
      recruiter: meena._id,
      typeOfWork: 'Plumber',
      description: 'Bathroom pipeline repair at GreenPark Apartments.',
      address: 'CMH Road, Indiranagar, Bengaluru',
      location: { type: 'Point', coordinates: [77.643, 12.978] },
      wageAmount: 24000,
      wageUnit: 'per_month',
      timing: '10 AM - 1 PM',
      jobDate: futureDate(0),
      duration: '1 day',
      status: 'in_progress',
    },
    {
      recruiter: rajesh._id,
      typeOfWork: 'Cook',
      description: 'Evening kitchen helper and tandoor prep.',
      address: '12th Main, Indiranagar, Bengaluru',
      location: { type: 'Point', coordinates: [77.644, 12.972] },
      wageAmount: 18000,
      wageUnit: 'per_month',
      timing: '4 PM - 11 PM',
      jobDate: pastDate(10),
      duration: '7 days',
      status: 'completed',
    },
    {
      recruiter: vikram._id,
      typeOfWork: 'Driver',
      description: 'Local parcel van delivery in central Bengaluru.',
      address: 'MG Road, Bengaluru',
      location: { type: 'Point', coordinates: [77.6066, 12.9756] },
      wageAmount: 22000,
      wageUnit: 'per_month',
      timing: '9 AM - 6 PM',
      jobDate: pastDate(6),
      duration: '5 days',
      status: 'completed',
    },
  ]);

  const apps = await Application.create([
    // Ramesh's applications
    { job: openCookJob._id, worker: ramesh._id, status: 'shortlisted' },
    { job: openHelperJob._id, worker: ramesh._id, status: 'applied' },
    { job: completedCookJob._id, worker: ramesh._id, status: 'completed' },
    // Deepak's applications (also applied to openCookJob so recruiter sees multiple applicants!)
    { job: openCookJob._id, worker: deepak._id, status: 'applied' },
    { job: inProgressPlumberJob._id, worker: deepak._id, status: 'hired' },
    // Suresh's applications
    { job: openGuardJob._id, worker: suresh._id, status: 'applied' },
    { job: completedDriverJob._id, worker: suresh._id, status: 'completed' },
  ]);

  const ratings = await Rating.create([
    {
      job: completedCookJob._id,
      fromUser: rajesh._id,
      toUser: ramesh._id,
      stars: 5,
      comment: 'Very punctual, clean work, and handled rush hours well.',
    },
    {
      job: completedCookJob._id,
      fromUser: ramesh._id,
      toUser: rajesh._id,
      stars: 5,
      comment: 'Paid full wage on time every day.',
    },
    {
      job: completedDriverJob._id,
      fromUser: vikram._id,
      toUser: suresh._id,
      stars: 4,
      comment: 'Reliable driver and careful with fragile boxes.',
    },
    {
      job: completedDriverJob._id,
      fromUser: suresh._id,
      toUser: vikram._id,
      stars: 4,
      comment: 'Good supervisor and clear route instructions.',
    },
  ]);

  await Promise.all([
    recalculateUserRating(rajesh._id),
    recalculateUserRating(priya._id),
    recalculateUserRating(vikram._id),
    recalculateUserRating(meena._id),
    recalculateUserRating(ramesh._id),
    recalculateUserRating(suresh._id),
    recalculateUserRating(deepak._id),
  ]);

  const ai = getActiveAiInfo();
  let chunkCount = 0;
  if (ai.provider) {
    try {
      for (const worker of [ramesh, suresh, anita, deepak]) {
        await indexProfileChunk(worker._id);
      }
      for (const app of apps) {
        await indexApplicationChunk(app._id);
        if (app.status === 'completed') {
          await indexCompletedJobChunk(app.job, app.worker);
        }
      }
      for (const r of ratings) {
        await indexRatingChunk(r._id);
      }
      chunkCount = await Chunk.countDocuments();
    } catch (err) {
      console.warn('[Seed] AI embedding skipped/partial:', err.message);
    }
  }

  return {
    seeded: true,
    users: 8,
    jobs: 10,
    applications: apps.length,
    ratings: ratings.length,
    chunks: chunkCount,
  };
}

import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Chunk } from '../models/Chunk.js';
import { Job } from '../models/Job.js';
import { Rating } from '../models/Rating.js';
import { User } from '../models/User.js';
import { embedText } from './aiService.js';

const RAG_CHUNK_SCHEMA_VERSION = 2;

function formatWageUnit(unit) {
  if (unit === 'per_hour') return 'per hour';
  if (unit === 'per_job') return 'per job';
  if (unit === 'per_month') return 'per month';
  if (unit === 'per_year') return 'per year';
  return 'per day';
}

function formatJobDetails(job) {
  const sections = [
    job.jobSector === 'it' && `IT role: ${job.itRole || job.typeOfWork}`,
    job.jobSector === 'it' && job.technologySkills?.length && `Technology skills: ${job.technologySkills.join(', ')}`,
    job.jobSector === 'it' && job.requiredExperience && `Required experience: ${job.requiredExperience}`,
    job.description && `Overview: ${job.description}`,
    job.responsibilities && `Responsibilities: ${job.responsibilities}`,
    job.requirements && `Requirements: ${job.requirements}`,
    job.benefits && `Benefits: ${job.benefits}`,
  ].filter(Boolean);
  return sections.length ? ` Job details: ${sections.join('; ')}.` : '';
}

function formatDateShort(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Upsert a chunk document and compute its embedding on write.
 */
async function upsertChunk({ userId, sourceType, sourceId, text, metadata = {} }) {
  const embedding = await embedText(text);
  return Chunk.findOneAndUpdate(
    { userId, sourceType, sourceId },
    {
      $set: {
        userId,
        sourceType,
        sourceId,
        text,
        embedding,
        metadata: { ...metadata, schemaVersion: RAG_CHUNK_SCHEMA_VERSION },
      },
    },
    { upsert: true, new: true }
  );
}

/**
 * Index or update an Application chunk for the worker.
 * Called on apply and whenever recruiter changes application status.
 */
export async function indexApplicationChunk(applicationId) {
  const app = await Application.findById(applicationId)
    .populate({
      path: 'job',
      populate: { path: 'recruiter', select: 'name' },
    })
    .populate('worker', 'name');

  if (!app || !app.job) return null;

  const job = app.job;
  const recruiterName = job.recruiter?.name || 'a recruiter';
  const dateStr = formatDateShort(job.jobDate);
  const feedback = app.rejectionFeedback ? ` Recruiter feedback: ${app.rejectionFeedback}.` : '';
  const scheduleInfo = [
    job.employmentType === 'part_time' ? 'part-time' : 'full-time',
    job.workingHoursPerDay && `${job.workingHoursPerDay} hrs/day`,
    job.workingDaysPerWeek && `${job.workingDaysPerWeek} days/week`,
  ].filter(Boolean).join(', ');
  const text = `Applied to ${job.typeOfWork} job at ${job.address} with ${recruiterName}, Rs ${job.wageAmount} ${formatWageUnit(job.wageUnit)}. Employment: ${scheduleInfo}. Timing: ${job.timing}${dateStr ? ` on ${dateStr}` : ''}, Duration: ${job.duration}.${formatJobDetails(job)} Application status: ${app.status}.${feedback}`;

  return upsertChunk({
    userId: app.worker._id,
    sourceType: 'application',
    sourceId: app._id,
    text,
    metadata: {
      jobId: job._id.toString(),
      jobType: job.typeOfWork,
      status: app.status,
      wageAmount: job.wageAmount,
    },
  });
}

/**
 * Index a Rating chunk for the recipient (toUser).
 */
export async function indexRatingChunk(ratingId) {
  const rating = await Rating.findById(ratingId)
    .populate('job', 'typeOfWork address')
    .populate('fromUser', 'name role');

  if (!rating || !rating.job) return null;

  const fromName = rating.fromUser?.name || 'a user';
  const commentPart = rating.comment ? ` Comment: ${rating.comment}.` : '';
  const text = `Received ${rating.stars} out of 5 stars rating from ${fromName} for ${rating.job.typeOfWork} job at ${rating.job.address}.${commentPart}`;

  return upsertChunk({
    userId: rating.toUser,
    sourceType: 'rating',
    sourceId: rating._id,
    text,
    metadata: {
      jobId: rating.job._id.toString(),
      stars: rating.stars,
      fromUserName: fromName,
    },
  });
}

/**
 * Index a completed Job chunk for the hired worker (and recruiter summary).
 */
export async function indexCompletedJobChunk(jobId, workerId) {
  const job = await Job.findById(jobId).populate('recruiter', 'name');
  if (!job || !workerId) return null;

  const recruiterName = job.recruiter?.name || 'a recruiter';
  const dateStr = formatDateShort(job.jobDate);
  const scheduleInfo = [
    job.employmentType === 'part_time' ? 'part-time' : 'full-time',
    job.workingHoursPerDay && `${job.workingHoursPerDay} hrs/day`,
    job.workingDaysPerWeek && `${job.workingDaysPerWeek} days/week`,
  ].filter(Boolean).join(', ');
  const text = `Completed ${job.typeOfWork} job at ${job.address} for ${recruiterName}, earning Rs ${job.wageAmount} ${formatWageUnit(job.wageUnit)}. Employment: ${scheduleInfo}. Duration: ${job.duration}${dateStr ? ` (${dateStr})` : ''}.${formatJobDetails(job)} Job status: completed.`;

  return upsertChunk({
    userId: workerId,
    sourceType: 'job',
    sourceId: job._id,
    text,
    metadata: {
      jobId: job._id.toString(),
      jobType: job.typeOfWork,
      status: job.status,
      wageAmount: job.wageAmount,
    },
  });
}

/**
 * Tokenize query and compute lexical overlap score [0, 1] for hybrid reranking.
 */
function computeKeywordOverlap(query, text) {
  const stopWords = new Set([
    'what', 'is', 'my', 'the', 'are', 'near', 'me', 'with', 'about', 'how',
    'did', 'was', 'for', 'and', 'last', 'any', 'have', 'which', 'of', 'those',
    'in', 'on', 'to', 'a', 'an', 'do', 'i', 'get', 'got',
  ]);
  const tokenize = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1 && !stopWords.has(w));

  const qTokens = tokenize(query);
  if (qTokens.length === 0) return { score: 0, matchedWords: [] };

  const tLower = String(text || '').toLowerCase();
  let matches = 0;
  const matchedWords = [];
  for (const token of qTokens) {
    if (tLower.includes(token)) {
      matches += 1;
      matchedWords.push(token);
    }
  }
  return {
    score: matches / qTokens.length,
    matchedWords,
  };
}

/**
 * Retrieve and rerank chunks strictly filtered to the authenticated userId.
 * Uses MongoDB Atlas $vectorSearch with a mandatory userId pre-filter, with a safe
 * user-filtered cosine fallback if running against local MongoDB without Atlas Search.
 */
export async function retrieveUserChunks({ userId, queryText, topK }) {
  const k = Math.min(Math.max(Number(topK || process.env.RAG_TOP_K || 5), 1), 10);
  const numCandidates = Number(process.env.RAG_CANDIDATES) || 40;
  const minScore = Number(process.env.RAG_MIN_SCORE) || 0.25;
  const indexName = process.env.ATLAS_VECTOR_INDEX_NAME || 'chunk_vector_index';
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const queryVector = await embedText(queryText);

  let rawCandidates = [];
  let retrievalMode = 'atlas_vector_search';

  try {
    rawCandidates = await Chunk.aggregate([
      {
        $vectorSearch: {
          index: indexName,
          path: 'embedding',
          queryVector,
          numCandidates,
          limit: Math.max(k * 2, 10),
          filter: { userId: userObjectId },
        },
      },
      {
        $project: {
          userId: 1,
          sourceType: 1,
          sourceId: 1,
          text: 1,
          metadata: 1,
          updatedAt: 1,
          vectorScore: { $meta: 'vectorSearchScore' },
        },
      },
    ]);
  } catch (err) {
    console.warn('[RAG] Atlas vector search failed; using user-filtered cosine fallback:', err.message);
    retrievalMode = 'user_filtered_cosine_fallback';
    const userChunks = await Chunk.find({ userId: userObjectId })
      .select('userId sourceType sourceId text metadata updatedAt embedding')
      .lean();

    rawCandidates = userChunks
      .map((doc) => ({
        _id: doc._id,
        userId: doc.userId,
        sourceType: doc.sourceType,
        sourceId: doc.sourceId,
        text: doc.text,
        metadata: doc.metadata,
        updatedAt: doc.updatedAt,
        vectorScore: cosineSimilarity(queryVector, doc.embedding),
      }))
      .sort((a, b) => b.vectorScore - a.vectorScore)
      .slice(0, Math.max(k * 2, 10));
  }

  // Hybrid Reranking: vector similarity (75%) + keyword overlap (15%) + recency (10%)
  const now = Date.now();
  const qLower = String(queryText || '').toLowerCase();

  const reranked = rawCandidates
    .map((chunk) => {
      const { score: keywordScore, matchedWords } = computeKeywordOverlap(queryText, chunk.text);
      const ageDays = Math.max(0, (now - new Date(chunk.updatedAt || now).getTime()) / 86400000);
      const recencyScore = Math.exp(-ageDays / 30);

      // Intent alignment boost
      let intentBoost = 0;
      if (qLower.includes('rating') || qLower.includes('star') || qLower.includes('review')) {
        if (chunk.sourceType === 'rating' || chunk.sourceType === 'profile') intentBoost = 0.08;
      } else if (qLower.includes('application') || qLower.includes('applied') || qLower.includes('shortlist') || qLower.includes('status')) {
        if (chunk.sourceType === 'application') intentBoost = 0.08;
      } else if (qLower.includes('completed') || qLower.includes('past') || qLower.includes('worked')) {
        if (chunk.sourceType === 'job') intentBoost = 0.08;
      }

      const rerankScore =
        0.75 * (chunk.vectorScore || 0) +
        0.15 * keywordScore +
        0.1 * recencyScore +
        intentBoost;

      const reasons = [
        `semantic similarity ${(chunk.vectorScore || 0).toFixed(3)}`,
        matchedWords.length > 0 ? `matched terms: ${matchedWords.join(', ')}` : 'no exact keyword overlap',
        intentBoost > 0 ? `matches ${chunk.sourceType} intent` : null,
        `recency weight ${recencyScore.toFixed(2)}`,
      ].filter(Boolean);

      return {
        _id: chunk._id.toString(),
        sourceType: chunk.sourceType,
        sourceId: chunk.sourceId.toString(),
        text: chunk.text,
        vectorScore: Number((chunk.vectorScore || 0).toFixed(4)),
        keywordScore: Number(keywordScore.toFixed(4)),
        rerankScore: Number(rerankScore.toFixed(4)),
        whySelected: reasons.join('; '),
        updatedAt: chunk.updatedAt,
      };
    })
    .filter((c) => c.vectorScore >= minScore || c.rerankScore >= minScore + 0.05)
    .sort((a, b) => b.rerankScore - a.rerankScore)
    .slice(0, k);

  const totalUserChunks = await Chunk.countDocuments({ userId: userObjectId });

  return {
    chunks: reranked,
    retrievalMode,
    totalUserChunks,
    filteredOutCount: Math.max(0, totalUserChunks - reranked.length),
  };
}

/**
 * Index or update the user's own Profile Builder chunk for RAG.
 */
export async function indexProfileChunk(userId) {
  const user = await User.findById(userId).lean();
  if (!user) return null;

  const parts = [`Profile of ${user.name} (${user.role}).`];
  if (user.skills?.length) parts.push(`Skills: ${user.skills.join(', ')}.`);
  if (user.experience) parts.push(`Experience: ${user.experience}.`);
  if (user.preferredArea) parts.push(`Preferred work area: ${user.preferredArea}.`);
  if (user.availability) parts.push(`Availability: ${user.availability}.`);
  if (user.languages?.length) parts.push(`Languages: ${user.languages.join(', ')}.`);
  if (user.bio) parts.push(`About: ${user.bio}.`);
  if (user.ratingCount > 0) {
    parts.push(
      `Average rating: ${Number(user.averageRating).toFixed(1)} out of 5 from ${user.ratingCount} ratings.`
    );
  } else {
    parts.push('No ratings yet; this user is new to the platform.');
  }

  return upsertChunk({
    userId: user._id,
    sourceType: 'profile',
    sourceId: user._id,
    text: parts.join(' '),
    metadata: {
      skills: user.skills || [],
      preferredArea: user.preferredArea || '',
    },
  });
}

/**
 * Index missing or stale worker records when a previous write-time embedding failed.
 */
export async function syncUserChunks(userId) {
  const [user, applications, ratings, existingChunks] = await Promise.all([
    User.findById(userId).lean(),
    Application.find({ worker: userId }).select('_id job status updatedAt').lean(),
    Rating.find({ toUser: userId }).select('_id updatedAt').lean(),
    Chunk.find({ userId }).select('sourceType sourceId updatedAt metadata').lean(),
  ]);
  if (!user) return 0;

  const chunksBySource = new Map(
    existingChunks.map((chunk) => [
      `${chunk.sourceType}:${chunk.sourceId.toString()}`,
      chunk,
    ])
  );
  const needsIndex = (sourceType, sourceId, sourceUpdatedAt) => {
    const chunk = chunksBySource.get(`${sourceType}:${sourceId.toString()}`);
    return (
      !chunk ||
      chunk.metadata?.schemaVersion !== RAG_CHUNK_SCHEMA_VERSION ||
      !chunk.updatedAt ||
      (sourceUpdatedAt && new Date(sourceUpdatedAt) > new Date(chunk.updatedAt))
    );
  };
  let indexed = 0;
  if (needsIndex('profile', user._id, user.updatedAt)) {
    await indexProfileChunk(userId);
    indexed += 1;
  }

  for (const application of applications) {
    if (needsIndex('application', application._id, application.updatedAt)) {
      await indexApplicationChunk(application._id);
      indexed += 1;
    }
  }

  const completedJobIds = applications
    .filter((application) => application.status === 'completed')
    .map((application) => application.job);
  const completedJobs = completedJobIds.length
    ? await Job.find({ _id: { $in: completedJobIds }, status: 'completed' })
        .select('_id updatedAt')
        .lean()
    : [];
  for (const job of completedJobs) {
    if (needsIndex('job', job._id, job.updatedAt)) {
      await indexCompletedJobChunk(job._id, userId);
      indexed += 1;
    }
  }

  for (const rating of ratings) {
    if (needsIndex('rating', rating._id, rating.updatedAt)) {
      await indexRatingChunk(rating._id);
      indexed += 1;
    }
  }

  return indexed;
}

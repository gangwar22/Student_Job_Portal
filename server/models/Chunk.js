import mongoose from 'mongoose';

export const CHUNK_SOURCE_TYPES = ['job', 'application', 'rating', 'profile'];

const chunkSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      required: true,
      enum: CHUNK_SOURCE_TYPES,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

// Ensures each source record for a user maps to one up-to-date chunk
chunkSchema.index({ userId: 1, sourceType: 1, sourceId: 1 }, { unique: true });

export const Chunk = mongoose.model('Chunk', chunkSchema);

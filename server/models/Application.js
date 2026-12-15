import mongoose from 'mongoose';

export const APPLICATION_STATUSES = [
  'applied',
  'shortlisted',
  'rejected',
  'hired',
  'completed',
];

const applicationSchema = new mongoose.Schema(
  {
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
      index: true,
    },
    worker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'applied',
    },
    rejectionFeedback: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  { timestamps: true }
);

// Prevent duplicate applications from the same worker for the same job
applicationSchema.index({ job: 1, worker: 1 }, { unique: true });

export const Application = mongoose.model('Application', applicationSchema);

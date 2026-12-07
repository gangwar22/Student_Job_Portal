import mongoose from 'mongoose';

export const JOB_STATUSES = ['open', 'in_progress', 'completed', 'closed'];
export const WAGE_UNITS = ['per_day', 'per_hour', 'per_job'];

const jobSchema = new mongoose.Schema(
  {
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    typeOfWork: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 250,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Coordinates must be [longitude, latitude]',
        },
      },
    },
    wageAmount: {
      type: Number,
      required: true,
      min: [1, 'Wage amount must be a positive number'],
    },
    wageUnit: {
      type: String,
      required: true,
      enum: WAGE_UNITS,
      default: 'per_day',
    },
    timing: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    jobDate: {
      type: Date,
      required: true,
    },
    duration: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    status: {
      type: String,
      enum: JOB_STATUSES,
      default: 'open',
      index: true,
    },
  },
  { timestamps: true }
);

// 2dsphere index for fast GeoJSON nearby-job queries
jobSchema.index({ location: '2dsphere' });
jobSchema.index({ status: 1, typeOfWork: 1 });

export const Job = mongoose.model('Job', jobSchema);

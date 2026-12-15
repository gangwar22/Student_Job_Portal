import mongoose from 'mongoose';

export const JOB_STATUSES = ['open', 'in_progress', 'completed', 'closed'];
export const WAGE_UNITS = ['per_day', 'per_month', 'per_year'];
export const LEGACY_WAGE_UNITS = ['per_hour', 'per_job'];
export const ALL_WAGE_UNITS = [...WAGE_UNITS, ...LEGACY_WAGE_UNITS];
export const EMPLOYMENT_TYPES = ['full_time', 'part_time'];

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
    jobSector: {
      type: String,
      enum: ['general', 'it'],
      default: 'general',
      index: true,
    },
    itRole: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    technologySkills: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      default: [],
      validate: {
        validator: (skills) => skills.length <= 20,
        message: 'A job can list up to 20 technology skills.',
      },
    },
    requiredExperience: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    responsibilities: {
      type: String,
      trim: true,
      maxlength: 1200,
      default: '',
    },
    requirements: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    benefits: {
      type: String,
      trim: true,
      maxlength: 1000,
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
      enum: ALL_WAGE_UNITS,
      default: 'per_month',
    },
    employmentType: {
      type: String,
      required: true,
      enum: EMPLOYMENT_TYPES,
      default: 'full_time',
    },
    workingHoursPerDay: {
      type: Number,
      min: [0.5, 'Working hours per day must be at least 0.5'],
      max: [24, 'Working hours per day cannot exceed 24'],
      default: null,
    },
    workingDaysPerWeek: {
      type: Number,
      min: [1, 'Working days per week must be between 1 and 7'],
      max: [7, 'Working days per week must be between 1 and 7'],
      default: null,
      validate: {
        validator: (days) => days === null || Number.isInteger(days),
        message: 'Working days per week must be a whole number.',
      },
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
    durationMonths: {
      type: Number,
      min: [1, 'Duration must be at least one month'],
      default: null,
      validate: {
        validator: (months) => months === null || Number.isInteger(months),
        message: 'Duration in months must be a whole number.',
      },
    },
    durationDays: {
      type: Number,
      min: [1, 'Duration must be at least one day'],
      default: null,
      validate: {
        validator: (days) => days === null || Number.isInteger(days),
        message: 'Duration in days must be a whole number.',
      },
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

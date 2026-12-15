import mongoose from 'mongoose';

const resumeFileSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true, maxlength: 255 },
    contentType: { type: String, enum: ['application/pdf'], default: 'application/pdf' },
    data: { type: Buffer, required: true, select: false },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Phone must be a valid 10-digit Indian mobile number'],
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    role: {
      type: String,
      required: true,
      enum: ['worker', 'recruiter', 'admin'],
      immutable: true, // One phone number = one account = one role
    },
    // Student / Worker Profile Builder fields
    skills: {
      type: [String],
      default: [],
    },
    profileIsSample: {
      type: Boolean,
      default: false,
    },
    linkedinUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    githubUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    portfolioUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    resumeFile: {
      type: resumeFileSchema,
      default: undefined,
    },
    experience: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    preferredArea: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    availability: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    languages: {
      type: [String],
      default: [],
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);

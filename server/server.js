import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import ratingRoutes from './routes/ratingRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { getActiveAiInfo } from './services/aiService.js';
import { seedDatabase } from './services/seedService.js';
import { Job } from './models/Job.js';

const app = express();
const PORT = process.env.PORT || 5001;

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

app.get('/api/health', (req, res) => {
  const ai = getActiveAiInfo();
  res.json({
    status: 'ok',
    service: 'rozgar-api',
    otpProvider: process.env.OTP_PROVIDER || 'demo',
    aiConfigured: Boolean(ai.provider),
    aiProvider: ai.provider,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/ratings', ratingRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/admin', adminRoutes);

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
  console.error('[Server Error]', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal server error.',
  });
});

connectDB(process.env.MONGODB_URI)
  .then(async () => {
    await Job.init();
    try {
      const seedResult = await seedDatabase({ forceReset: false });
      if (seedResult.seeded) {
        console.log('[Auto-Seed] Initialized MongoDB with demo data:', seedResult);
      }
    } catch (seedErr) {
      console.warn('[Auto-Seed] Skipped:', seedErr.message);
    }
    app.listen(PORT, () => {
      console.log(`Rozgar server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });

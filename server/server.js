import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { closeDB, connectDB } from './config/db.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/authRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import ratingRoutes from './routes/ratingRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { getActiveAiInfo } from './services/aiService.js';
import { seedDatabase } from './services/seedService.js';
import { Job } from './models/Job.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';

function validateProductionEnv() {
  if (!isProd) return;

  const jwtSecret = String(process.env.JWT_SECRET || '').trim();
  if (
    !jwtSecret ||
    jwtSecret.length < 32 ||
    jwtSecret === 'replace_with_a_strong_random_secret_min_32_chars'
  ) {
    throw new Error(
      'JWT_SECRET must be set to a strong random string (at least 32 characters) in production.'
    );
  }

  if (!String(process.env.ADMIN_PASSKEY || '').trim()) {
    console.warn('[Security] ADMIN_PASSKEY is not set; /api/admin/login will return 503.');
  } else if (process.env.ADMIN_PASSKEY === 'rozgar-admin-2026') {
    console.warn('[Security] Change the default ADMIN_PASSKEY before exposing /admin publicly.');
  }

  if ((process.env.OTP_PROVIDER || 'demo').toLowerCase().trim() !== 'twilio') {
    console.warn(
      '[Auth] OTP_PROVIDER is not set to "twilio"; demo OTP mode is active and returns OTP codes in API responses.'
    );
  }
}

function getAllowedOrigins() {
  const raw = process.env.CLIENT_URL || 'http://localhost:5173';
  const origins = raw
    .split(',')
    .map((origin) => origin.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, ''))
    .filter(Boolean);
  if (process.env.ALLOW_VERCEL_ORIGINS !== 'false' && !origins.includes('https://*.vercel.app')) {
    origins.push('https://*.vercel.app');
  }
  if (!origins.includes('http://localhost:5173')) {
    origins.push('http://localhost:5173');
  }
  return origins;
}

function isOriginAllowed(origin, allowed) {
  const cleanOrigin = String(origin || '').trim().replace(/\/+$/, '');
  if (!cleanOrigin) return true;
  if (allowed.includes('*') || allowed.includes(cleanOrigin)) return true;

  return allowed.some((pattern) => {
    if (!pattern.includes('*')) return false;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`).test(cleanOrigin);
  });
}

validateProductionEnv();

const app = express();
const PORT = process.env.PORT || 5001;
const allowedOrigins = getAllowedOrigins();

if (isProd || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'blob:'],
        workerSrc: ["'self'", 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        connectSrc: [
          "'self'",
          ...allowedOrigins,
          'https://nominatim.openstreetmap.org',
          'https://photon.komoot.io',
          'https://huggingface.co',
          'https://*.huggingface.co',
          'https://*.hf.co',
          'https://cdn.jsdelivr.net',
        ],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin, allowedOrigins)) {
        return callback(null, true);
      }
      return callback(Object.assign(new Error('Origin not allowed by CORS.'), { status: 403 }));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(morgan(isProd ? 'combined' : 'dev'));

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many API requests. Please slow down and try again shortly.',
});
const otpLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Too many OTP requests. Please wait a few minutes before retrying.',
});
const adminLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many admin login attempts. Please wait 15 minutes and try again.',
});
const assistantLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: 'Too many Ask Rozgar requests. Please wait a moment and try again.',
});

app.use('/api', apiLimiter);
app.use('/api/auth/send-otp', otpLimiter);
app.use('/api/auth/verify-otp', otpLimiter);
app.use('/api/admin/login', adminLoginLimiter);
app.use('/api/assistant/ask', assistantLimiter);

app.get('/api/health', (req, res) => {
  const ai = getActiveAiInfo();
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? 'ok' : 'degraded',
    service: 'rozgar-api',
    environment: process.env.NODE_ENV || 'development',
    db: dbConnected ? 'connected' : 'disconnected',
    otpProvider: process.env.OTP_PROVIDER || 'demo',
    aiConfigured: Boolean(ai.provider),
    aiProvider: ai.provider,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/ratings', ratingRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

const clientDistDir = path.resolve(__dirname, '../client/dist');
const clientIndexFile = path.join(clientDistDir, 'index.html');
if (process.env.SERVE_CLIENT !== 'false' && fs.existsSync(clientIndexFile)) {
  app.use(
    express.static(clientDistDir, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    })
  );

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(clientIndexFile);
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      service: 'rozgar-api',
      status: 'ok',
      health: '/api/health',
    });
  });

  app.use((req, res) => {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
  });
}

app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  console.error('[Server Error]', err);
  const status = err.status || 500;
  const message =
    isProd && status >= 500 ? 'Internal server error.' : err.message || 'Internal server error.';
  return res.status(status).json({ error: message });
});

let httpServer;

connectDB(process.env.MONGODB_URI)
  .then(async () => {
    await Job.init();
    const shouldAutoSeed =
      process.env.AUTO_SEED === 'true' || (!isProd && process.env.AUTO_SEED !== 'false');
    if (shouldAutoSeed) {
      try {
        const seedResult = await seedDatabase({ forceReset: false });
        if (seedResult.seeded) {
          console.log('[Auto-Seed] Initialized MongoDB with demo data:', seedResult);
        }
      } catch (seedErr) {
        console.warn('[Auto-Seed] Skipped:', seedErr.message);
      }
    }
    httpServer = app.listen(PORT, () => {
      console.log(`Rozgar server running on http://localhost:${PORT} (${isProd ? 'production' : 'development'})`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });

async function shutdown(signal) {
  console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await closeDB();
  process.exit(0);
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

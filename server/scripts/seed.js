import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { getActiveAiInfo } from '../services/aiService.js';
import { seedDatabase } from '../services/seedService.js';

async function runSeed() {
  await connectDB(process.env.MONGODB_URI);

  console.log('Resetting and seeding sample data into MongoDB...');
  const result = await seedDatabase({ forceReset: true });

  const ai = getActiveAiInfo();
  if (!ai.provider) {
    console.warn(
      'WARNING: No AI API key found in server/.env. ' +
        'Sample records were saved; worker RAG chunks will be indexed after an AI key is configured.'
    );
  }

  console.log('\n--- Seed Complete ---');
  console.log(result);
  console.log('\nDemo Accounts (OTP_PROVIDER=demo shows OTP code on screen):');
  console.log('  Recruiter 1: 9876543210 (Rajesh Sharma - Sharma Dhaba)');
  console.log('  Recruiter 2: 9876543211 (Priya Nair - FreshMart)');
  console.log('  Recruiter 3: 9876543212 (Vikram Singh - Metro Logistics)');
  console.log('  Recruiter 4: 9876543213 (Meena Patel - GreenPark Homes)');
  console.log('  Worker 1:    9123456780 (Ramesh Kumar - shortlisted Cook, 5.0 rating)');
  console.log('  Worker 2:    9123456781 (Suresh Yadav - Driver, 4.0 rating)');
  console.log('  Worker 3:    9123456782 (Anita Devi - New user, 0 ratings)');
  console.log('  Worker 4:    9123456783 (Deepak Verma - hired Plumber, New)');
  console.log('Demo Coordinates (Indiranagar, Bengaluru): lat=12.9716, lng=77.6412');

  await mongoose.disconnect();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

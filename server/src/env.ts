import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required in .env file'),
  GEMINI_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GOOGLE_MAPS_SERVER_API_KEY: z.string().optional().default(''),
  AI_INPUT_COST_PER_M: z.coerce.number().min(0).default(0),
  AI_OUTPUT_COST_PER_M: z.coerce.number().min(0).default(0),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
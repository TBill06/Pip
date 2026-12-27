import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText, Output } from 'ai';
import { z } from 'zod';
import { env } from '../env.js';

export const AI_TIMEOUT_MS = 10_000;

export function calculateTextCostUsd(inputTokens = 0, outputTokens = 0): number {
  if (env.AI_INPUT_COST_PER_M === 0 && env.AI_OUTPUT_COST_PER_M === 0) return 0;
  const cost =
    (inputTokens / 1_000_000) * env.AI_INPUT_COST_PER_M +
    (outputTokens / 1_000_000) * env.AI_OUTPUT_COST_PER_M;
  return Number(cost.toFixed(6));
}

export function getGoogleProvider() {
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is missing in root .env');
  }
  return createGoogleGenerativeAI({ apiKey: env.GEMINI_API_KEY });
}

export function getLanguageModel() {
  return getGoogleProvider()(env.AI_MODEL);
}

/** Structured-output helper using AI SDK generateText + Output.object(). */
export async function generateStructured<T>(params: {
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  timeoutMs?: number;
}): Promise<{
  data: T;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estCostUsd: number;
}> {
  const startedAt = Date.now();
  const result = await generateText({
    model: getLanguageModel(),
    output: Output.object({ schema: params.schema }),
    system: params.system,
    prompt: params.prompt,
    abortSignal: AbortSignal.timeout(params.timeoutMs ?? AI_TIMEOUT_MS),
  });

  const inputTokens = result.usage?.inputTokens ?? 0;
  const outputTokens = result.usage?.outputTokens ?? 0;
  const latencyMs = Date.now() - startedAt;
  const estCostUsd = calculateTextCostUsd(inputTokens, outputTokens);

  console.log(
    `\n🤖 [AI] model=${env.AI_MODEL} ms=${latencyMs} tokens=${inputTokens}in/${outputTokens}out cost=$${estCostUsd.toFixed(6)}`,
  );
  console.log('🤖 [AI OUTPUT]', JSON.stringify(result.output, null, 2));

  return {
    data: result.output,
    model: env.AI_MODEL,
    latencyMs,
    inputTokens,
    outputTokens,
    estCostUsd,
  };
}

/** Lightweight text-only helper for natural human-sounding narration. */
export async function generateNaturalText(params: {
  system: string;
  prompt: string;
  timeoutMs?: number;
}): Promise<{
  text: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  const result = await generateText({
    model: getLanguageModel(),
    system: params.system,
    prompt: params.prompt,
    abortSignal: AbortSignal.timeout(params.timeoutMs ?? 4_000),
  });

  const inputTokens = result.usage?.inputTokens ?? 0;
  const outputTokens = result.usage?.outputTokens ?? 0;
  const latencyMs = Date.now() - startedAt;
  const text = result.text.trim();

  console.log(
    `💬 [NARRATE] ms=${latencyMs} tokens=${inputTokens}in/${outputTokens}out "${text}"`,
  );
  return { text, inputTokens, outputTokens, latencyMs };
}
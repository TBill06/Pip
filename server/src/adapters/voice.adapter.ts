import { generateSpeech, NoSpeechGeneratedError } from 'ai';
import type { VoiceName, VoicePersona } from '@nav/shared';
import { getGoogleProvider } from './ai.adapter.js';

export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const VOICE_TIMEOUT_MS = 12_000;

export const VOICE_OPTIONS: Array<{ id: VoiceName; label: string; vibe: string }> = [
  { id: 'Sulafat', label: 'Sulafat', vibe: 'Warm & calm' },
  { id: 'Aoede', label: 'Aoede', vibe: 'Breezy & light' },
  { id: 'Puck', label: 'Puck', vibe: 'Upbeat & playful' },
  { id: 'Kore', label: 'Kore', vibe: 'Crisp & direct' },
];

export const PERSONA_STYLES: Record<VoicePersona, { label: string; desc: string }> = {
  copilot: { label: 'Co-Pilot', desc: 'Calm, warm & concise' },
  nl_local: { label: 'NL Local', desc: "Friendly St. John's vibe" },
  unhinged: { label: 'Unhinged', desc: 'Witty shotgun banter' },
};

/**
 * Synthesize speech directly using Vercel AI SDK `generateSpeech` + `google.speech()`.
 * Gemini 3.8 returns a complete playable WAV — zero extra LLM rewrite or header math!
 */
export async function synthesizeSpeech(params: {
  text: string;
  voice: VoiceName;
}): Promise<{
  buffer: Buffer;
  contentType: string;
  model: string;
  byteLength: number;
  latencyMs: number;
}> {
  const startedAt = Date.now();
  const google = getGoogleProvider();

  try {
    const result = await generateSpeech({
      model: google.speech(TTS_MODEL),
      text: params.text.trim(),
      voice: params.voice,
      abortSignal: AbortSignal.timeout(VOICE_TIMEOUT_MS),
    });

    const buffer = Buffer.from(result.audio.uint8Array);
    const contentType = result.audio.mediaType || 'audio/wav';
    const latencyMs = Date.now() - startedAt;

    console.log(
      `🎙️ [TTS] model=${TTS_MODEL} voice=${params.voice} bytes=${buffer.length} ms=${latencyMs}`,
    );

    return {
      buffer,
      contentType,
      model: TTS_MODEL,
      byteLength: buffer.length,
      latencyMs,
    };
  } catch (err) {
    if (NoSpeechGeneratedError.isInstance(err)) {
      console.error('AI_NoSpeechGeneratedError:', err.cause, err.responses);
    }
    throw err;
  }
}
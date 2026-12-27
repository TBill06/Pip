import express, { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { VoiceNameSchema, VoicePersonaSchema } from '@nav/shared';
import {
  PERSONA_STYLES,
  VOICE_OPTIONS,
  synthesizeSpeech,
} from '../adapters/voice.adapter.js';

export const voiceRouter = Router();

// Route-scoped higher limit for base64 voice clips (keeps global API limit tight at 1MB!)
voiceRouter.use(express.json({ limit: '6mb' }));

voiceRouter.get('/options', (_req: Request, res: Response) => {
  res.json({
    voices: VOICE_OPTIONS,
    personas: Object.entries(PERSONA_STYLES).map(([id, meta]) => ({
      id,
      label: meta.label,
      desc: meta.desc,
    })),
  });
});

voiceRouter.post('/speak', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      text: z.string().min(1).max(600),
      voice: VoiceNameSchema.default('Sulafat'),
      persona: VoicePersonaSchema.default('copilot'),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid speech payload' });
    return;
  }

  try {
    const audio = await synthesizeSpeech({ text: parsed.data.text, voice: parsed.data.voice });
    res.setHeader('Content-Type', audio.contentType);
    res.setHeader('X-Voice-Model', audio.model);
    res.setHeader('X-Voice-Latency-Ms', String(audio.latencyMs));
    res.send(audio.buffer);
  } catch (err) {
    console.error('Voice speak failed:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Speech synthesis failed',
    });
  }
});
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CreatePreferenceSchema } from '@nav/shared';
import { pool } from '../db/pool.js';
import { DEMO_USER_ID } from '../services/orchestrator.js';

export const preferencesRouter = Router();

const UpdatePreferenceSchema = z.object({
  value: z.string().min(1).max(200).optional(),
  enabled: z.boolean().optional(),
});

interface PreferenceRow {
  id: string;
  pref_key: string;
  pref_value: string;
  category: string;
  enabled: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapPref(row: PreferenceRow) {
  return {
    id: row.id,
    key: row.pref_key,
    value: row.pref_value,
    category: row.category,
    enabled: row.enabled,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/** GET /api/preferences — list all saved long-term preferences */
preferencesRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query<PreferenceRow>(
      `SELECT * FROM preferences WHERE user_id = $1 ORDER BY created_at DESC`,
      [DEMO_USER_ID],
    );
    res.json({ preferences: result.rows.map(mapPref) });
  } catch (err) {
    console.error('GET /api/preferences failed:', err);
    res.status(500).json({ error: 'Failed to load preferences' });
  }
});

/** POST /api/preferences — create or update an explicit user preference */
preferencesRouter.post('/', async (req: Request, res: Response) => {
  const parsed = CreatePreferenceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preference payload', details: parsed.error.flatten() });
    return;
  }

  try {
    const { key, value, category, enabled } = parsed.data;
    const result = await pool.query<PreferenceRow>(
      `INSERT INTO preferences (user_id, pref_key, pref_value, category, enabled)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, pref_key)
       DO UPDATE SET pref_value = EXCLUDED.pref_value,
                     category = EXCLUDED.category,
                     enabled = EXCLUDED.enabled,
                     updated_at = NOW()
       RETURNING *`,
      [DEMO_USER_ID, key.trim(), value.trim(), category, enabled],
    );
    res.status(201).json({ preference: mapPref(result.rows[0]!) });
  } catch (err) {
    console.error('POST /api/preferences failed:', err);
    res.status(500).json({ error: 'Failed to save preference' });
  }
});

/** PATCH /api/preferences/:id — toggle enabled or edit value */
preferencesRouter.patch('/:id', async (req: Request, res: Response) => {
  const idParsed = z.string().uuid().safeParse(req.params.id);
  const bodyParsed = UpdatePreferenceSchema.safeParse(req.body);
  if (!idParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: 'Invalid preference update' });
    return;
  }

  try {
    const existing = await pool.query<PreferenceRow>(
      `SELECT * FROM preferences WHERE id = $1 AND user_id = $2`,
      [idParsed.data, DEMO_USER_ID],
    );
    if (!existing.rows[0]) {
      res.status(404).json({ error: 'Preference not found' });
      return;
    }

    const nextValue = bodyParsed.data.value ?? existing.rows[0].pref_value;
    const nextEnabled = bodyParsed.data.enabled ?? existing.rows[0].enabled;

    const updated = await pool.query<PreferenceRow>(
      `UPDATE preferences
       SET pref_value = $1, enabled = $2, updated_at = NOW()
       WHERE id = $3 AND user_id = $4
       RETURNING *`,
      [nextValue, nextEnabled, idParsed.data, DEMO_USER_ID],
    );
    res.json({ preference: mapPref(updated.rows[0]!) });
  } catch (err) {
    console.error('PATCH /api/preferences/:id failed:', err);
    res.status(500).json({ error: 'Failed to update preference' });
  }
});

/** DELETE /api/preferences/:id — permanently delete a saved preference */
preferencesRouter.delete('/:id', async (req: Request, res: Response) => {
  const idParsed = z.string().uuid().safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Invalid preference ID' });
    return;
  }

  try {
    const result = await pool.query(
      `DELETE FROM preferences WHERE id = $1 AND user_id = $2 RETURNING id`,
      [idParsed.data, DEMO_USER_ID],
    );
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Preference not found' });
      return;
    }
    res.json({ deleted: true, id: idParsed.data });
  } catch (err) {
    console.error('DELETE /api/preferences/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete preference' });
  }
});
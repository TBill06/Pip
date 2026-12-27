import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CoordinatesSchema } from '@nav/shared';
import { computeRoute, geocodePlace, searchPlaces, fetchPlacePhoto } from '../adapters/maps.adapter';

export const mapsRouter = Router();

mapsRouter.get('/geocode', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      q: z.string().min(2).max(200),
      lat: z.coerce.number().min(-90).max(90).optional(),
      lng: z.coerce.number().min(-180).max(180).optional(),
    })
    .safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
    return;
  }

  try {
    const bias =
      parsed.data.lat !== undefined && parsed.data.lng !== undefined
        ? { lat: parsed.data.lat, lng: parsed.data.lng }
        : undefined;
    const candidates = await geocodePlace(parsed.data.q, bias);
    res.json({ candidates });
  } catch (err) {
    console.error('Geocode failed:', err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Geocoding failed' });
  }
});

mapsRouter.get('/places', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      q: z.string().min(2).max(200),
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
      radius: z.coerce.number().min(100).max(50_000).optional(),
    })
    .safeParse(req.query);

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid query parameters', details: parsed.error.flatten() });
    return;
  }

  try {
    const places = await searchPlaces({
      query: parsed.data.q,
      near: { lat: parsed.data.lat, lng: parsed.data.lng },
      radiusMeters: parsed.data.radius,
    });
    res.json({ places });
  } catch (err) {
    console.error('Places search failed:', err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Places search failed' });
  }
});

mapsRouter.post('/route', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      origin: CoordinatesSchema,
      destination: CoordinatesSchema,
      waypoints: z.array(CoordinatesSchema).max(6).optional(),
      avoidTolls: z.boolean().optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid route payload', details: parsed.error.flatten() });
    return;
  }

  try {
    const route = await computeRoute(parsed.data);
    res.json({ route });
  } catch (err) {
    console.error('Route compute failed:', err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Route computation failed' });
  }
});

/** GET /api/maps/photo?ref=places/.../photos/... — SSRF-safe photo proxy */
mapsRouter.get('/photo', async (req: Request, res: Response) => {
  const ref = typeof req.query.ref === 'string' ? req.query.ref : '';
  if (!ref) {
    res.status(400).json({ error: 'Missing photo ref' });
    return;
  }
  try {
    const { buffer, contentType } = await fetchPlacePhoto(ref, 640);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch (err) {
    console.error('Photo proxy failed:', err);
    res.status(404).json({ error: 'Photo unavailable' });
  }
});
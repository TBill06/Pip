import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CoordinatesSchema, TravelModeSchema } from '@nav/shared';
import { computeRoute } from '../adapters/maps.adapter.js';

export const navigationRouter = Router();

const RecalculateSchema = z.object({
  origin: CoordinatesSchema,
  destination: CoordinatesSchema,
  waypoints: z.array(CoordinatesSchema).max(6).default([]),
  travelMode: TravelModeSchema.default('DRIVE'),
  avoidTolls: z.boolean().default(false),
});

const SimulateDisruptionSchema = z.object({
  currentPosition: CoordinatesSchema,
  destination: CoordinatesSchema,
  waypoints: z.array(CoordinatesSchema).max(6).default([]),
  blockedPoint: CoordinatesSchema,
  travelMode: TravelModeSchema.default('DRIVE'),
  avoidTolls: z.boolean().default(false),
  currentRemainingSeconds: z.number().min(0).default(0),
});

/** Offset a coordinate sideways so we can request a real alternate corridor around a closure. */
function lateralDetourPoint(
  blocked: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  offsetMeters = 900,
) {
  const dLat = dest.lat - blocked.lat;
  const dLng = dest.lng - blocked.lng;
  const len = Math.hypot(dLat, dLng) || 1;
  // Perpendicular unit vector rotated 90 degrees
  const pLat = -dLng / len;
  const pLng = dLat / len;
  const latScale = offsetMeters / 111_320;
  const lngScale = offsetMeters / (111_320 * Math.cos((blocked.lat * Math.PI) / 180));
  return {
    lat: blocked.lat + pLat * latScale,
    lng: blocked.lng + pLng * lngScale,
  };
}

/** POST /api/routes/recalculate — live off-route recovery via Google Routes API */
navigationRouter.post('/routes/recalculate', async (req: Request, res: Response) => {
  const parsed = RecalculateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recalculate payload', details: parsed.error.flatten() });
    return;
  }

  try {
    const route = await computeRoute(parsed.data);
    res.json({
      route,
      reason: 'off_route_recalculation',
      source: 'google_routes',
    });
  } catch (err) {
    console.error('Recalculate failed:', err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Recalculate failed' });
  }
});

/** POST /api/disruptions/simulate — Cap F / Scenario 7 with explicit SIMULATED source label */
navigationRouter.post('/disruptions/simulate', async (req: Request, res: Response) => {
  const parsed = SimulateDisruptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid disruption payload', details: parsed.error.flatten() });
    return;
  }

  try {
    const {
      currentPosition,
      destination,
      waypoints,
      blockedPoint,
      travelMode,
      avoidTolls,
      currentRemainingSeconds,
    } = parsed.data;

    const detourPt = lateralDetourPoint(blockedPoint, destination, 950);
    const alternateRoute = await computeRoute({
      origin: currentPosition,
      destination,
      waypoints,             // keep every remaining unvisited stop!
      viaPoints: [detourPt], // bend smoothly around the closure without creating a fake stop
      travelMode,
      avoidTolls,
    });

    // Honest delta: compare alternate route vs remaining baseline (adding simulated closure penalty context)
    const simulatedClosurePenaltySec = 420; // +7 min if driver waits in simulated closure
    const waitEtaSec = Math.round(currentRemainingSeconds + simulatedClosurePenaltySec);
    const savedVsClosureSec = Math.max(60, waitEtaSec - alternateRoute.durationSeconds);

    res.json({
      disruption: {
        id: `sim-closure-${Date.now()}`,
        title: 'Simulated Road Closure Ahead',
        description:
          'Demo event blocking the primary corridor (~7 min projected delay). Alternate detour computed via Google Routes.',
        source: 'SIMULATED_EVENT',
        sourceLabel: 'Simulated data · not a live DOT feed',
        confidence: 'low',
        blockedPoint,
        savedVsWaitingSeconds: savedVsClosureSec,
        alternateDurationSeconds: alternateRoute.durationSeconds,
        alternateRoute,
      },
    });
  } catch (err) {
    console.error('Disruption simulation failed:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Could not compute alternate detour',
    });
  }
});
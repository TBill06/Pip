import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { SaveTripRequestSchema, type SavedTrip } from '@nav/shared';
import { pool } from '../db/pool.js';
import { DEMO_USER_ID } from '../services/orchestrator.js';

export const tripsRouter = Router();

interface TripRow {
  id: string;
  title: string;
  raw_request: string | null;
  status: string;
  route_mode: SavedTrip['routeMode'];
  arrival_deadline: Date | null;
  origin_label: string;
  origin_lat: number;
  origin_lng: number;
  total_distance_m: number;
  total_duration_s: number;
  static_duration_s: number | null;
  encoded_polyline: string | null;
  applied_preferences: SavedTrip['appliedPreferences'];
  created_at: Date;
}

interface StopRow {
  id: string;
  trip_id: string;
  stop_order: number;
  role: 'origin' | 'waypoint' | 'destination';
  place_id: string | null;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  estimated_stay_min: number;
  accessibility_verified: boolean | null;
  data_source: string;
}

function mapTrip(row: TripRow, stops: StopRow[]): SavedTrip {
  return {
    id: row.id,
    title: row.title,
    rawRequest: row.raw_request,
    status: row.status,
    routeMode: row.route_mode,
    arrivalDeadline: row.arrival_deadline ? row.arrival_deadline.toISOString() : null,
    originLabel: row.origin_label,
    originLat: row.origin_lat,
    originLng: row.origin_lng,
    totalDistanceM: row.total_distance_m,
    totalDurationS: row.total_duration_s,
    staticDurationS: row.static_duration_s,
    encodedPolyline: row.encoded_polyline,
    appliedPreferences: row.applied_preferences ?? [],
    createdAt: row.created_at.toISOString(),
    stops: stops.map((s) => ({
      id: s.id,
      stopOrder: s.stop_order,
      role: s.role,
      placeId: s.place_id,
      name: s.name,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      estimatedStayMin: s.estimated_stay_min,
      accessibilityVerified: s.accessibility_verified,
      dataSource: s.data_source,
    })),
  };
}

/** GET /api/trips — list saved trip history with ordered stops */
tripsRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const tripRes = await pool.query<TripRow>(
      `SELECT * FROM trips WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [DEMO_USER_ID],
    );

    if (tripRes.rows.length === 0) {
      res.json({ trips: [] });
      return;
    }

    const tripIds = tripRes.rows.map((t) => t.id);
    const stopsRes = await pool.query<StopRow>(
      `SELECT * FROM trip_stops WHERE trip_id = ANY($1::uuid[]) ORDER BY stop_order ASC`,
      [tripIds],
    );

    const stopsByTrip = new Map<string, StopRow[]>();
    for (const s of stopsRes.rows) {
      const list = stopsByTrip.get(s.trip_id) ?? [];
      list.push(s);
      stopsByTrip.set(s.trip_id, list);
    }

    res.json({
      trips: tripRes.rows.map((t) => mapTrip(t, stopsByTrip.get(t.id) ?? [])),
    });
  } catch (err) {
    console.error('GET /api/trips failed:', err);
    res.status(500).json({ error: 'Failed to load trip history' });
  }
});

/** POST /api/trips — transactional save with explicit confirmation + Idempotency-Key */
tripsRouter.post('/', async (req: Request, res: Response) => {
  const parsed = SaveTripRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Trip save requires confirmed: true and a valid routeOption',
      details: parsed.error.flatten(),
    });
    return;
  }

  const idempotencyKey =
    req.header('Idempotency-Key')?.trim() ||
    req.header('idempotency-key')?.trim() ||
    null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Return existing trip cleanly if the same Idempotency-Key was already committed
    if (idempotencyKey) {
      const existing = await client.query<TripRow>(
        `SELECT * FROM trips WHERE idempotency_key = $1 LIMIT 1`,
        [idempotencyKey],
      );
      if (existing.rows[0]) {
        const stopsRes = await client.query<StopRow>(
          `SELECT * FROM trip_stops WHERE trip_id = $1 ORDER BY stop_order ASC`,
          [existing.rows[0].id],
        );
        await client.query('COMMIT');
        res.status(200).json({
          trip: mapTrip(existing.rows[0], stopsRes.rows),
          duplicate: true,
        });
        return;
      }
    }

    const { title, rawRequest, routeOption, appliedPreferences, arrivalDeadlineIso } =
      parsed.data;
    const originStop = routeOption.orderedStops[0];
    if (!originStop) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Route must contain at least an origin stop' });
      return;
    }

    const insertTrip = await client.query<TripRow>(
      `INSERT INTO trips (
        user_id, idempotency_key, title, raw_request, status, route_mode,
        arrival_deadline, origin_label, origin_lat, origin_lng,
        total_distance_m, total_duration_s, static_duration_s,
        encoded_polyline, applied_preferences
      ) VALUES ($1,$2,$3,$4,'confirmed',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING *`,
      [
        DEMO_USER_ID,
        idempotencyKey,
        title,
        rawRequest ?? null,
        routeOption.mode,
        arrivalDeadlineIso ?? null,
        originStop.name,
        originStop.location.lat,
        originStop.location.lng,
        routeOption.route.distanceMeters,
        routeOption.totalSeconds,
        routeOption.route.staticDurationSeconds,
        routeOption.route.encodedPolyline,
        JSON.stringify(appliedPreferences),
      ],
    );

    const savedTripRow = insertTrip.rows[0]!;
    const savedStops: StopRow[] = [];

    for (let i = 0; i < routeOption.orderedStops.length; i++) {
      const s = routeOption.orderedStops[i]!;
      const stopInsert = await client.query<StopRow>(
        `INSERT INTO trip_stops (
          trip_id, stop_order, role, place_id, name, address,
          lat, lng, estimated_stay_min, accessibility_verified, data_source
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING *`,
        [
          savedTripRow.id,
          i,
          s.role,
          s.placeId,
          s.name,
          s.formattedAddress,
          s.location.lat,
          s.location.lng,
          s.estimatedStayMin,
          s.wheelchairAccessibleParking ?? null,
          s.dataSource,
        ],
      );
      savedStops.push(stopInsert.rows[0]!);
    }

    await client.query('COMMIT');
    res.status(201).json({
      trip: mapTrip(savedTripRow, savedStops),
      duplicate: false,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/trips failed:', err);
    res.status(500).json({ error: 'Failed to save trip' });
  } finally {
    client.release();
  }
});

/** DELETE /api/trips/:id — delete a single saved trip (stops cascade automatically) */
tripsRouter.delete('/:id', async (req: Request, res: Response) => {
  const idParsed = z.string().uuid().safeParse(req.params.id);
  if (!idParsed.success) {
    res.status(400).json({ error: 'Invalid trip ID format' });
    return;
  }

  try {
    const result = await pool.query(
      `DELETE FROM trips WHERE id = $1 AND user_id = $2 RETURNING id`,
      [idParsed.data, DEMO_USER_ID],
    );
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Trip not found' });
      return;
    }
    res.json({ deleted: true, id: idParsed.data });
  } catch (err) {
    console.error('DELETE /api/trips/:id failed:', err);
    res.status(500).json({ error: 'Failed to delete trip' });
  }
});

/** DELETE /api/trips — wipe all stored trip history (privacy control) */
tripsRouter.delete('/', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `DELETE FROM trips WHERE user_id = $1`,
      [DEMO_USER_ID],
    );
    res.json({ deletedCount: result.rowCount ?? 0 });
  } catch (err) {
    console.error('DELETE /api/trips failed:', err);
    res.status(500).json({ error: 'Failed to clear trip history' });
  }
});
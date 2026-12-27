import type {
  ConflictFix,
  Coordinates,
  PlaceCandidate,
  RouteOption,
  TravelMode,
  TripStopProposal,
} from '@nav/shared';
import { computeRoute } from '../adapters/maps.adapter.js';

export interface StopRequirement {
  stopType: string;
  query: string;
  estimatedStayMin: number;
  candidates: PlaceCandidate[];
  dwellReason?: string;
  positionHint?: 'early' | 'mid' | 'late' | 'any';
}

export interface OptimizerInput {
  origin: Coordinates;
  originLabel: string;
  destination: PlaceCandidate;
  stops: StopRequirement[];
  travelMode: TravelMode;
  mustArriveByIso?: string | null;
  preferAccessible: boolean;
  avoidTolls: boolean;
  avoidHighways?: boolean;
  viaPoints?: Coordinates[];
  departureTime?: Date;
}

export interface OptimizerResult {
  options: RouteOption[];
  reorderNote?: string;
  conflict?: {
    deadlineIso: string;
    requiredSeconds: number;
    availableSeconds: number;
    minutesShort: number;
    explanation: string;
    fixes: ConflictFix[];
  };
}

/** Deterministic fallback lookup table — never asks an LLM to invent stop durations. */
export function estimateStopDurationMinutes(stopType: string, userHint?: string): number {
  const typeKey = stopType.toLowerCase();
  const modifier = /quick|grab|drive.?thru/i.test(userHint ?? '') ? 0.75 : 1;

  let base = 12;
  if (/ev|charg/.test(typeKey)) base = 25;
  else if (/gas|fuel|petrol/.test(typeKey)) base = 8;
  else if (/coffee|cafe|tea/.test(typeKey)) base = 12;
  else if (/pharmac|drug|shoppers|cvs|walgreens/.test(typeKey)) base = 10;
  else if (/lunch|dinner|eat|food|patio|restaurant/.test(typeKey)) base = 35;
  else if (/grocer|market|supermarket/.test(typeKey)) base = 20;

  return Math.max(5, Math.round(base * modifier));
}

export function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const q =
    s1 * s1 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * s2 * s2;
  return 2 * R * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q));
}

function tourDistanceKm(origin: Coordinates, stops: Coordinates[], dest: Coordinates): number {
  let total = 0;
  let prev = origin;
  for (const s of stops) {
    total += haversineKm(prev, s);
    prev = s;
  }
  return total + haversineKm(prev, dest);
}

function permute<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permute(rest)) out.push([items[i]!, ...p]);
  }
  return out;
}

function routeProjection(origin: Coordinates, dest: Coordinates, pt: Coordinates): number {
  const tripLat = dest.lat - origin.lat;
  const tripLng = dest.lng - origin.lng;
  const lenSq = tripLat * tripLat + tripLng * tripLng;
  if (lenSq === 0) return 0.5;
  return ((pt.lat - origin.lat) * tripLat + (pt.lng - origin.lng) * tripLng) / lenSq;
}

function scoreSingleStop(
  c: PlaceCandidate,
  origin: Coordinates,
  dest: Coordinates,
  preferAccessible: boolean,
  positionHint: StopRequirement['positionHint'] = 'any',
  stopType = '',
): number {
  const detourKm =
    haversineKm(origin, c.location) +
    haversineKm(c.location, dest) -
    haversineKm(origin, dest);
  const proj = routeProjection(origin, dest, c.location);

  let posPenalty = proj < 0 ? 15 : proj > 1 ? 10 : 0;
  if (positionHint === 'early') {
    posPenalty += proj > 0.45 ? (proj - 0.45) * 20 : 0;
  } else if (positionHint === 'late') {
    posPenalty += proj < 0.6 ? (0.6 - proj) * 18 : 0;
  } else {
    posPenalty += proj > 0.55 ? (proj - 0.55) * 8 : 0;
  }

  let score = -detourKm * 12 - posPenalty;
  if (c.rating) score += c.rating * 0.4;
  if (c.rating != null && c.rating < 3.0) score -= 5;
  if (c.openNow === true) score += 2.5;
  if (c.openNow === false) score -= 12;

  if (/snack|grocer|food/.test(stopType.toLowerCase())) {
    if (c.types.includes('supermarket') || c.types.includes('grocery_store')) score += 3.5;
  }
  if (preferAccessible) {
    if (c.wheelchairAccessibleParking === true) score += 6;
    else if (c.wheelchairAccessibleParking === false) score -= 10;
  }
  return score;
}

function pickBestStopSet(
  stops: StopRequirement[],
  origin: Coordinates,
  dest: Coordinates,
  preferAccessible: boolean,
): Array<{ req: StopRequirement; place: PlaceCandidate }> {
  if (stops.length === 0) return [];

  const ranked = stops.map((req) => {
    const scored = req.candidates.map((place) => ({
      place,
      score: scoreSingleStop(place, origin, dest, preferAccessible, req.positionHint, req.stopType),
    }));
    scored.sort((a, b) => b.score - a.score);

    console.log(`📊 [SCORE] stop="${req.stopType}" pos=${req.positionHint ?? 'any'} top candidates:`);
    for (const item of scored.slice(0, 4)) {
      const dKm =
        haversineKm(origin, item.place.location) +
        haversineKm(item.place.location, dest) -
        haversineKm(origin, dest);
      const proj = routeProjection(origin, dest, item.place.location);
      console.log(
        `   • ${item.place.name}: score=${item.score.toFixed(1)} (detour=${dKm.toFixed(2)}km proj=${proj.toFixed(2)} ★${item.place.rating ?? '?'})`,
      );
    }

    return { req, top: scored.slice(0, 8) };
  });

  if (ranked.length === 2) {
    const directKm = haversineKm(origin, dest);
    let bestScore = -Infinity;
    let bestPair: Array<{ req: StopRequirement; place: PlaceCandidate }> = [];

    for (const a of ranked[0]!.top) {
      for (const b of ranked[1]!.top) {
        // Real 2-stop tour detour (either order) instead of independent single-stop detours
        const tourAB = tourDistanceKm(origin, [a.place.location, b.place.location], dest);
        const tourBA = tourDistanceKm(origin, [b.place.location, a.place.location], dest);
        const actualDetourKm = Math.max(0, Math.min(tourAB, tourBA) - directKm);

        const pairDistKm = haversineKm(a.place.location, b.place.location);
        const clusterBonus = pairDistKm <= 0.45 ? 10 : pairDistKm <= 1.0 ? 5 : 0;

        const qualityAdj = (place: PlaceCandidate, req: StopRequirement) => {
          let q = (place.rating ?? 4.0) * 0.4;
          if (place.openNow === true) q += 2.5;
          if (place.openNow === false) q -= 12;
          if (
            /snack|grocer|food/.test(req.stopType.toLowerCase()) &&
            (place.types.includes('supermarket') || place.types.includes('grocery_store'))
          ) {
            q += 3.5;
          }
          if (preferAccessible) {
            if (place.wheelchairAccessibleParking === true) q += 6;
            else if (place.wheelchairAccessibleParking === false) q -= 10;
          }
          return q;
        };

        const total =
          -actualDetourKm * 10 +
          clusterBonus +
          qualityAdj(a.place, ranked[0]!.req) +
          qualityAdj(b.place, ranked[1]!.req);

        if (total > bestScore) {
          bestScore = total;
          bestPair = [
            { req: ranked[0]!.req, place: a.place },
            { req: ranked[1]!.req, place: b.place },
          ];
        }
      }
    }
    const pairDist = haversineKm(bestPair[0]!.place.location, bestPair[1]!.place.location);
    console.log(
      `🔗 [PAIR PICKED] "${bestPair[0]!.place.name}" + "${bestPair[1]!.place.name}" (apart=${pairDist.toFixed(2)}km score=${bestScore.toFixed(1)})`,
    );
    return bestPair;
  }
  return ranked.map((r) => ({ req: r.req, place: r.top[0]!.place }));
}

function confidenceFromTraffic(
  travelMode: TravelMode,
  trafficDelaySec: number,
  staticSec: number,
): { level: 'high' | 'medium' | 'low'; note: string } {
  if (travelMode !== 'DRIVE') {
    return { level: 'high', note: `${travelMode.toLowerCase()} estimate (minimal traffic variance)` };
  }
  const delayMin = Math.round(trafficDelaySec / 60);
  const ratio = staticSec > 0 ? trafficDelaySec / staticSec : 0;
  if (ratio > 0.25 || delayMin >= 12) {
    return { level: 'low', note: `Heavy traffic adds ~${delayMin} min vs usual` };
  }
  if (ratio > 0.08 || delayMin >= 4) {
    return { level: 'medium', note: `Moderate traffic adds ~${delayMin} min vs usual` };
  }
  return { level: 'high', note: 'Clear roads · ETA close to baseline' };
}

function buildOrderedStops(
  origin: Coordinates,
  originLabel: string,
  orderedWaypoints: Array<{ req: StopRequirement; place: PlaceCandidate }>,
  dest: PlaceCandidate,
): TripStopProposal[] {
  return [
    {
      role: 'origin',
      placeId: null,
      name: originLabel,
      formattedAddress: originLabel,
      location: origin,
      estimatedStayMin: 0,
      photoRef: null,
      dataSource: 'user_origin',
    },
    ...orderedWaypoints.map(({ req, place }) => ({
      role: 'waypoint' as const,
      stopType: req.stopType,
      placeId: place.placeId,
      name: place.name,
      formattedAddress: place.formattedAddress,
      location: place.location,
      estimatedStayMin: req.estimatedStayMin,
      wheelchairAccessibleParking: place.wheelchairAccessibleParking ?? null,
      openNow: place.openNow ?? null,
      openingHours: place.openingHours ?? null,
      priceLevel: place.priceLevel ?? null,
      priceRange: place.priceRange ?? null,
      rating: place.rating ?? null,
      photoRef: place.photoRef ?? null,
      dwellReason: req.dwellReason,
      dataSource: place.source,
    })),
    {
      role: 'destination',
      placeId: dest.placeId,
      name: dest.name,
      formattedAddress: dest.formattedAddress,
      location: dest.location,
      estimatedStayMin: 0,
      wheelchairAccessibleParking: dest.wheelchairAccessibleParking ?? null,
      openNow: dest.openNow ?? null,
      openingHours: dest.openingHours ?? null,
      priceLevel: dest.priceLevel ?? null,
      priceRange: dest.priceRange ?? null,
      rating: dest.rating ?? null,
      photoRef: dest.photoRef ?? null,
      dataSource: dest.source,
    },
  ];
}

function roundUpToFiveMin(date: Date): Date {
  const ms = 5 * 60 * 1000;
  return new Date(Math.ceil(date.getTime() / ms) * ms);
}

export async function optimizeTrip(input: OptimizerInput): Promise<OptimizerResult> {
  const departureMs = (input.departureTime ?? new Date()).getTime();
  const deadlineMs = input.mustArriveByIso ? Date.parse(input.mustArriveByIso) : null;
  const availableSeconds =
    deadlineMs && !Number.isNaN(deadlineMs)
      ? Math.max(0, Math.round((deadlineMs - departureMs) / 1000))
      : null;

  const activeStops = input.stops.filter((s) => s.candidates.length > 0).slice(0, 4);
  const chosen = pickBestStopSet(
    activeStops,
    input.origin,
    input.destination.location,
    input.preferAccessible,
  );

  const rankOf = (h?: StopRequirement['positionHint']) =>
    h === 'early' ? 0 : h === 'late' ? 2 : 1;
  const orderViolations = (p: Array<{ req: StopRequirement; place: PlaceCandidate }>) => {
    let violations = 0;
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        if (rankOf(p[i]!.req.positionHint) > rankOf(p[j]!.req.positionHint)) violations++;
      }
    }
    return violations;
  };

  const allPerms = permute(chosen);

  // 1. Best pure-distance (no-backtrack) order
  const byDistance = [...allPerms].sort(
    (a, b) =>
      tourDistanceKm(input.origin, a.map((x) => x.place.location), input.destination.location) -
      tourDistanceKm(input.origin, b.map((x) => x.place.location), input.destination.location),
  );
  const shortestOrder = byDistance[0] ?? [];
  const shortestKm = tourDistanceKm(
    input.origin,
    shortestOrder.map((x) => x.place.location),
    input.destination.location,
  );

  // 2. Best order honoring early/mid/late hints
  const byHint = [...allPerms].sort((a, b) => {
    const rankDiff = orderViolations(a) - orderViolations(b);
    if (rankDiff !== 0) return rankDiff;
    return (
      tourDistanceKm(input.origin, a.map((x) => x.place.location), input.destination.location) -
      tourDistanceKm(input.origin, b.map((x) => x.place.location), input.destination.location)
    );
  });
  const hintedOrder = byHint[0] ?? [];
  const hintedKm = tourDistanceKm(
    input.origin,
    hintedOrder.map((x) => x.place.location),
    input.destination.location,
  );

  // Anti-backtrack guard: if honoring a stale hint adds >2.5 km zig-zag, pick the smooth order & explain honestly!
  const backtrackKm = hintedKm - shortestKm;
  const usedSmoothOverride = backtrackKm > 2.5;
  const bestOrder = usedSmoothOverride ? shortestOrder : hintedOrder;
  let reorderNote: string | undefined;
  if (usedSmoothOverride) {
    const movedStop = hintedOrder.find((s) => s.req.positionHint === 'early');
    reorderNote = movedStop
      ? `${movedStop.place.name} is much closer to ${input.destination.name}, so I put it later along the route to save about ${backtrackKm.toFixed(1)} kilometres of backtracking.`
      : `Reordered the stops along the smoothest path to save about ${backtrackKm.toFixed(1)} kilometres of backtracking.`;
    console.log(`🧠 [ANTI-BACKTRACK] ${reorderNote}`);
  }

  console.log(
    `🔀 [STOP ORDER] ${bestOrder.length ? bestOrder.map((x) => `${x.place.name}(${x.req.positionHint ?? 'any'})`).join(' → ') : 'direct (no stops)'}`,
  );

  const totalStopMinutes = bestOrder.reduce((sum, s) => sum + s.req.estimatedStayMin, 0);
  const totalStopSeconds = totalStopMinutes * 60;

  const primaryRoute = await computeRoute({
    origin: input.origin,
    destination: input.destination.location,
    waypoints: bestOrder.map((s) => s.place.location),
    viaPoints: input.viaPoints,
    travelMode: input.travelMode,
    avoidTolls: input.avoidTolls,
    avoidHighways: input.avoidHighways,
  });

  const makeOption = (
    id: string,
    mode: RouteOption['mode'],
    label: string,
    reason: string,
    route: typeof primaryRoute,
    order: typeof bestOrder,
    avoidTollsUsed: boolean,
  ): RouteOption => {
    const stopSec = order.reduce((sum, s) => sum + s.req.estimatedStayMin * 60, 0);
    const totalSec = route.durationSeconds + stopSec;
    const arrivalIso = new Date(departureMs + totalSec * 1000).toISOString();
    const minutesOver =
      availableSeconds !== null ? Math.ceil((totalSec - availableSeconds) / 60) : 0;
    const conf = confidenceFromTraffic(
      input.travelMode,
      route.trafficDelaySeconds,
      route.staticDurationSeconds,
    );

    return {
      id,
      mode,
      label,
      reason,
      travelMode: input.travelMode,
      route,
      orderedStops: buildOrderedStops(input.origin, input.originLabel, order, input.destination),
      driveSeconds: route.durationSeconds,
      stopSeconds: stopSec,
      totalSeconds: totalSec,
      trafficDelaySeconds: route.trafficDelaySeconds,
      confidence: conf.level,
      confidenceNote: conf.note,
      estimatedArrivalIso: arrivalIso,
      meetsDeadline: availableSeconds === null || totalSec <= availableSeconds,
      minutesOver: Math.max(0, minutesOver),
      avoidTollsUsed,
    };
  };

  const options: RouteOption[] = [
    makeOption(
      'opt-fastest',
      'fastest',
      input.avoidHighways
        ? 'No Highways'
        : input.avoidTolls
          ? 'Fastest (No Tolls)'
          : 'Fastest Balanced',
      bestOrder.length > 0
        ? `Optimal stop order (${bestOrder.map((s) => s.req.stopType).join(' → ')}) minimizing total detour.`
        : 'Direct traffic-aware route to destination.',
      primaryRoute,
      bestOrder,
      input.avoidTolls,
    ),
  ];

  if (input.travelMode === 'DRIVE' && !input.avoidTolls) {
    try {
      const noTollRoute = await computeRoute({
        origin: input.origin,
        destination: input.destination.location,
        waypoints: bestOrder.map((s) => s.place.location),
        viaPoints: input.viaPoints,
        travelMode: 'DRIVE',
        avoidTolls: true,
        avoidHighways: input.avoidHighways,
      });
      const distDiff = noTollRoute.distanceMeters - primaryRoute.distanceMeters;
      options.push(
        makeOption(
          'opt-eco',
          'eco',
          'Eco · No Tolls',
          distDiff <= 0
            ? 'Avoids toll corridors with equal or shorter distance.'
            : `Avoids tolls (+${(distDiff / 1000).toFixed(1)} km vs fastest).`,
          noTollRoute,
          bestOrder,
          true,
        ),
      );
    } catch {
      // Optional card
    }
  }

  const hasVerifiedAccess = bestOrder.some((s) => s.place.wheelchairAccessibleParking === true);
  if (input.preferAccessible || hasVerifiedAccess) {
    const accChosen = pickBestStopSet(activeStops, input.origin, input.destination.location, true);
    const changed = accChosen.some((c, i) => c.place.placeId !== chosen[i]?.place.placeId);
    const accOrder = changed ? accChosen : bestOrder;
    const accRoute = changed
      ? await computeRoute({
          origin: input.origin,
          destination: input.destination.location,
          waypoints: accOrder.map((s) => s.place.location),
          viaPoints: input.viaPoints,
          travelMode: input.travelMode,
          avoidTolls: input.avoidTolls,
          avoidHighways: input.avoidHighways,
        })
      : primaryRoute;

    options.push(
      makeOption(
        'opt-accessible',
        'accessible',
        'Accessible Pick',
        'Prioritizes verified wheelchair-accessible parking from Google Places.',
        accRoute,
        accOrder,
        input.avoidTolls,
      ),
    );
  }

  let directRoute = primaryRoute;
  if (bestOrder.length > 0) {
    directRoute = await computeRoute({
      origin: input.origin,
      destination: input.destination.location,
      waypoints: [],
      viaPoints: input.viaPoints,
      travelMode: input.travelMode,
      avoidTolls: input.avoidTolls,
      avoidHighways: input.avoidHighways,
    });
    options.push(
      makeOption(
        'opt-direct',
        'fewest_stops',
        'Direct (Skip Stops)',
        `Saves ${Math.round((primaryRoute.durationSeconds + totalStopSeconds - directRoute.durationSeconds) / 60)} min by going straight to ${input.destination.name}.`,
        directRoute,
        [],
        input.avoidTolls,
      ),
    );
  }

  const primary = options[0]!;
  if (availableSeconds !== null && primary.totalSeconds > availableSeconds && input.mustArriveByIso) {
    const minutesShort = Math.ceil((primary.totalSeconds - availableSeconds) / 60);
    const suggestedDeadline = roundUpToFiveMin(new Date(departureMs + primary.totalSeconds * 1000));

    const fixes: ConflictFix[] = [
      {
        id: 'fix-shift-deadline',
        label: `Move arrival to ${suggestedDeadline.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}`,
        description: `Keep all ${bestOrder.length} stop(s) with realistic drive + stop times.`,
        actionType: 'shift_deadline',
        newDeadlineIso: suggestedDeadline.toISOString(),
      },
    ];

    if (bestOrder.length > 0) {
      const worstStop = [...bestOrder].sort((a, b) => {
        const costA =
          haversineKm(input.origin, a.place.location) +
          haversineKm(a.place.location, input.destination.location) +
          a.req.estimatedStayMin * 0.6;
        const costB =
          haversineKm(input.origin, b.place.location) +
          haversineKm(b.place.location, input.destination.location) +
          b.req.estimatedStayMin * 0.6;
        return costB - costA;
      })[0]!;

      fixes.push({
        id: `fix-drop-${worstStop.req.stopType}`,
        label: `Drop "${worstStop.req.stopType}" stop`,
        description: `Removes ~${worstStop.req.estimatedStayMin} min stay + detour to recover time.`,
        actionType: 'drop_stop',
        dropStopType: worstStop.req.stopType,
      });

      fixes.push({
        id: 'fix-direct',
        label: `Go direct (${Math.round(directRoute.durationSeconds / 60)} min)`,
        description: 'Skip all intermediate stops and head straight to destination.',
        actionType: 'direct_only',
      });
    }

    const driveMin = Math.round(primaryRoute.durationSeconds / 60);
    const totalMin = Math.round(primary.totalSeconds / 60);
    const availMin = Math.round(availableSeconds / 60);

    return {
      options,
      reorderNote,
      conflict: {
        deadlineIso: input.mustArriveByIso,
        requiredSeconds: primary.totalSeconds,
        availableSeconds,
        minutesShort,
        explanation: `Real drive time is ~${driveMin} min plus ~${totalStopMinutes} min across ${bestOrder.length} stop(s) (~${totalMin} min total), which exceeds your ${availMin}-min window by ${minutesShort} min.`,
        fixes,
      },
    };
  }

  return { options, reorderNote };
}
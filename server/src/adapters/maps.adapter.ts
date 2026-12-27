import type { ComputedRoute, Coordinates, PlaceCandidate, TravelMode } from '@nav/shared';
import { env } from '../env.js';

const REQUEST_TIMEOUT_MS = 8_000;
const cityCache = new Map<string, string>();

interface GoogleMoney {
  currencyCode?: string;
  units?: string;
  nanos?: number;
}

function requireMapsKey(): string {
  if (!env.GOOGLE_MAPS_SERVER_API_KEY) {
    throw new Error('GOOGLE_MAPS_SERVER_API_KEY is not set in root .env');
  }
  return env.GOOGLE_MAPS_SERVER_API_KEY;
}

function parseDurationSeconds(duration?: string): number {
  if (!duration) return 0;
  const match = duration.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Math.round(Number(match[1])) : 0;
}

function formatPriceRange(
  range?: { startPrice?: GoogleMoney; endPrice?: GoogleMoney },
): string | null {
  if (!range?.startPrice?.units) return null;
  const currency = range.startPrice.currencyCode ?? range.endPrice?.currencyCode ?? 'CAD';
  const start = Number(range.startPrice.units);
  if (!range.endPrice?.units) return `$${start}+ ${currency}`;
  const end = Number(range.endPrice.units);
  return `$${start}–$${end} ${currency}`;
}

function formatPriceLevel(level?: string): string | null {
  switch (level) {
    case 'PRICE_LEVEL_FREE': return 'Free';
    case 'PRICE_LEVEL_INEXPENSIVE': return '$';
    case 'PRICE_LEVEL_MODERATE': return '$$';
    case 'PRICE_LEVEL_EXPENSIVE': return '$$$';
    case 'PRICE_LEVEL_VERY_EXPENSIVE': return '$$$$';
    default: return null;
  }
}

/** Reverse-geocode coordinates into a clean "City, Province" label (cached!). */
export async function reverseGeocodeCity(coords: Coordinates): Promise<string> {
  const cacheKey = `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}`;
  const cached = cityCache.get(cacheKey);
  if (cached) return cached;

  try {
    const key = requireMapsKey();
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${coords.lat},${coords.lng}&result_type=locality&key=${key}`,
      { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    );
    if (!res.ok) return "St. John's, NL";
    const data = (await res.json()) as {
      results?: Array<{ formatted_address?: string }>;
    };
    const city = data.results?.[0]?.formatted_address || "St. John's, NL";
    cityCache.set(cacheKey, city);
    console.log(`🌍 [City] resolved (${cacheKey}) → "${city}"`);
    return city;
  } catch {
    return "St. John's, NL";
  }
}

/** Geocode a free-text address, landmark, or town into verified candidate locations. */
export async function geocodePlace(
  query: string,
  biasCenter?: Coordinates,
): Promise<PlaceCandidate[]> {
  const key = requireMapsKey();
  const params = new URLSearchParams({ address: query, key });

  if (biasCenter) {
    const d = 0.15;
    params.set(
      'bounds',
      `${biasCenter.lat - d},${biasCenter.lng - d}|${biasCenter.lat + d},${biasCenter.lng + d}`,
    );
  }

  const res = await fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`,
    { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
  );
  if (!res.ok) throw new Error(`Geocoding API HTTP ${res.status}`);

  const data = (await res.json()) as {
    status: string;
    error_message?: string;
    results: Array<{
      place_id: string;
      formatted_address: string;
      geometry: { location: Coordinates };
      types: string[];
    }>;
  };

  if (data.status === 'ZERO_RESULTS') {
    console.log(`📍 [Geocode] query="${query}" hits=0`);
    return [];
  }
  if (data.status !== 'OK') {
    throw new Error(`Geocoding error: ${data.status} ${data.error_message ?? ''}`.trim());
  }

  const specificResults = data.results.filter((r) => {
    const types = r.types ?? [];
    const isBroadArea =
      types.includes('locality') ||
      types.includes('administrative_area_level_1') ||
      types.includes('administrative_area_level_2') ||
      types.includes('country');
    return !isBroadArea;
  });

  const usable = specificResults.length > 0 ? specificResults : data.results;
  console.log(
    `📍 [Geocode] query="${query}" total=${data.results.length} specific=${specificResults.length} top="${usable[0]?.formatted_address ?? 'NONE'}"`,
  );

  return usable.slice(0, 5).map((r) => ({
    placeId: r.place_id,
    name: r.formatted_address.split(',')[0] ?? r.formatted_address,
    formattedAddress: r.formatted_address,
    location: { lat: r.geometry.location.lat, lng: r.geometry.location.lng },
    types: r.types ?? [],
    source: 'google_geocoding',
  }));
}

/** Search POIs via Google Places API (New) with rating, hours, priceRange, accessibility & photos. */
export async function searchPlaces(params: {
  query: string;
  near: Coordinates;
  radiusMeters?: number;
  maxResults?: number;
  openNow?: boolean;
  rankPreference?: 'RELEVANCE' | 'DISTANCE';
}): Promise<PlaceCandidate[]> {
  const key = requireMapsKey();
  const radius = Math.min(Math.max(params.radiusMeters ?? 5_000, 100), 50_000);

  const body: Record<string, unknown> = {
    textQuery: params.query,
    maxResultCount: Math.min(params.maxResults ?? 6, 10),
    locationBias: {
      circle: {
        center: { latitude: params.near.lat, longitude: params.near.lng },
        radius,
      },
    },
  };
  if (params.openNow) body.openNow = true;
  if (params.rankPreference) body.rankPreference = params.rankPreference;

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.location',
        'places.rating',
        'places.userRatingCount',
        'places.types',
        'places.accessibilityOptions',
        'places.currentOpeningHours.openNow',
        'places.regularOpeningHours.weekdayDescriptions',
        'places.priceLevel',
        'places.priceRange',
        'places.editorialSummary',
        'places.photos',
      ].join(','),
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Places API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    places?: Array<{
      id: string;
      displayName?: { text: string };
      formattedAddress?: string;
      location: { latitude: number; longitude: number };
      rating?: number;
      userRatingCount?: number;
      types?: string[];
      currentOpeningHours?: { openNow?: boolean };
      regularOpeningHours?: { weekdayDescriptions?: string[] };
      priceLevel?: string;
      priceRange?: { startPrice?: GoogleMoney; endPrice?: GoogleMoney };
      accessibilityOptions?: {
        wheelchairAccessibleParking?: boolean;
        wheelchairAccessibleEntrance?: boolean;
      };
      editorialSummary?: { text?: string };
      photos?: Array<{ name?: string }>;
    }>;
  };

  console.log(
    `🔎 [Places] query="${params.query}" center=(${params.near.lat.toFixed(4)},${params.near.lng.toFixed(4)}) r=${radius}m hits=${data.places?.length ?? 0}`,
  );
  if (data.places?.length) {
    console.log(
      '   ↳ top:',
      data.places
        .slice(0, 5)
        .map(
          (p) =>
            `${p.displayName?.text} (★${p.rating ?? '?'} price=${formatPriceRange(p.priceRange) ?? formatPriceLevel(p.priceLevel) ?? '?'} open=${p.currentOpeningHours?.openNow ?? '?'} photo=${p.photos?.[0]?.name ? 'YES' : 'NO'})`,
        )
        .join(' | '),
    );
  }

  return (data.places ?? []).map((p) => ({
    placeId: p.id,
    name: p.displayName?.text ?? 'Unknown place',
    formattedAddress: p.formattedAddress ?? '',
    location: { lat: p.location.latitude, lng: p.location.longitude },
    rating: p.rating ?? null,
    userRatingCount: p.userRatingCount ?? null,
    types: p.types ?? [],
    openNow: p.currentOpeningHours?.openNow ?? null,
    openingHours: p.regularOpeningHours?.weekdayDescriptions ?? null,
    priceLevel: formatPriceLevel(p.priceLevel),
    priceRange: formatPriceRange(p.priceRange),
    wheelchairAccessibleParking:
      p.accessibilityOptions?.wheelchairAccessibleParking ?? null,
    wheelchairAccessibleEntrance:
      p.accessibilityOptions?.wheelchairAccessibleEntrance ?? null,
    editorialSummary: p.editorialSummary?.text ?? null,
    photoRef: p.photos?.[0]?.name ?? null,
    source: 'google_places',
  }));
}

/** Compute a real multi-stop route using Google Routes API v2 (supports pass-through viaPoints!). */
export async function computeRoute(params: {
  origin: Coordinates;
  destination: Coordinates;
  waypoints?: Coordinates[];
  viaPoints?: Coordinates[];
  travelMode?: TravelMode;
  avoidTolls?: boolean;
  avoidHighways?: boolean;
}): Promise<ComputedRoute> {
  const key = requireMapsKey();
  const travelMode: TravelMode = params.travelMode ?? 'DRIVE';

  const toWaypoint = (c: Coordinates) => ({
    location: { latLng: { latitude: c.lat, longitude: c.lng } },
  });

  // Preserve caller's exact waypoint order so the polyline ALWAYS matches `orderedStops` & Live HUD!
  // Only insert `via: true` pass-through points at their geographic spot along origin -> destination.
  const tripLat = params.destination.lat - params.origin.lat;
  const tripLng = params.destination.lng - params.origin.lng;
  const tripLenSq = tripLat * tripLat + tripLng * tripLng || 1;
  const projOf = (c: Coordinates) =>
    ((c.lat - params.origin.lat) * tripLat + (c.lng - params.origin.lng) * tripLng) / tripLenSq;

  const ordered: Array<{ c: Coordinates; via: boolean }> = (params.waypoints ?? []).map((c) => ({
    c,
    via: false,
  }));

  for (const vp of params.viaPoints ?? []) {
    const vpProj = projOf(vp);
    const insertAt = ordered.findIndex((item) => projOf(item.c) > vpProj);
    if (insertAt === -1) ordered.push({ c: vp, via: true });
    else ordered.splice(insertAt, 0, { c: vp, via: true });
  }

  const body: Record<string, unknown> = {
    origin: toWaypoint(params.origin),
    destination: toWaypoint(params.destination),
    intermediates: ordered.map((item) =>
      item.via ? { ...toWaypoint(item.c), via: true } : toWaypoint(item.c),
    ),
    travelMode,
    computeAlternativeRoutes: false,
    languageCode: 'en-US',
    units: 'METRIC',
  };

  if (travelMode === 'DRIVE') {
    body.routingPreference = 'TRAFFIC_AWARE';
    body.routeModifiers = {
      avoidTolls: Boolean(params.avoidTolls),
      avoidHighways: Boolean(params.avoidHighways),
    };
  }

  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': [
        'routes.duration',
        'routes.staticDuration',
        'routes.distanceMeters',
        'routes.polyline.encodedPolyline',
        'routes.legs.duration',
        'routes.legs.staticDuration',
        'routes.legs.distanceMeters',
        'routes.legs.startLocation',
        'routes.legs.endLocation',
      ].join(','),
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Routes API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    routes?: Array<{
      distanceMeters?: number;
      duration?: string;
      staticDuration?: string;
      polyline?: { encodedPolyline?: string };
      legs?: Array<{
        distanceMeters?: number;
        duration?: string;
        staticDuration?: string;
        startLocation?: { latLng?: { latitude: number; longitude: number } };
        endLocation?: { latLng?: { latitude: number; longitude: number } };
      }>;
    }>;
  };

  const route = data.routes?.[0];
  if (!route || !route.polyline?.encodedPolyline) {
    throw new Error('Routes API returned no viable route');
  }

  const durationSeconds = parseDurationSeconds(route.duration);
  const staticDurationSeconds =
    parseDurationSeconds(route.staticDuration) || durationSeconds;

  console.log(
    `🛣️ [Routes] mode=${travelMode} avoidTolls=${Boolean(params.avoidTolls)} avoidHwys=${Boolean(params.avoidHighways)} stops=${params.waypoints?.length ?? 0} via=${params.viaPoints?.length ?? 0} dist=${((route.distanceMeters ?? 0) / 1000).toFixed(1)}km dur=${Math.round(durationSeconds / 60)}m`,
  );

  return {
    distanceMeters: route.distanceMeters ?? 0,
    durationSeconds,
    staticDurationSeconds,
    trafficDelaySeconds: Math.max(0, durationSeconds - staticDurationSeconds),
    encodedPolyline: route.polyline.encodedPolyline,
    legs: (route.legs ?? []).map((leg) => ({
      distanceMeters: leg.distanceMeters ?? 0,
      durationSeconds: parseDurationSeconds(leg.duration),
      staticDurationSeconds: parseDurationSeconds(leg.staticDuration),
      startLocation: {
        lat: leg.startLocation?.latLng?.latitude ?? params.origin.lat,
        lng: leg.startLocation?.latLng?.longitude ?? params.origin.lng,
      },
      endLocation: {
        lat: leg.endLocation?.latLng?.latitude ?? params.destination.lat,
        lng: leg.endLocation?.latLng?.longitude ?? params.destination.lng,
      },
    })),
    source: 'google_routes',
  };
}

const SAFE_PHOTO_REF = /^places\/[A-Za-z0-9._-]+\/photos\/[A-Za-z0-9._-]+$/;

/** Securely fetch a venue photo through our backend so the Google API key stays hidden. */
export async function fetchPlacePhoto(
  photoRef: string,
  maxWidthPx = 640,
): Promise<{ buffer: Buffer; contentType: string }> {
  if (!SAFE_PHOTO_REF.test(photoRef)) {
    throw new Error('Invalid photo reference format');
  }
  const key = requireMapsKey();
  const width = Math.min(Math.max(maxWidthPx, 200), 1200);
  const res = await fetch(
    `https://places.googleapis.com/v1/${photoRef}/media?maxWidthPx=${width}&key=${key}`,
    {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: 'follow',
      headers: { Accept: 'image/*' },
    },
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Photo API HTTP ${res.status}: ${txt.slice(0, 120)}`);
  }
  const contentType = res.headers.get('content-type') || 'image/jpeg';
  const arrayBuf = await res.arrayBuffer();
  console.log(`🖼️ [Photo] OK ${contentType} ${arrayBuf.byteLength} bytes`);
  return { buffer: Buffer.from(arrayBuf), contentType };
}
import { z } from 'zod';

export const CoordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Coordinates = z.infer<typeof CoordinatesSchema>;

export const TravelModeSchema = z.enum(['DRIVE', 'WALK', 'BICYCLE']);
export type TravelMode = z.infer<typeof TravelModeSchema>;

export const RouteModeSchema = z.enum([
  'fastest',
  'fewest_stops',
  'accessible',
  'eco',
]);
export type RouteMode = z.infer<typeof RouteModeSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  timestamp: z.string(),
  database: z.enum(['connected', 'disconnected']),
  environment: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const PreferenceCategorySchema = z.enum([
  'routing',
  'accessibility',
  'fuel',
  'places',
  'general',
]);
export type PreferenceCategory = z.infer<typeof PreferenceCategorySchema>;

export const CreatePreferenceSchema = z.object({
  key: z.string().min(1).max(60),
  value: z.string().min(1).max(200),
  category: PreferenceCategorySchema.default('general'),
  enabled: z.boolean().default(true),
});
export type CreatePreferenceInput = z.infer<typeof CreatePreferenceSchema>;

export const VoicePersonaSchema = z.enum(['copilot', 'nl_local', 'unhinged']);
export type VoicePersona = z.infer<typeof VoicePersonaSchema>;

export const VoiceNameSchema = z.enum(['Aoede', 'Kore', 'Puck', 'Sulafat']);
export type VoiceName = z.infer<typeof VoiceNameSchema>;

export const PlaceCandidateSchema = z.object({
  placeId: z.string(),
  name: z.string(),
  formattedAddress: z.string(),
  location: CoordinatesSchema,
  rating: z.number().nullable().optional(),
  userRatingCount: z.number().nullable().optional(),
  types: z.array(z.string()).default([]),
  openNow: z.boolean().nullable().optional(),
  openingHours: z.array(z.string()).nullable().optional(),
  priceLevel: z.string().nullable().optional(),
  priceRange: z.string().nullable().optional(),
  wheelchairAccessibleParking: z.boolean().nullable().optional(),
  wheelchairAccessibleEntrance: z.boolean().nullable().optional(),
  editorialSummary: z.string().nullable().optional(),
  photoRef: z.string().nullable().optional(),
  source: z
    .enum(['google_geocoding', 'google_places', 'simulated_fixture'])
    .default('google_places'),
});
export type PlaceCandidate = z.infer<typeof PlaceCandidateSchema>;

export const RouteLegSchema = z.object({
  distanceMeters: z.number(),
  durationSeconds: z.number(),
  staticDurationSeconds: z.number(),
  startLocation: CoordinatesSchema,
  endLocation: CoordinatesSchema,
});
export type RouteLeg = z.infer<typeof RouteLegSchema>;

export const ComputedRouteSchema = z.object({
  distanceMeters: z.number(),
  durationSeconds: z.number(),
  staticDurationSeconds: z.number(),
  encodedPolyline: z.string(),
  legs: z.array(RouteLegSchema),
  trafficDelaySeconds: z.number(),
  source: z.literal('google_routes'),
});
export type ComputedRoute = z.infer<typeof ComputedRouteSchema>;

/* ---------- Agentic Planner & Optimizer Schemas ---------- */

export const TripStopProposalSchema = z.object({
  role: z.enum(['origin', 'waypoint', 'destination']),
  stopType: z.string().optional(),
  placeId: z.string().nullable(),
  name: z.string(),
  formattedAddress: z.string(),
  location: CoordinatesSchema,
  estimatedStayMin: z.number().int().min(0),
  wheelchairAccessibleParking: z.boolean().nullable().optional(),
  openNow: z.boolean().nullable().optional(),
  openingHours: z.array(z.string()).nullable().optional(),
  priceLevel: z.string().nullable().optional(),
  priceRange: z.string().nullable().optional(),
  rating: z.number().nullable().optional(),
  photoRef: z.string().nullable().optional(),
  dwellReason: z.string().optional(),
  dataSource: z
    .enum(['google_geocoding', 'google_places', 'simulated_fixture', 'user_origin'])
    .default('google_places'),
});
export type TripStopProposal = z.infer<typeof TripStopProposalSchema>;

export const RouteOptionSchema = z.object({
  id: z.string(),
  mode: RouteModeSchema,
  label: z.string(),
  reason: z.string(),
  travelMode: TravelModeSchema,
  route: ComputedRouteSchema,
  orderedStops: z.array(TripStopProposalSchema),
  driveSeconds: z.number(),
  stopSeconds: z.number(),
  totalSeconds: z.number(),
  trafficDelaySeconds: z.number(),
  confidence: z.enum(['high', 'medium', 'low']),
  confidenceNote: z.string(),
  estimatedArrivalIso: z.string(),
  meetsDeadline: z.boolean(),
  minutesOver: z.number(),
  avoidTollsUsed: z.boolean(),
});
export type RouteOption = z.infer<typeof RouteOptionSchema>;

export const ConflictFixSchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string(),
  actionType: z.enum(['drop_stop', 'shift_deadline', 'direct_only']),
  dropStopType: z.string().optional(),
  newDeadlineIso: z.string().optional(),
});
export type ConflictFix = z.infer<typeof ConflictFixSchema>;

export const TraceStepSchema = z.object({
  tool: z.string(),
  summary: z.string(),
  status: z.enum(['ok', 'retried', 'failed', 'blocked']),
  durationMs: z.number(),
  attempts: z.number().int().min(1),
});
export type TraceStep = z.infer<typeof TraceStepSchema>;

export const ChatTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(600),
});
export type ChatTurn = z.infer<typeof ChatTurnSchema>;

export const AgentPlanRequestSchema = z.object({
  message: z.string().min(2).max(600),
  origin: CoordinatesSchema,
  originLabel: z.string().max(120).default('Current location'),
  travelMode: TravelModeSchema.default('DRIVE'),
  conversationHistory: z.array(ChatTurnSchema).max(16).default([]),
  lastCandidates: z.array(PlaceCandidateSchema).max(8).default([]),
  selectedDestination: PlaceCandidateSchema.optional(),
  mustArriveByOverride: z.string().datetime().optional(),
  droppedStopTypes: z.array(z.string()).default([]),
  directOnly: z.boolean().default(false),
  persona: VoicePersonaSchema.default('copilot'),
  // Explicit demo/eval triggers
  simulateToolFailure: z.boolean().default(false),
  simulateAiTimeout: z.boolean().default(false),
  simulateInjection: z.boolean().default(false),
  activeTrip: z
  .object({
    destination: PlaceCandidateSchema,
    waypoints: z.array(TripStopProposalSchema).default([]),
    driveSeconds: z.number(),
    stopSeconds: z.number(),
    totalSeconds: z.number(),
  })
  .optional(),
});
export type AgentPlanRequest = z.infer<typeof AgentPlanRequestSchema>;

export const AgentResponseSchema = z.object({
  type: z.enum(['clarify', 'answer', 'conflict', 'proposal', 'fallback']),
  requestId: z.string(),
  promptVersion: z.string(),
  summary: z.string(),
  spokenSummary: z.string(),
  rawUserInput: z.string(),
  appliedPreferences: z.array(
    z.object({
      key: z.string(),
      value: z.string(),
      category: z.string(),
    }),
  ),
  clarification: z
    .object({
      question: z.string(),
      candidates: z.array(PlaceCandidateSchema),
      quickReplies: z.array(z.string()).default([]),
      candidateKind: z.enum(['destination', 'stop']).default('destination'),
    })
    .optional(),
  conflict: z
    .object({
      deadlineIso: z.string(),
      requiredSeconds: z.number(),
      availableSeconds: z.number(),
      minutesShort: z.number(),
      explanation: z.string(),
      fixes: z.array(ConflictFixSchema),
    })
    .optional(),
  options: z.array(RouteOptionSchema).optional(),
  injectionBlocked: z.boolean().default(false),
  fallbackReason: z.string().optional(),
  trace: z.array(TraceStepSchema),
  metrics: z.object({
    model: z.string(),
    latencyMs: z.number(),
    inputTokens: z.number(),
    outputTokens: z.number(),
    estCostUsd: z.number(),
    retries: z.number(),
  }),
});
export type AgentResponse = z.infer<typeof AgentResponseSchema>;

/* ---------- Saved Trips & History ---------- */

export const SaveTripRequestSchema = z.object({
  confirmed: z.literal(true),
  title: z.string().min(2).max(120),
  rawRequest: z.string().max(600).optional(),
  routeOption: RouteOptionSchema,
  appliedPreferences: z
    .array(
      z.object({
        key: z.string(),
        value: z.string(),
        category: z.string(),
      }),
    )
    .default([]),
  arrivalDeadlineIso: z.string().datetime().nullable().optional(),
});
export type SaveTripRequest = z.infer<typeof SaveTripRequestSchema>;

export const SavedTripStopSchema = z.object({
  id: z.string(),
  stopOrder: z.number(),
  role: z.enum(['origin', 'waypoint', 'destination']),
  placeId: z.string().nullable(),
  name: z.string(),
  address: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  estimatedStayMin: z.number(),
  accessibilityVerified: z.boolean().nullable(),
  dataSource: z.string(),
});
export type SavedTripStop = z.infer<typeof SavedTripStopSchema>;

export const SavedTripSchema = z.object({
  id: z.string(),
  title: z.string(),
  rawRequest: z.string().nullable(),
  status: z.string(),
  routeMode: RouteModeSchema,
  arrivalDeadline: z.string().nullable(),
  originLabel: z.string(),
  originLat: z.number(),
  originLng: z.number(),
  totalDistanceM: z.number(),
  totalDurationS: z.number(),
  staticDurationS: z.number().nullable(),
  encodedPolyline: z.string().nullable(),
  appliedPreferences: z.array(
    z.object({
      key: z.string(),
      value: z.string(),
      category: z.string(),
    }),
  ),
  createdAt: z.string(),
  stops: z.array(SavedTripStopSchema),
});
export type SavedTrip = z.infer<typeof SavedTripSchema>;

/* ---------- Mid-Trip Modification ---------- */

export const ModifyTripRequestSchema = z.object({
  instruction: z.string().min(2).max(400),
  currentPosition: CoordinatesSchema,
  currentStops: z.array(TripStopProposalSchema).min(2),
  travelMode: TravelModeSchema.default('DRIVE'),
  arrivalDeadlineIso: z.string().datetime().nullable().optional(),
  currentDurationSeconds: z.number().min(0),
  avoidTolls: z.boolean().default(false),
  persona: VoicePersonaSchema.default('copilot'),
});
export type ModifyTripRequest = z.infer<typeof ModifyTripRequestSchema>;

export const ModifyTripResponseSchema = z.object({
  action: z.enum(['confirm_change', 'conflict', 'clarify']),
  summary: z.string(),
  spokenSummary: z.string(),
  addedStop: TripStopProposalSchema.nullable().optional(),
  updatedStops: z.array(TripStopProposalSchema).optional(),
  updatedRoute: ComputedRouteSchema.optional(),
  deltaSeconds: z.number().default(0),
  newEtaIso: z.string().optional(),
  meetsDeadline: z.boolean().default(true),
  minutesOver: z.number().default(0),
});
export type ModifyTripResponse = z.infer<typeof ModifyTripResponseSchema>;
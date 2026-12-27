import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  ColorScheme,
  Map,
} from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Bike,
  BookmarkCheck,
  Brain,
  Car,
  FlaskConical,
  Footprints,
  History,
  LocateFixed,
  MapPinOff,
  Moon,
  Navigation,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
  Mic,
  Settings
} from 'lucide-react';
import type {
  AgentResponse,
  ComputedRoute,
  ConflictFix,
  Coordinates,
  PlaceCandidate,
  PreferenceCategory,
  RouteOption,
  SavedTrip,
  TravelMode,
  TripStopProposal,
  ModifyTripResponse
} from '@nav/shared';
import { CameraSync } from './components/CameraSync';
import { FallbackForm } from './components/FallbackForm';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MemoryDrawer, type SavedPreference } from './components/MemoryDrawer';
import { TripSummaryCard } from './components/TripSummaryCard';
import { RouteOverlay } from './components/RouteOverlay';
import { VoiceOrb, type OrbPhase } from './components/VoiceOrb';
import { SettingsDrawer, type SttEngine } from './components/SettingsDrawer';
import { InlineVoicePanel } from './features/voice/InLineVoicePanel';
import { useVoiceAgent } from './features/voice/useVoiceAgent';
import { EngineeringLabDrawer } from './features/lab/EngineeringLabDrawer';
import { IdleOrbitCamera } from './components/IdleOrbitCamera';
import { TripBreakdownBar } from './components/TripBreakdownBar';
import {
  LiveNavHUD,
  NavMapDriver,
  type DisruptionEvent,
} from './features/navigation/LiveNavHUD';
import {
  minDistanceToPolylineMeters,
  offsetCoordinateMeters,
  samplePolyline,
} from './utils/geo';
import {
  decodePolyline,
  formatClock,
  formatDistance,
  formatDuration,
} from './utils/polyline';
import { SpotlightHero } from './features/planner/SpotlightHero';
import { CandidateTileList } from './components/CandidateTileList';
import { CloudCurtain } from './components/CloudCurtain';

type LocationState =
  | { status: 'idle' }
  | { status: 'requesting' }
  | { status: 'granted'; coords: Coordinates }
  | { status: 'denied'; reason: string };

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  options?: RouteOption[];
  appliedPreferences?: AgentResponse['appliedPreferences'];
  requestId?: string;
  rawUserInput?: string;
  deadlineIso?: string | null;
}

const FALLBACK_CITY: Coordinates = { lat: 47.5615, lng: -52.7126 }; // Downtown St. John's, NL
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
const MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined) || 'DEMO_MAP_ID';

const MODE_COLORS: Record<string, string> = {
  fastest: '#0ea5e9',
  eco: '#10b981',
  accessible: '#8b5cf6',
  fewest_stops: '#f59e0b',
};

function stopSpeaking() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

export default function App() {
  const [dark, setDark] = useState(true);
  const [voiceReplies, setVoiceReplies] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sttEngine, setSttEngine] = useState<SttEngine>('browser');
  const [location, setLocation] = useState<LocationState>({ status: 'idle' });
  const [gpsPanTrigger, setGpsPanTrigger] = useState(0);
  const [travelMode, setTravelMode] = useState<TravelMode>('DRIVE');
  const [prompt, setPrompt] = useState('');
  const [planning, setPlanning] = useState(false);

  // Clean multi-turn conversation + agent state
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [agentRes, setAgentRes] = useState<AgentResponse | null>(null);
  const [selectedOptId, setSelectedOptId] = useState<string | null>(null);
  const [activePlanTurnIdx, setActivePlanTurnIdx] = useState<number | null>(null);
  const [dwellOverrides, setDwellOverrides] = useState<Record<number, number>>({});
  const [openPlaceIdx, setOpenPlaceIdx] = useState<number | null>(null);
  const [highlightedStopIdx, setHighlightedStopIdx] = useState<number | null>(null);
  const [fallbackRoute, setFallbackRoute] = useState<{
    dest: PlaceCandidate;
    route: ComputedRoute;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Drawers
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTrips, setHistoryTrips] = useState<SavedTrip[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loadedTrip, setLoadedTrip] = useState<SavedTrip | null>(null);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [preferences, setPreferences] = useState<SavedPreference[]>([]);
  const [prefsLoading, setPrefsLoading] = useState(false);

  // Engineering Layer (hidden from Driver View — press ⌘E / Ctrl+E)
  const [labOpen, setLabOpen] = useState(false);
  const [simToolFail, setSimToolFail] = useState(false);
  const [simAiTimeout, setSimAiTimeout] = useState(false);
  const [simInjection, setSimInjection] = useState(false);

  // Live 3D Navigation HUD state
  const [navActive, setNavActive] = useState(false);
  const [navPolyline, setNavPolyline] = useState<string | null>(null);
  const [navStops, setNavStops] = useState<TripStopProposal[]>([]);
  const [navLegs, setNavLegs] = useState<ComputedRoute['legs']>([]);
  const [navDurationS, setNavDurationS] = useState(0);
  const [navDistanceM, setNavDistanceM] = useState(0);
  const [navProgress, setNavProgress] = useState(0);
  const [navPlaying, setNavPlaying] = useState(false);
  const [navSpeed, setNavSpeed] = useState(1);
  const [navFollow3D, setNavFollow3D] = useState(true);
  const [showSimControls, setShowSimControls] = useState(false);
  const [offRoutePos, setOffRoutePos] = useState<Coordinates | null>(null);
  const [offRouteDistM, setOffRouteDistM] = useState(0);
  const [recalculating, setRecalculating] = useState(false);
  const [disruption, setDisruption] = useState<DisruptionEvent | null>(null);
  const [disruptionLoading, setDisruptionLoading] = useState(false);

  const activeCenter =
    location.status === 'granted' ? location.coords : FALLBACK_CITY;
  const locationResolved =
    location.status === 'granted' || location.status === 'denied';
  const [introCardReady, setIntroCardReady] = useState(false);
  
  useEffect(() => {
    if (!locationResolved) return;
    const id = setTimeout(() => setIntroCardReady(true), 750);
    return () => clearTimeout(id);
  }, [locationResolved]);

  const activePlanTurn =
    activePlanTurnIdx !== null ? chatTurns[activePlanTurnIdx] ?? null : null;
  const activeOptions = activePlanTurn?.options ?? agentRes?.options ?? [];
  const selectedOption: RouteOption | null =
    activeOptions.find((o) => o.id === selectedOptId) ?? activeOptions[0] ?? null;
  const orbPhase: OrbPhase = planning
  ? 'thinking'
  : agentRes?.type === 'clarify'
    ? 'listening'
    : 'idle';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
  requestLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setLabOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 60fps smooth nav playback loop
  const navPath = useMemo(
    () => (navPolyline ? decodePolyline(navPolyline) : []),
    [navPolyline],
  );
  const navSample = useMemo(
    () => samplePolyline(navPath, navProgress),
    [navPath, navProgress],
  );
  const vehiclePosition = offRoutePos ?? navSample.position;
  // Track which leg the car is currently on using cumulative leg distances from Google Routes
  const nextStopIdx = useMemo(() => {
    if (navStops.length < 2) return 1;
    const traveledM = navProgress * navDistanceM;
    let cumM = 0;
    for (let i = 0; i < navLegs.length; i++) {
      cumM += navLegs[i]!.distanceMeters;
      if (traveledM < cumM) {
        return Math.min(i + 1, navStops.length - 1);
      }
    }
    return navStops.length - 1;
  }, [navProgress, navDistanceM, navLegs, navStops.length]);

  const remainingWaypoints = useMemo(
    () => navStops.slice(nextStopIdx, -1).filter((s) => s.role === 'waypoint'),
    [navStops, nextStopIdx],
  );

  useEffect(() => {
    if (!navActive || !navPlaying || navDistanceM <= 0) return;
    let rafId = 0;
    let lastTime = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const deltaFrac = (15 * navSpeed * dt) / Math.max(navDistanceM, 1400);
      setNavProgress((prev) => {
        const next = prev + deltaFrac;
        if (next >= 1) {
          setNavPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [navActive, navPlaying, navSpeed, navDistanceM]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const [pendingMod, setPendingMod] = useState<ModifyTripResponse | null>(null);

  function confirmPendingMod() {
    if (!pendingMod?.updatedRoute || !pendingMod.updatedStops) return;
    setNavPolyline(pendingMod.updatedRoute.encodedPolyline);
    setNavStops(pendingMod.updatedStops);
    setNavLegs(pendingMod.updatedRoute.legs);
    setNavDurationS(pendingMod.updatedRoute.durationSeconds);
    setNavDistanceM(pendingMod.updatedRoute.distanceMeters);
    setNavProgress(0);
    setNavPlaying(true);
    setPendingMod(null);
    showToast('Mid-trip update confirmed ✓');
  }

  const voiceAgent = useVoiceAgent({
    onUtterance: async (transcript) => {
      // Voice confirmation / cancel for pending mid-trip change!
      if (pendingMod) {
        if (/\b(confirm|yes|yeah|yep|go ahead|do it|sounds good)\b/i.test(transcript)) {
          confirmPendingMod();
          return { spokenReply: 'Updated your route. Driving safe now!', expectFollowUp: false };
        }
        if (/\b(cancel|no|nope|never mind|keep)\b/i.test(transcript)) {
          setPendingMod(null);
          return { spokenReply: 'Keeping your current route.', expectFollowUp: true };
        }
      }

      // If Live 3D Navigation is active -> route into Mid-Trip Modify endpoint (Scenario 3!)
      if (navActive && navStops.length >= 2) {
        const dest = navStops[navStops.length - 1]!;
        const currentOriginStop: TripStopProposal = {
          role: 'origin',
          placeId: null,
          name: 'Current position',
          formattedAddress: 'Current position',
          location: vehiclePosition,
          estimatedStayMin: 0,
          dataSource: 'user_origin',
        };
        const res = await fetch('/api/agent/modify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            instruction: transcript,
            currentPosition: vehiclePosition,
            currentStops: [currentOriginStop, ...remainingWaypoints, dest],
            travelMode,
            arrivalDeadlineIso: agentRes?.conflict?.deadlineIso ?? null,
            currentDurationSeconds: Math.max(60, navDurationS * (1 - navProgress)),
            persona: voiceAgent.persona,
          }),
        });
        const mod: ModifyTripResponse = await res.json();
        if (mod.action === 'confirm_change' || mod.action === 'conflict') {
          setPendingMod(mod);
        }
        return { spokenReply: mod.spokenSummary, expectFollowUp: true };
      }

      // Otherwise run normal multi-turn trip planner!
      const data = await runPlanner({ message: transcript, silent: true });
      return {
        spokenReply: data?.spokenSummary ?? "I couldn't plan that right now.",
        expectFollowUp: true,
      };
    },
  });

  const isDocked = Boolean(
    planning ||
    voiceAgent.open ||
    chatTurns.length > 0 ||
    agentRes ||
    fallbackRoute ||
    loadedTrip,
  );

  function resetToHome() {
    stopSpeaking();
    voiceAgent.stopPlayback();
    setChatTurns([]);
    setAgentRes(null);
    setSelectedOptId(null);
    setDwellOverrides({});
    setOpenPlaceIdx(null);
    setFallbackRoute(null);
    setLoadedTrip(null);
    setPrompt('');
    setError(null);
    setActivePlanTurnIdx(null);
  }

  function requestLocation() {
    if (!navigator.geolocation) {
      setLocation({ status: 'denied', reason: "Geolocation unsupported. Using St. John's." });
      return;
    }
    setLocation({ status: 'requesting' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          status: 'granted',
          coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        });
        setGpsPanTrigger((n) => n + 1);
      },
      (err) =>
        setLocation({
          status: 'denied',
          reason: err.message || "Location denied. Using St. John's.",
        }),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function runPlanner(overrides?: {
    message?: string;
    selectedDestination?: PlaceCandidate;
    mustArriveByOverride?: string;
    droppedStopTypes?: string[];
    directOnly?: boolean;
    silent?: boolean;
  }): Promise<AgentResponse | null> {
    const message = (overrides?.message ?? prompt).trim();
    if (!message) return null;

    stopSpeaking();
    voiceAgent.stopPlayback();
    const nextHistory: ChatTurn[] = [
      ...chatTurns,
      { role: 'user', content: message },
    ];
    setChatTurns(nextHistory);
    setPrompt('');
    setPlanning(true);
    setError(null);
    setFallbackRoute(null);
    setLoadedTrip(null);
    setOpenPlaceIdx(null);
    setDwellOverrides({});

    try {
      const res = await fetch('/api/agent/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          origin: activeCenter,
          originLabel:
            location.status === 'granted' ? 'Current location' : "St. John's, NL",
          travelMode,
          conversationHistory: chatTurns,
          selectedDestination: overrides?.selectedDestination,
          mustArriveByOverride: overrides?.mustArriveByOverride,
          droppedStopTypes: overrides?.droppedStopTypes ?? [],
          directOnly: overrides?.directOnly ?? false,
          simulateToolFailure: simToolFail,
          simulateAiTimeout: simAiTimeout,
          simulateInjection: simInjection,
          persona: voiceAgent.persona,
          lastCandidates: agentRes?.clarification?.candidates ?? [],
          activeTrip: selectedOption
            ? {
                destination: {
                  placeId: selectedOption.orderedStops[selectedOption.orderedStops.length - 1]!.placeId ?? 'user-origin-home',
                  name: selectedOption.orderedStops[selectedOption.orderedStops.length - 1]!.name,
                  formattedAddress: selectedOption.orderedStops[selectedOption.orderedStops.length - 1]!.formattedAddress,
                  location: selectedOption.orderedStops[selectedOption.orderedStops.length - 1]!.location,
                  types: [],
                  source: 'google_places',
                },
                waypoints: selectedOption.orderedStops.slice(1, -1),
                driveSeconds: selectedOption.driveSeconds,
                stopSeconds: selectedOption.stopSeconds,
                totalSeconds: selectedOption.totalSeconds,
              }
            : undefined,
        }),
      });
      const data: AgentResponse = await res.json();
      if (!res.ok) {
        throw new Error((data as unknown as { error?: string }).error || 'Planner failed');
      }
      setAgentRes((prev) =>
        data.type === 'answer' && prev?.options?.length
          ? { ...data, options: prev.options }
          : data,
      );
      if (data.type !== 'answer') {
        setSelectedOptId(data.options?.[0]?.id ?? null);
      }

      const assistantTurn: ChatTurn = {
        role: 'assistant',
        content: data.summary,
        options: data.options,
        appliedPreferences: data.appliedPreferences,
        requestId: data.requestId,
        rawUserInput: data.rawUserInput,
        deadlineIso: data.conflict?.deadlineIso ?? null,
      };
      const updatedTurns = [...nextHistory, assistantTurn];
      setChatTurns(updatedTurns);
      if (data.options?.length) {
        setActivePlanTurnIdx(updatedTurns.length - 1);
      }
      if (!overrides?.silent && voiceReplies && data.spokenSummary) {
        void voiceAgent.speakWithGemini(data.spokenSummary);
      }
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
      return null;
    } finally {
      setPlanning(false);
    }
  }

  function applyConflictFix(fix: ConflictFix) {
    if (!agentRes) return;
    if (fix.actionType === 'shift_deadline' && fix.newDeadlineIso) {
      runPlanner({
        message: `Move arrival to ${formatClock(fix.newDeadlineIso)}`,
        mustArriveByOverride: fix.newDeadlineIso,
      });
    } else if (fix.actionType === 'drop_stop' && fix.dropStopType) {
      runPlanner({
        message: `Drop ${fix.dropStopType}`,
        droppedStopTypes: [fix.dropStopType],
      });
    } else if (fix.actionType === 'direct_only') {
      runPlanner({ message: 'Go direct without stops', directOnly: true });
    }
  }

  function liveStopSeconds(opt: RouteOption): number {
    return opt.orderedStops.reduce((sum, s, i) => {
      if (s.role !== 'waypoint') return sum;
      return sum + (dwellOverrides[i] ?? s.estimatedStayMin) * 60;
    }, 0);
  }

  function liveTotalSeconds(opt: RouteOption): number {
    return opt.driveSeconds + liveStopSeconds(opt);
  }

  async function confirmAndSaveTrip() {
    if (!selectedOption) return;
    const reqId = activePlanTurn?.requestId ?? agentRes?.requestId;
    if (!reqId) return;

    setSaving(true);
    try {
      const destStop = selectedOption.orderedStops[selectedOption.orderedStops.length - 1];
      const title = `${destStop?.name ?? 'Planned Trip'} (${selectedOption.label})`;
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `${reqId}:${selectedOption.id}`,
        },
        body: JSON.stringify({
          confirmed: true,
          title,
          rawRequest: activePlanTurn?.rawUserInput ?? agentRes?.rawUserInput,
          routeOption: {
            ...selectedOption,
            totalSeconds: liveTotalSeconds(selectedOption),
            stopSeconds: liveStopSeconds(selectedOption),
          },
          appliedPreferences:
            activePlanTurn?.appliedPreferences ?? agentRes?.appliedPreferences ?? [],
          arrivalDeadlineIso:
            activePlanTurn?.deadlineIso ?? agentRes?.conflict?.deadlineIso ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save trip');
      showToast(data.duplicate ? 'Already saved' : 'Saved to Trips ✓');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save trip');
    } finally {
      setSaving(false);
    }
  }

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/trips');
      const data = await res.json();
      if (res.ok) setHistoryTrips(data.trips ?? []);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function deleteTrip(id: string) {
    await fetch(`/api/trips/${id}`, { method: 'DELETE' });
    setHistoryTrips((prev) => prev.filter((t) => t.id !== id));
    if (loadedTrip?.id === id) setLoadedTrip(null);
    showToast('Trip deleted');
  }

  async function clearAllHistory() {
    await fetch('/api/trips', { method: 'DELETE' });
    setHistoryTrips([]);
    setLoadedTrip(null);
    showToast('History cleared');
  }

  async function loadPreferences() {
    setPrefsLoading(true);
    try {
      const res = await fetch('/api/preferences');
      const data = await res.json();
      if (res.ok) setPreferences(data.preferences ?? []);
    } finally {
      setPrefsLoading(false);
    }
  }

  async function addPreference(pref: {
    key: string;
    value: string;
    category: PreferenceCategory;
  }) {
    const res = await fetch('/api/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pref),
    });
    if (res.ok) {
      await loadPreferences();
      showToast(`Saved: ${pref.key.replace(/_/g, ' ')}`);
    }
  }

  async function togglePreference(id: string, enabled: boolean) {
    const res = await fetch(`/api/preferences/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (res.ok) {
      setPreferences((prev) => prev.map((p) => (p.id === id ? { ...p, enabled } : p)));
    }
  }

  async function deletePreference(id: string) {
    const res = await fetch(`/api/preferences/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setPreferences((prev) => prev.filter((p) => p.id !== id));
      showToast('Memory deleted');
    }
  }

  function startNavigation(opt?: RouteOption) {
    const target = opt ?? selectedOption;
    if (!target) return;
    stopSpeaking();
    voiceAgent.stopPlayback();
    setOpenPlaceIdx(null);
    setNavPolyline(target.route.encodedPolyline);
    setNavStops(target.orderedStops);
    setNavLegs(selectedOption!.route.legs);
    setNavDurationS(target.route.durationSeconds);
    setNavDistanceM(target.route.distanceMeters);
    setNavProgress(0);
    setNavPlaying(true);
    setNavFollow3D(true);
    setShowSimControls(false);
    setOffRoutePos(null);
    setOffRouteDistM(0);
    setDisruption(null);
    setNavActive(true);
  }

  function exitNavigation() {
    setNavActive(false);
    setNavPlaying(false);
    setOffRoutePos(null);
    setOffRouteDistM(0);
    setDisruption(null);
  }

  async function handleNudgeOffRoute() {
    if (navPath.length === 0) return;
    const dest = navStops[navStops.length - 1];
    if (!dest) return;

    const nudged = offsetCoordinateMeters(navSample.position, navSample.heading + 90, 120);
    const dist = minDistanceToPolylineMeters(nudged, navPath);
    const keepStops = remainingWaypoints; // preserve every unvisited stop!

    setNavPlaying(false);
    setOffRoutePos(nudged);
    setOffRouteDistM(dist);
    setRecalculating(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      const res = await fetch('/api/routes/recalculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: nudged,
          destination: dest.location,
          waypoints: keepStops.map((s) => s.location),
          travelMode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.route) throw new Error(data.error || 'Recalculate failed');

      const newOrigin: TripStopProposal = {
        role: 'origin',
        placeId: null,
        name: 'Recalculated position',
        formattedAddress: 'Recalculated position',
        location: nudged,
        estimatedStayMin: 0,
        dataSource: 'user_origin',
      };
      setNavPolyline(data.route.encodedPolyline);
      setNavLegs(data.route.legs);
      setNavStops([newOrigin, ...keepStops, dest]);
      setNavDurationS(data.route.durationSeconds);
      setNavDistanceM(data.route.distanceMeters);
      setNavProgress(0);
      setOffRoutePos(null);
      setOffRouteDistM(0);
      setNavPlaying(true);
      showToast(
        keepStops.length > 0
          ? `Off-route recovered · keeping ${keepStops.length} stop(s)`
          : 'Off-route recovered',
      );
    } catch (err) {
      setOffRoutePos(null);
      setOffRouteDistM(0);
      setError(err instanceof Error ? err.message : 'Recalculation failed');
    } finally {
      setRecalculating(false);
    }
  }

  async function handleSimulateClosure() {
    if (navPath.length === 0) return;
    const dest = navStops[navStops.length - 1];
    if (!dest) return;
    const blockedPt = samplePolyline(navPath, Math.min(0.85, navProgress + 0.25)).position;
    const keepStops = remainingWaypoints; // preserve every unvisited stop!

    setDisruptionLoading(true);
    setNavPlaying(false);
    try {
      const res = await fetch('/api/disruptions/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPosition: navSample.position,
          destination: dest.location,
          waypoints: keepStops.map((s) => s.location),
          blockedPoint: blockedPt,
          travelMode,
          currentRemainingSeconds: Math.max(60, navDurationS * (1 - navProgress)),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.disruption) throw new Error(data.error || 'Simulation failed');
      setDisruption(data.disruption);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Disruption simulation failed');
    } finally {
      setDisruptionLoading(false);
    }
  }

  function acceptDisruptionReroute() {
    if (!disruption) return;
    const dest = navStops[navStops.length - 1];
    if (!dest) return;
    const keepStops = remainingWaypoints;
    const newOrigin: TripStopProposal = {
      role: 'origin',
      placeId: null,
      name: 'Rerouted position',
      formattedAddress: 'Rerouted position',
      location: navSample.position,
      estimatedStayMin: 0,
      dataSource: 'user_origin',
    };

    setNavPolyline(disruption.alternateRoute.encodedPolyline);
    setNavLegs(disruption.alternateRoute.legs);
    setNavStops([newOrigin, ...keepStops, dest]);
    setNavDurationS(disruption.alternateRoute.durationSeconds);
    setNavDistanceM(disruption.alternateRoute.distanceMeters);
    setNavProgress(0);
    setDisruption(null);
    setNavPlaying(true);
    showToast(
      keepStops.length > 0
        ? `Rerouted · keeping ${keepStops.length} stop(s)`
        : 'Rerouted around closure',
    );
  }

  // Pick active polyline & stops
  let activePolyline: string | null = null;
  let activeStops: TripStopProposal[] = [];
  let activeColor = '#0ea5e9';

  if (loadedTrip) {
    activePolyline = loadedTrip.encodedPolyline;
    activeColor = MODE_COLORS[loadedTrip.routeMode] ?? '#0ea5e9';
    activeStops = loadedTrip.stops.map((s) => ({
      role: s.role,
      placeId: s.placeId,
      name: s.name,
      formattedAddress: s.address ?? s.name,
      location: { lat: s.lat, lng: s.lng },
      estimatedStayMin: s.estimatedStayMin,
      wheelchairAccessibleParking: s.accessibilityVerified,
      dataSource: 'google_places',
    }));
  } else if (fallbackRoute) {
    activePolyline = fallbackRoute.route.encodedPolyline;
    activeColor = '#f59e0b';
    activeStops = [
      {
        role: 'origin',
        placeId: null,
        name: 'Start',
        formattedAddress: 'Start',
        location: activeCenter,
        estimatedStayMin: 0,
        dataSource: 'user_origin',
      },
      {
        role: 'destination',
        placeId: fallbackRoute.dest.placeId,
        name: fallbackRoute.dest.name,
        formattedAddress: fallbackRoute.dest.formattedAddress,
        location: fallbackRoute.dest.location,
        estimatedStayMin: 0,
        dataSource: fallbackRoute.dest.source,
      },
    ];
  } else if (
    (agentRes?.type === 'clarify' || agentRes?.type === 'answer') &&
    agentRes.clarification?.candidates.length
  ) {
    // Keep your active route line visible underneath while comparing candidate pins!
    activePolyline = selectedOption?.route.encodedPolyline ?? null;
    activeColor = selectedOption ? (MODE_COLORS[selectedOption.mode] ?? '#0ea5e9') : '#0ea5e9';
    activeStops = agentRes.clarification.candidates.map((c) => ({
      role: 'waypoint' as const,
      placeId: c.placeId,
      name: c.name,
      formattedAddress: c.formattedAddress,
      location: c.location,
      estimatedStayMin: 0,
      rating: c.rating ?? null,
      openNow: c.openNow ?? null,
      openingHours: c.openingHours ?? null,
      priceLevel: c.priceLevel ?? null,
      priceRange: c.priceRange ?? null,
      wheelchairAccessibleParking: c.wheelchairAccessibleParking ?? null,
      photoRef: c.photoRef ?? null,
      dataSource: c.source,
    }));
  } else if (selectedOption) {
    activePolyline = selectedOption.route.encodedPolyline;
    activeStops = selectedOption.orderedStops;
    activeColor = MODE_COLORS[selectedOption.mode] ?? '#0ea5e9';
  }

  return (
    <main className="relative h-full w-full overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Beat 1: Full-bleed Google Vector Map fades in & swoops down to 3D orbit */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: locationResolved ? 1 : 0 }}
        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        className="h-full w-full"
      >
        {MAPS_API_KEY ? (
          <APIProvider apiKey={MAPS_API_KEY}>
            <Map
              key={dark ? 'dark' : 'light'}
              defaultCenter={activeCenter}
              defaultZoom={12.2}
              mapId={MAPS_MAP_ID}
              colorScheme={dark ? ColorScheme.DARK : ColorScheme.LIGHT}
              disableDefaultUI
              gestureHandling="greedy"
              className="h-full w-full"
            >
              <CameraSync
                center={activeCenter}
                hasActiveRoute={Boolean(activePolyline) || navActive}
                triggerKey={gpsPanTrigger}
              />

              <IdleOrbitCamera
                active={locationResolved && !isDocked && !navActive}
                center={activeCenter}
              />

              {!navActive && (
                <AdvancedMarker position={activeCenter} title="Your location">
                  <div className="h-4 w-4 rounded-full border-2 border-white bg-sky-500 shadow-lg ring-4 ring-sky-500/30" />
                </AdvancedMarker>
              )}

              <RouteOverlay
                encodedPolyline={navActive ? navPolyline : activePolyline}
                stops={navActive ? navStops : activeStops}
                dark={dark}
                accentColor={activeColor}
                disableAutoFit={navActive}
                highlightedIndex={highlightedStopIdx}
                openPlaceIdx={openPlaceIdx}
                dwellOverrides={dwellOverrides}
                onChangeDwell={(idx, mins) =>
                  setDwellOverrides((prev) => ({ ...prev, [idx]: mins }))
                }
                onSelectStop={(idx) => setOpenPlaceIdx(idx)}
              />

              <NavMapDriver
                active={navActive}
                position={vehiclePosition}
                heading={navSample.heading}
                follow3D={navFollow3D}
                blockedPoint={disruption?.blockedPoint ?? null}
              />
            </Map>
          </APIProvider>
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-sm">
            Missing <code className="mx-1 font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in .env
          </div>
        )}
      </motion.div>

      {/* Beat 2: Full top & bottom parallax clouds fade in over the swooping 3D map */}
      <AnimatePresence>
        {locationResolved && !isDocked && !navActive && <CloudCurtain dark={dark} />}
      </AnimatePresence>

      {/* Beat 0: Minimal location-check screen before intro begins */}
      <AnimatePresence>
        {!locationResolved && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-zinc-950 text-white"
          >
            <LocateFixed className="h-6 w-6 animate-pulse text-sky-400" />
            <p className="text-sm font-medium tracking-tight">Finding your location…</p>
            <button
              onClick={() =>
                setLocation({
                  status: 'denied',
                  reason: "Skipped GPS. Using St. John's.",
                })
              }
              className="mt-1 rounded-full bg-white/10 px-4 py-1.5 text-xs text-white/75 transition hover:bg-white/20"
            >
              Use St. John&apos;s instead
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top-right controls (visible once intro starts) */}
      {locationResolved && !navActive && (
        <div className="fixed right-4 top-4 z-30 flex items-center gap-1.5">
          <button
            onClick={() => {
              setMemoryOpen(true);
              loadPreferences();
            }}
            title="Saved preferences"
            className="rounded-full border border-zinc-200/70 bg-white/85 p-2 shadow-lg backdrop-blur-xl transition hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/80 dark:hover:bg-zinc-800"
          >
            <Brain className="h-4 w-4 text-violet-500" />
          </button>
          <button
            onClick={() => {
              setHistoryOpen(true);
              loadHistory();
            }}
            title="Trip history"
            className="rounded-full border border-zinc-200/70 bg-white/85 p-2 shadow-lg backdrop-blur-xl transition hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/80 dark:hover:bg-zinc-800"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            onClick={requestLocation}
            title="Use GPS location"
            className="rounded-full border border-zinc-200/70 bg-white/85 p-2 shadow-lg backdrop-blur-xl transition hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/80 dark:hover:bg-zinc-800"
          >
            {location.status === 'denied' ? (
              <MapPinOff className="h-4 w-4 text-amber-500" />
            ) : (
              <LocateFixed
                className={`h-4 w-4 ${location.status === 'granted' ? 'text-sky-500' : ''}`}
              />
            )}
          </button>
          <button
            onClick={() => setDark((d) => !d)}
            title="Toggle theme"
            className="rounded-full border border-zinc-200/70 bg-white/85 p-2 shadow-lg backdrop-blur-xl transition hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/80 dark:hover:bg-zinc-800"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setLabOpen((v) => !v)}
            title="Engineering Lab (⌘E)"
            className={`rounded-full border p-2 shadow-lg backdrop-blur-xl transition ${
              labOpen || simToolFail || simAiTimeout || simInjection
                ? 'border-amber-500/50 bg-amber-500/20 text-amber-500'
                : 'border-zinc-200/70 bg-white/85 text-zinc-500 hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/80 dark:hover:bg-zinc-800'
            }`}
          >
            <FlaskConical className="h-4 w-4" />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            title="Settings"
            className="rounded-full border border-zinc-200/70 bg-white/85 p-2 shadow-lg backdrop-blur-xl transition hover:bg-white dark:border-zinc-700/70 dark:bg-zinc-900/80 dark:hover:bg-zinc-800"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Beat 3: ONE persistent frosted card (rises in gently, then glides & bounces Center -> Left Rail!) */}
      <AnimatePresence>
        {introCardReady && !navActive && (
          <motion.aside
            initial={{
              opacity: 0,
              scale: 0.94,
              left: '50%',
              top: '50%',
              x: '-50%',
              y: '-42%',
            }}
            animate={
              isDocked
                ? {
                    opacity: 1,
                    scale: 1,
                    left: 16,
                    top: 16,
                    x: '0%',
                    y: '0%',
                    width: 'min(385px, calc(100vw - 32px))',
                    height: 'calc(100vh - 32px)',
                    borderRadius: 28,
                  }
                : {
                    opacity: 1,
                    scale: 1,
                    left: '50%',
                    top: '50%',
                    x: '-50%',
                    y: '-50%',
                    width: 'min(490px, calc(100vw - 32px))',
                    height: 'auto',
                    borderRadius: 32,
                  }
            }
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{
              type: 'spring',
              stiffness: 195,
              damping: 21,
              mass: 0.95,
            }}
            className="fixed z-20 flex flex-col overflow-hidden border border-white/55 bg-white/82 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.45)] backdrop-blur-2xl dark:border-white/12 dark:bg-zinc-950/82 dark:shadow-[0_32px_100px_-20px_rgba(0,0,0,0.85)]"
          >
            {/* Subtle top inner specular highlight */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent dark:via-white/25"
            />

            <AnimatePresence mode="wait" initial={false}>
              {!isDocked ? (
                <motion.div
                  key="hero-content"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.14 } }}
                  className="p-7"
                >
                  <SpotlightHero
                    orbPhase={orbPhase}
                    prompt={prompt}
                    travelMode={travelMode}
                    onChangePrompt={setPrompt}
                    onChangeMode={setTravelMode}
                    onSubmit={() => runPlanner()}
                    onOpenVoice={voiceAgent.openVoice}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="rail-content"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25, delay: 0.1 }}
                  className="relative flex min-h-0 flex-1 flex-col"
                >
                  {/* ONE PERSISTENT WEBGL ORB: smoothly flies & scales Top-Left <-> Center of Rail! */}
                  <motion.div
                    initial={false}
                    animate={
                      voiceAgent.open
                        ? {
                            left: '50%',
                            top: '36%',
                            x: '-50%',
                            y: '-50%',
                            scale: 1,
                          }
                        : {
                            left: 16,
                            top: 12,
                            x: '0%',
                            y: '0%',
                            scale: 0.2,
                          }
                    }
                    transition={{
                      type: 'spring',
                      stiffness: 190,
                      damping: 22,
                      mass: 0.9,
                    }}
                    style={{ transformOrigin: 'top left' }}
                    className="pointer-events-auto absolute z-30"
                  >
                    <VoiceOrb
                      state={voiceAgent.open ? voiceAgent.phase : orbPhase}
                      level={voiceAgent.open ? voiceAgent.level : undefined}
                      size={190}
                      onClick={voiceAgent.open ? voiceAgent.handleOrbTap : voiceAgent.openVoice}
                    />
                  </motion.div>
                  {/* Dock Header + AnimatePresence(InlineVoicePanel / Chat Stream + Composer) */}
                  <div className="flex items-center justify-between px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 shrink-0" />
                      <span className="text-sm font-semibold tracking-tight">Pip</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          if (voiceReplies) {
                            stopSpeaking();
                            voiceAgent.stopPlayback();
                          }
                          setVoiceReplies((v) => !v);
                        }}
                        title={voiceReplies ? 'Mute voice replies' : 'Unmute voice replies'}
                        className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        {voiceReplies ? (
                          <Volume2 className="h-4 w-4 text-sky-500" />
                        ) : (
                          <VolumeX className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        onClick={resetToHome}
                        title="New conversation"
                        className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Seamless Crossfade: Inline Voice Orb <-> Scrollable Chat */}
                  <AnimatePresence mode="wait">
                    {voiceAgent.open ? (
                      <InlineVoicePanel
                        key="inline-voice"
                        phase={voiceAgent.phase}
                        level={voiceAgent.level}
                        caption={voiceAgent.caption}
                        followUpLeft={voiceAgent.followUpLeft}
                        muted={voiceAgent.muted}
                        pendingMod={pendingMod}
                        onOrbTap={voiceAgent.handleOrbTap}
                        onToggleMute={voiceAgent.toggleMute}
                        onConfirmMod={() => {
                          confirmPendingMod();
                          voiceAgent.closeVoice();
                        }}
                        onCancelMod={() => setPendingMod(null)}
                        onBackToChat={voiceAgent.closeVoice}
                      />
                    ) : (
                      <motion.div
                        key="inline-chat"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="flex min-h-0 flex-1 flex-col"
                      >
                        {/* Flowing Chat Stream */}
                        <div className="glass-scroll flex-1 space-y-4 overflow-y-auto px-4 pb-4">
                          {chatTurns.map((turn, idx) => {
                            const isSelectedPlan = idx === activePlanTurnIdx;
                            const cardOption =
                              isSelectedPlan
                                ? selectedOption
                                : turn.options?.[0] ?? null;

                            return (
                              <div key={idx} className="space-y-2.5">
                                <motion.div
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  className={
                                    turn.role === 'user'
                                      ? 'ml-10 w-fit max-w-[85%] self-end rounded-2xl rounded-br-sm border border-zinc-200/80 bg-zinc-100 px-3.5 py-2.5 text-[13px] font-medium leading-relaxed text-zinc-900 dark:border-zinc-700/70 dark:bg-zinc-800/90 dark:text-zinc-100'
                                      : 'mr-5 text-[13.5px] font-medium leading-relaxed text-zinc-800 dark:text-zinc-200'
                                  }
                                  style={turn.role === 'user' ? { marginLeft: 'auto' } : undefined}
                                >
                                  {turn.content}
                                </motion.div>

                                {turn.options && turn.options.length > 0 && cardOption && (
                                  <div
                                    onClick={() => {
                                      if (!isSelectedPlan) {
                                        setActivePlanTurnIdx(idx);
                                        setSelectedOptId(cardOption.id);
                                        setOpenPlaceIdx(null);
                                        setDwellOverrides({});
                                      }
                                    }}
                                    className={`rounded-[24px] transition-all ${
                                      isSelectedPlan
                                        ? 'ring-2 ring-sky-500/60'
                                        : 'cursor-pointer opacity-70 hover:opacity-100'
                                    }`}
                                  >
                                    <TripSummaryCard
                                      options={turn.options}
                                      selectedOption={cardOption}
                                      liveTotalSeconds={
                                        isSelectedPlan ? liveTotalSeconds(cardOption) : cardOption.totalSeconds
                                      }
                                      appliedPreferences={turn.appliedPreferences ?? []}
                                      saving={saving && isSelectedPlan}
                                      onSelectOption={(id) => {
                                        setActivePlanTurnIdx(idx);
                                        setSelectedOptId(id);
                                        setOpenPlaceIdx(null);
                                      }}
                                      onStartDrive={() => {
                                        setActivePlanTurnIdx(idx);
                                        setSelectedOptId(cardOption.id);
                                        startNavigation(cardOption);
                                      }}
                                      onSaveTrip={confirmAndSaveTrip}
                                      liveStopSeconds={
                                        isSelectedPlan ? liveStopSeconds(cardOption) : cardOption.stopSeconds
                                      }
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {planning && (
                            <div className="flex items-center gap-2 text-xs text-zinc-400">
                              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-500" />
                              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-500 [animation-delay:120ms]" />
                              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-500 [animation-delay:240ms]" />
                            </div>
                          )}

                          {/* Inline Clarification / Answer Verified Candidate Tiles */}
                          {!planning &&
                            (agentRes?.type === 'clarify' || agentRes?.type === 'answer') &&
                            agentRes.clarification &&
                            agentRes.clarification.candidates.length > 0 && (
                              <CandidateTileList
                                candidates={agentRes.clarification.candidates}
                                userOrigin={activeCenter}
                                activeIndex={openPlaceIdx}
                                onHover={setHighlightedStopIdx}
                                onSelect={(c) => {
                                  const isStopPick = agentRes.clarification?.candidateKind === 'stop';
                                  runPlanner(
                                    isStopPick
                                      ? {
                                          message: `Use ${c.name} at ${c.formattedAddress} for that stop, keeping my same final destination`,
                                        }
                                      : { message: c.name, selectedDestination: c },
                                  );
                                }}
                              />
                            )
                          }

                          {/* Inline Conflict Quick Fixes */}
                          {!planning && agentRes?.type === 'conflict' && agentRes.conflict && (
                            <div className="flex flex-wrap gap-1.5">
                              {agentRes.conflict.fixes.map((fix) => (
                                <button
                                  key={fix.id}
                                  onClick={() => applyConflictFix(fix)}
                                  className="rounded-full bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-300"
                                >
                                  {fix.label}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Fallback Classic Form (Scenario 5) */}
                          {agentRes?.type === 'fallback' && !fallbackRoute && (
                            <FallbackForm
                              initialText={agentRes.rawUserInput}
                              reason={agentRes.fallbackReason}
                              origin={activeCenter}
                              travelMode={travelMode}
                              onClose={resetToHome}
                              onFallbackRoute={(dest, route) => {
                                setFallbackRoute({ dest, route });
                                showToast(`Direct route ready`);
                              }}
                            />
                          )}
                        </div>

                        {/* Clean Chat Composer with Voice */}
                        <div className="p-3 pt-2">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              runPlanner();
                            }}
                            className="flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 py-1.5 pl-4 pr-1.5 dark:border-zinc-800 dark:bg-zinc-900"
                          >
                            <input
                              value={prompt}
                              onChange={(e) => setPrompt(e.target.value)}
                              placeholder="Reply or ask anything…"
                              className="w-full bg-transparent text-[13px] outline-none placeholder:text-zinc-900"
                            />
                            <button
                              type="button"
                              onClick={voiceAgent.openVoice}
                              title="Open Voice Co-Pilot"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-sky-500/15 hover:text-sky-500"
                            >
                              <Mic className="h-4 w-4" />
                            </button>
                            <button
                              type="submit"
                              disabled={planning || !prompt.trim()}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white transition hover:bg-sky-400 disabled:opacity-40"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Live Visual Route & Stop-Duration Sliders Dock */}
      <AnimatePresence>
        {!navActive && selectedOption && (
          <TripBreakdownBar
            selectedOption={selectedOption}
            dwellOverrides={dwellOverrides}
            liveDriveSeconds={selectedOption.driveSeconds}
            liveStopSeconds={liveStopSeconds(selectedOption)}
            liveTotalSeconds={liveTotalSeconds(selectedOption)}
            onChangeDwell={(idx, mins) =>
              setDwellOverrides((prev) => ({ ...prev, [idx]: mins }))
            }
            onHoverStop={setHighlightedStopIdx}
          />
        )}
      </AnimatePresence>
      {/* Live 60fps 3D Navigation HUD */}
      <AnimatePresence>
        {navActive && (
          <LiveNavHUD
            destinationName={navStops[navStops.length - 1]?.name ?? 'Destination'}
            nextStop={navStops[nextStopIdx]?.role === 'waypoint' ? navStops[nextStopIdx]! : null}            progress={navProgress}
            playing={navPlaying}
            speed={navSpeed}
            follow3D={navFollow3D}
            remainingDistanceM={Math.round(navDistanceM * (1 - navProgress))}
            remainingSeconds={Math.round(navDurationS * (1 - navProgress))}
            offRouteDistanceM={offRouteDistM}
            recalculating={recalculating}
            disruption={disruption}
            disruptionLoading={disruptionLoading}
            arrived={navProgress >= 1}
            showSimControls={showSimControls}
            onToggleSimControls={() => setShowSimControls((v) => !v)}
            onTogglePlay={() => setNavPlaying((p) => !p)}
            onChangeSpeed={setNavSpeed}
            onScrub={(v) => {
              setOffRoutePos(null);
              setOffRouteDistM(0);
              setNavProgress(v);
            }}
            onToggle3D={() => setNavFollow3D((v) => !v)}
            onNudgeOffRoute={handleNudgeOffRoute}
            onSimulateClosure={handleSimulateClosure}
            onAcceptReroute={acceptDisruptionReroute}
            onDismissDisruption={() => setDisruption(null)}
            onExit={exitNavigation}
            voiceOpen={voiceAgent.open}
            voicePhase={voiceAgent.phase}
            voiceLevel={voiceAgent.level}
            voiceCaption={voiceAgent.caption}
            pendingMod={pendingMod}
            onOpenVoice={voiceAgent.openVoice}
            onCloseVoice={voiceAgent.closeVoice}
            onOrbTap={voiceAgent.handleOrbTap}
            onConfirmMod={() => {
              confirmPendingMod();
              voiceAgent.closeVoice();
            }}
            onCancelMod={() => setPendingMod(null)}
          />
        )}
      </AnimatePresence>

      {/* Drawers */}
      <HistoryDrawer
        open={historyOpen}
        trips={historyTrips}
        loading={historyLoading}
        onClose={() => setHistoryOpen(false)}
        onSelect={(trip) => {
          setAgentRes(null);
          setFallbackRoute(null);
          setLoadedTrip(trip);
        }}
        onDeleteOne={deleteTrip}
        onClearAll={clearAllHistory}
      />

      <MemoryDrawer
        open={memoryOpen}
        preferences={preferences}
        loading={prefsLoading}
        onClose={() => setMemoryOpen(false)}
        onAdd={addPreference}
        onToggle={togglePreference}
        onDelete={deletePreference}
      />

      <EngineeringLabDrawer
        open={labOpen}
        onClose={() => setLabOpen(false)}
        agentRes={agentRes}
        simToolFail={simToolFail}
        simAiTimeout={simAiTimeout}
        simInjection={simInjection}
        onToggleToolFail={() => setSimToolFail((v) => !v)}
        onToggleAiTimeout={() => setSimAiTimeout((v) => !v)}
        onToggleInjection={() => setSimInjection((v) => !v)}
        onQuickTest={(text) => runPlanner({ message: text })}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
        voiceReplies={voiceReplies}
        onToggleVoiceReplies={() => setVoiceReplies((v) => !v)}
        voice={voiceAgent.voice}
        onChangeVoice={voiceAgent.setVoice}
        persona={voiceAgent.persona}
        onChangePersona={voiceAgent.setPersona}
        sttEngine={sttEngine}
        onChangeSttEngine={setSttEngine}
      />

      {/* Minimal Toast */}
      <AnimatePresence>
        {(toast || error || location.status === 'denied') && (
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white shadow-2xl dark:bg-white dark:text-zinc-900"
          >
            {toast ?? error ?? (location.status === 'denied' ? location.reason : '')}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
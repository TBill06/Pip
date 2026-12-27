import { useEffect, useRef } from 'react';
import { AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Navigation2,
  Pause,
  Play,
  RefreshCw,
  RouteOff,
  SlidersHorizontal,
  Square,
  X,
  Check,
  Mic,
  MicOff
} from 'lucide-react';
import type { ComputedRoute, Coordinates, TripStopProposal } from '@nav/shared';
import { offsetCoordinateMeters } from '../../utils/geo';
import { formatClock, formatDistance, formatDuration } from '../../utils/polyline';
import type { ModifyTripResponse } from '@nav/shared';
import { VoiceOrb, type OrbPhase } from '../../components/VoiceOrb';

export interface DisruptionEvent {
  id: string;
  title: string;
  description: string;
  source: 'SIMULATED_EVENT';
  sourceLabel: string;
  blockedPoint: Coordinates;
  savedVsWaitingSeconds: number;
  alternateDurationSeconds: number;
  alternateRoute: ComputedRoute;
}

/** Shortest-angle interpolation prevents 359° -> 1° camera spinning! */
function lerpAngle(current: number, target: number, alpha: number): number {
  const delta = ((target - current + 540) % 360) - 180;
  return (current + delta * alpha + 360) % 360;
}

interface NavMapDriverProps {
  active: boolean;
  position: Coordinates;
  heading: number;
  follow3D: boolean;
  blockedPoint?: Coordinates | null;
}

/** 60fps requestAnimationFrame camera driver with smooth lerp + CarPlay look-ahead! */
export function NavMapDriver({
  active,
  position,
  heading,
  follow3D,
  blockedPoint,
}: NavMapDriverProps) {
  const map = useMap();
  const targetRef = useRef({ position, heading, follow3D });
  const smoothRef = useRef({
    lat: position.lat,
    lng: position.lng,
    heading,
    initialized: false,
  });

  useEffect(() => {
    targetRef.current = { position, heading, follow3D };
  }, [position, heading, follow3D]);

  useEffect(() => {
    if (!map || !active) {
      smoothRef.current.initialized = false;
      if (map && !active) map.moveCamera({ tilt: 0, heading: 0 });
      return;
    }

    let rafId = 0;

    const tick = () => {
      const target = targetRef.current;
      const cur = smoothRef.current;

      if (!cur.initialized) {
        cur.lat = target.position.lat;
        cur.lng = target.position.lng;
        cur.heading = target.heading;
        cur.initialized = true;
      } else {
        // Exponential smoothing for silky 60fps gliding & curved turns
        cur.lat += (target.position.lat - cur.lat) * 0.14;
        cur.lng += (target.position.lng - cur.lng) * 0.14;
        cur.heading = lerpAngle(cur.heading, target.heading, 0.08);
      }

      if (target.follow3D) {
        // Look 85m ahead of the car so the puck sits naturally in the lower third
        const lookAhead = offsetCoordinateMeters(
          { lat: cur.lat, lng: cur.lng },
          cur.heading,
          85,
        );
        map.moveCamera({
          center: lookAhead,
          tilt: 55,
          heading: cur.heading,
          zoom: 17.5,
        });
      } else {
        map.moveCamera({
          center: { lat: cur.lat, lng: cur.lng },
          tilt: 0,
          heading: 0,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [map, active]);

  if (!active) return null;

  return (
    <>
      <AdvancedMarker position={position} zIndex={50} title="Vehicle">
        <div className="relative flex items-center justify-center">
          <span className="absolute h-14 w-14 animate-ping rounded-full bg-sky-500/20" />
          <div
            className="relative flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-sky-400 to-blue-600 shadow-2xl shadow-sky-500/50 transition-transform duration-150"
            style={{ transform: `rotate(${follow3D ? 0 : heading}deg)` }}
          >
            <Navigation2 className="h-5 w-5 fill-white text-white" />
          </div>
        </div>
      </AdvancedMarker>

      {blockedPoint && (
        <AdvancedMarker position={blockedPoint} zIndex={45} title="Simulated Closure">
          <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-amber-500 text-white shadow-xl ring-4 ring-amber-500/30">
            <AlertOctagon className="h-5 w-5" />
          </div>
        </AdvancedMarker>
      )}
    </>
  );
}

interface LiveNavHUDProps {
  destinationName: string;
  nextStop: TripStopProposal | null;
  progress: number;
  playing: boolean;
  speed: number;
  follow3D: boolean;
  remainingDistanceM: number;
  remainingSeconds: number;
  offRouteDistanceM: number;
  recalculating: boolean;
  disruption: DisruptionEvent | null;
  disruptionLoading: boolean;
  arrived: boolean;
  showSimControls: boolean;
  onToggleSimControls: () => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: number) => void;
  onScrub: (value: number) => void;
  onToggle3D: () => void;
  onNudgeOffRoute: () => void;
  onSimulateClosure: () => void;
  onAcceptReroute: () => void;
  onDismissDisruption: () => void;
  onExit: () => void;
  voiceOpen: boolean;
  voicePhase: OrbPhase;
  voiceLevel: number;
  voiceCaption: string;
  pendingMod: ModifyTripResponse | null;
  onOpenVoice: () => void;
  onCloseVoice: () => void;
  onOrbTap: () => void;
  onConfirmMod: () => void;
  onCancelMod: () => void;
}

export function LiveNavHUD({
  destinationName,
  nextStop,
  progress,
  playing,
  speed,
  follow3D,
  remainingDistanceM,
  remainingSeconds,
  offRouteDistanceM,
  recalculating,
  disruption,
  disruptionLoading,
  arrived,
  showSimControls,
  onToggleSimControls,
  onTogglePlay,
  onChangeSpeed,
  onScrub,
  onToggle3D,
  onNudgeOffRoute,
  onSimulateClosure,
  onAcceptReroute,
  onDismissDisruption,
  onExit,
  voiceOpen,
  voicePhase,
  voiceLevel,
  voiceCaption,
  pendingMod,
  onOpenVoice,
  onCloseVoice,
  onOrbTap,
  onConfirmMod,
  onCancelMod,
}: LiveNavHUDProps) {
  const etaIso = new Date(Date.now() + remainingSeconds * 1000).toISOString();

  return (
    <>
      {/* Sleek Minimal Top Instruction Pill */}
      <motion.div
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -80, opacity: 0 }}
        transition={{ type: 'spring', damping: 24, stiffness: 260 }}
        className="fixed left-4 right-4 top-4 z-30 mx-auto max-w-md space-y-2"
      >
        <div className="flex items-center justify-between gap-3 rounded-full border border-white/15 bg-zinc-950/88 py-2 pl-2.5 pr-3 text-white shadow-2xl backdrop-blur-2xl">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/35">
              {arrived ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <Navigation2 className="h-4 w-4 fill-white" />
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">
                {arrived
                  ? `Arrived · ${destinationName}`
                  : nextStop
                    ? `Next: ${nextStop.name}`
                    : destinationName}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                <span>
                  {arrived
                    ? 'Simulation complete'
                    : `${formatDistance(remainingDistanceM)} · ETA ${formatClock(etaIso)}`}
                </span>
                {offRouteDistanceM > 80 && (
                  <span className="animate-pulse font-semibold text-amber-400">
                    Off-route {Math.round(offRouteDistanceM)}m
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={voiceOpen ? onCloseVoice : onOpenVoice}
            title="Add or change a stop by voice (passenger / parked preview)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
              voiceOpen
                ? 'bg-sky-500 text-white shadow-md shadow-sky-500/40'
                : 'bg-white/12 text-white hover:bg-white/22'
            }`}
          >
            {voiceOpen ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={onExit}
            className="flex shrink-0 items-center gap-1 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium transition hover:bg-white/22"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            End
          </button>
        </div>

        <AnimatePresence>
          {recalculating && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center justify-center gap-2 rounded-full bg-sky-600/95 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur"
            >
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              Off-route detected · Recalculating…
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {disruption && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -10 }}
              className="rounded-3xl border border-amber-400/50 bg-amber-50/95 p-4 text-amber-950 shadow-2xl backdrop-blur-2xl dark:bg-amber-950/92 dark:text-amber-100"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                  <span className="text-xs font-bold">{disruption.title}</span>
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide">
                    Simulated
                  </span>
                </div>
                <button
                  onClick={onDismissDisruption}
                  className="rounded-full p-1 hover:bg-amber-500/15"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 text-[11px] opacity-85">{disruption.description}</p>
              <p className="mt-1 text-[10px] opacity-70">
                {disruption.sourceLabel} · Saves ~
                {Math.round(disruption.savedVsWaitingSeconds / 60)} min vs waiting
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={onAcceptReroute}
                  className="rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-amber-500"
                >
                  Accept Reroute
                </button>
                <button
                  onClick={onDismissDisruption}
                  className="rounded-full border border-amber-500/40 px-3.5 py-1.5 text-xs font-medium hover:bg-amber-500/10"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Bottom Clean Playback Pill (+ Optional Tucked Sim Lab Controls!) */}
      <motion.section
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        transition={{ type: 'spring', damping: 26, stiffness: 260 }}
        className="fixed bottom-5 left-1/2 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 space-y-2"
      >
        <AnimatePresence>
          {showSimControls && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-zinc-950/90 px-3.5 py-2.5 text-white shadow-xl backdrop-blur-xl"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Sim Controls
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onNudgeOffRoute}
                  disabled={recalculating || arrived}
                  className="flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-500/30 disabled:opacity-40"
                >
                  <RouteOff className="h-3 w-3" />
                  Off-Route
                </button>
                <button
                  onClick={onSimulateClosure}
                  disabled={disruptionLoading || arrived}
                  className="flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-500/30 disabled:opacity-40"
                >
                  <AlertOctagon className="h-3 w-3" />
                  {disruptionLoading ? '...' : 'Close Road'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {(voiceOpen || pendingMod) && (
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              className="rounded-3xl border border-white/15 bg-zinc-950/90 p-3.5 text-white shadow-2xl backdrop-blur-2xl"
            >
              <div className="flex items-center gap-3">
                <VoiceOrb
                  state={voicePhase}
                  level={voiceLevel}
                  size={62}
                  onClick={onOrbTap}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                    Voice Co-Pilot · Keep eyes on road
                  </div>
                  <p className="mt-0.5 text-xs leading-snug text-white/90">
                    {pendingMod?.summary ||
                      voiceCaption ||
                      'Say e.g. "Add a pharmacy after the gas station"'}
                  </p>
                </div>
                <button
                  onClick={onCloseVoice}
                  aria-label="Close voice"
                  className="rounded-full bg-white/10 p-1.5 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {pendingMod && pendingMod.updatedRoute && (
                <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-2.5">
                  <button
                    onClick={onConfirmMod}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-500 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Confirm Change
                  </button>
                  <button
                    onClick={onCancelMod}
                    className="rounded-full bg-white/12 px-4 py-2 text-xs font-medium hover:bg-white/22"
                  >
                    Keep Current
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="rounded-full border border-zinc-200/80 bg-white/92 px-3.5 py-2 shadow-2xl backdrop-blur-2xl dark:border-zinc-800 dark:bg-zinc-900/90">
          <div className="flex items-center gap-2.5">
            <button
              onClick={onTogglePlay}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white shadow-md transition hover:bg-sky-400 active:scale-95"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={progress}
              onChange={(e) => onScrub(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-zinc-200 accent-sky-500 dark:bg-zinc-700"
            />

            <span className="w-12 text-right text-[11px] font-semibold tabular-nums">
              {formatDuration(remainingSeconds)}
            </span>

            <button
              onClick={() => onChangeSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
              className="rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-bold tabular-nums dark:bg-zinc-800"
            >
              {speed}×
            </button>

            <button
              onClick={onToggle3D}
              className={`rounded-full p-1.5 transition ${
                follow3D
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                  : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Toggle 3D / 2D"
            >
              <Compass className="h-4 w-4" />
            </button>

            <button
              onClick={onToggleSimControls}
              className={`rounded-full p-1.5 transition ${
                showSimControls
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                  : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Simulation controls"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.section>
    </>
  );
}
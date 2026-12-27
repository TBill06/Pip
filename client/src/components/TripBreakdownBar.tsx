import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Car,
  ChevronDown,
  ChevronUp,
  Flag,
  Footprints,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
} from 'lucide-react';
import type { RouteOption, TravelMode, TripStopProposal } from '@nav/shared';
import { formatClock, formatDistance, formatDuration } from '../utils/polyline';

interface TripBreakdownBarProps {
  selectedOption: RouteOption;
  dwellOverrides: Record<number, number>;
  liveDriveSeconds: number;
  liveStopSeconds: number;
  liveTotalSeconds: number;
  onChangeDwell: (stopIndex: number, minutes: number) => void;
  onHoverStop: (index: number | null) => void;
}

function modeMeta(mode: TravelMode) {
  if (mode === 'WALK') return { word: 'Walk', Icon: Footprints };
  if (mode === 'BICYCLE') return { word: 'Bike', Icon: Bike };
  return { word: 'Drive', Icon: Car };
}

function StopThumb({
  stop,
  sizeClass = 'h-20 w-20 rounded-2xl',
}: {
  stop: TripStopProposal;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src =
    !failed && stop.photoRef
      ? `/api/maps/photo?ref=${encodeURIComponent(stop.photoRef)}`
      : null;

  if (!src) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center text-white shadow-xs ${sizeClass} ${
          stop.role === 'destination'
            ? 'bg-emerald-500'
            : stop.role === 'origin'
              ? 'bg-sky-500'
              : 'bg-gradient-to-br from-sky-500 to-indigo-600'
        }`}
      >
        {stop.role === 'destination' ? (
          <Flag className="h-4 w-4" />
        ) : stop.role === 'origin' ? (
          <LocateFixed className="h-4 w-4" />
        ) : (
          <MapPin className="h-4 w-4" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={stop.name}
      onError={() => setFailed(true)}
      className={`shrink-0 object-cover shadow-xs ${sizeClass}`}
    />
  );
}

/** 1-minute tactile -/+ stepper where tapping the number opens an instant inline input! */
function DwellNumberControl({
  minutes,
  onChange,
}: {
  minutes: number;
  onChange: (next: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(minutes));

  function commit() {
    setEditing(false);
    const parsed = parseInt(draft, 10);
    if (!Number.isNaN(parsed)) {
      onChange(Math.min(180, Math.max(1, parsed)));
    }
  }

  return (
    <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-zinc-200/90 bg-white px-1.5 py-0.5 shadow-xs dark:border-zinc-700 dark:bg-zinc-800">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, minutes - 1))}
        aria-label="Decrease stop minutes"
        className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 active:scale-90 dark:text-zinc-300 dark:hover:bg-zinc-700"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>

      {editing ? (
        <input
          type="number"
          min={1}
          max={180}
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="w-12 bg-transparent text-center text-xs font-bold tabular-nums text-zinc-900 outline-none dark:text-white"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setDraft(String(minutes));
            setEditing(true);
          }}
          title="Tap to type exact minutes"
          className="min-w-[46px] rounded-full px-1 py-0.5 text-center text-xs font-bold tabular-nums text-zinc-900 transition hover:bg-zinc-100 dark:text-white dark:hover:bg-zinc-700"
        >
          {minutes} min
        </button>
      )}

      <button
        type="button"
        onClick={() => onChange(Math.min(180, minutes + 1))}
        aria-label="Increase stop minutes"
        className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 active:scale-90 dark:text-zinc-300 dark:hover:bg-zinc-700"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function LegConnector({
  durationSec,
  distanceM,
  ModeIcon,
  compact = false,
}: {
  durationSec: number;
  distanceM?: number;
  ModeIcon: typeof Car;
  compact?: boolean;
}) {
  const mins = Math.max(1, Math.round(durationSec / 60));
  return (
    <div className="flex shrink-0 items-center gap-1 px-0.5">
      <div className={`${compact ? 'w-2.5' : 'w-3.5'} h-[1.5px] rounded-full bg-zinc-300 dark:bg-zinc-700`} />
      <div
        className={`inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 font-semibold text-sky-700 tabular-nums dark:text-sky-300 ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        }`}
      >
        <ModeIcon className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
        <span>{mins}m</span>
        {!compact && distanceM != null && distanceM > 0 && (
          <span className="text-[10px] font-medium opacity-70">
            · {formatDistance(distanceM)}
          </span>
        )}
      </div>
      <div className={`${compact ? 'w-2.5' : 'w-3.5'} h-[1.5px] rounded-full bg-zinc-300 dark:bg-zinc-700`} />
    </div>
  );
}

export function TripBreakdownBar({
  selectedOption,
  dwellOverrides,
  liveDriveSeconds,
  liveStopSeconds,
  liveTotalSeconds,
  onChangeDwell,
  onHoverStop,
}: TripBreakdownBarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const { word: travelWord, Icon: ModeIcon } = modeMeta(selectedOption.travelMode);

  const stops = selectedOption.orderedStops;
  const legs = selectedOption.route.legs;

  let cursorMs = Date.now();
  const timeline = stops.map((stop, idx) => {
    if (idx > 0) {
      const leg = legs[idx - 1];
      cursorMs += (leg?.durationSeconds ?? 0) * 1000;
    }
    const arriveIso = new Date(cursorMs).toISOString();
    const stayMin = stop.role === 'waypoint' ? (dwellOverrides[idx] ?? stop.estimatedStayMin) : 0;
    cursorMs += stayMin * 60_000;

    return {
      stop,
      idx,
      stayMin,
      arriveIso,
      incomingLeg: idx > 0 ? legs[idx - 1] : undefined,
    };
  });

  return (
    <motion.section
      layout
      initial={{ y: 36, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 36, opacity: 0, scale: 0.96 }}
      transition={{
        layout: { type: 'spring', stiffness: 340, damping: 24, mass: 0.8 },
        opacity: { duration: 0.2 },
      }}
      className="pointer-events-auto fixed bottom-4 right-4 z-20 hidden w-fit max-w-[calc(100vw-432px)] overflow-hidden rounded-[28px] border border-white/60 bg-white/88 p-3.5 shadow-[0_24px_70px_-18px_rgba(0,0,0,0.35)] backdrop-blur-2xl dark:border-white/12 dark:bg-zinc-950/86 md:block"
    >
      {/* Header Summary */}
      <motion.div layout="position" className="flex items-center justify-between gap-5">
        <div className="flex items-center gap-2 text-xs whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/12 px-3 py-1 font-semibold text-sky-600 tabular-nums dark:text-sky-400">
            <ModeIcon className="h-3.5 w-3.5" />
            {travelWord} {formatDuration(liveDriveSeconds)}
          </span>

          {liveStopSeconds > 0 && (
            <span className="inline-flex items-center rounded-full bg-zinc-200/75 px-3 py-1 font-semibold text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-200">
              Stops {formatDuration(liveStopSeconds)}
            </span>
          )}

          <span className="text-xs font-semibold text-zinc-500 tabular-nums dark:text-zinc-400">
            Total {formatDuration(liveTotalSeconds)}
          </span>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          onClick={() => setCollapsed((c) => !c)}
          className="rounded-full p-1.5 text-zinc-500 transition hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
          aria-label={collapsed ? 'Expand timeline' : 'Collapse timeline'}
        >
          {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </motion.button>
      </motion.div>

      {/* Snappy Bouncy Content Swap: Circular Nodes <-> Full Photo Tiles */}
      <AnimatePresence mode="popLayout" initial={false}>
        {collapsed ? (
          <motion.div
            key="circles"
            initial={{ opacity: 0, scale: 0.94, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -4 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="no-scrollbar mt-2.5 flex items-center gap-1 overflow-x-auto pb-0.5"
          >
            {timeline.map(({ stop, idx, stayMin, incomingLeg }) => (
              <div key={`${stop.name}-${idx}`} className="flex shrink-0 items-center gap-1">
                {incomingLeg && (
                  <LegConnector
                    durationSec={incomingLeg.durationSeconds}
                    ModeIcon={ModeIcon}
                    compact
                  />
                )}

                <div
                  onMouseEnter={() => stop.role !== 'origin' && onHoverStop(idx)}
                  onMouseLeave={() => onHoverStop(null)}
                  onClick={() => setCollapsed(false)}
                  title={`${stop.name}${stayMin > 0 ? ` · ${stayMin}m stop` : ''}`}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-zinc-200/80 bg-zinc-100/90 py-1 pl-1 pr-2.5 transition hover:border-sky-400/60 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                >
                  <StopThumb stop={stop} sizeClass="h-8 w-8 rounded-full" />
                  <div className="max-w-[90px] leading-tight">
                    <div className="truncate text-[11px] font-semibold text-zinc-900 dark:text-white">
                      {stop.role === 'origin' ? 'Start' : stop.name}
                    </div>
                    {stayMin > 0 && (
                      <div className="text-[10px] font-bold text-amber-600 tabular-nums dark:text-amber-400">
                        {stayMin}m
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="tiles"
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="no-scrollbar mt-3 flex items-center gap-1 overflow-x-auto pb-0.5"
          >
            {timeline.map(({ stop, idx, stayMin, arriveIso, incomingLeg }) => (
              <div key={`${stop.name}-${idx}`} className="flex shrink-0 items-center gap-1">
                {incomingLeg && (
                  <LegConnector
                    durationSec={incomingLeg.durationSeconds}
                    distanceM={incomingLeg.distanceMeters}
                    ModeIcon={ModeIcon}
                  />
                )}

                {stop.role === 'origin' ? (
                  <div className="flex shrink-0 flex-col items-center gap-1 rounded-2xl border border-zinc-200/80 bg-zinc-100/80 px-3 py-2.5 text-center dark:border-zinc-800 dark:bg-zinc-900/80">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500 text-white shadow-xs">
                      <LocateFixed className="h-4 w-4" />
                    </div>
                    <span className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                      Start
                    </span>
                    <span className="text-[10px] text-zinc-400 tabular-nums">
                      {formatClock(arriveIso)}
                    </span>
                  </div>
                ) : stop.role === 'destination' ? (
                  <div
                    onMouseEnter={() => onHoverStop(idx)}
                    onMouseLeave={() => onHoverStop(null)}
                    className="flex w-[245px] shrink-0 items-center gap-3.5 rounded-[22px] border border-emerald-500/35 bg-emerald-500/10 p-2.5 transition hover:bg-emerald-500/15"
                  >
                    <StopThumb stop={stop} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        <span>Arrive</span>
                        <span className="tabular-nums">{formatClock(arriveIso)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[13.5px] font-bold tracking-tight text-zinc-900 dark:text-white">
                        {stop.name}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {stop.formattedAddress.split(',')[0]?.trim()}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    onMouseEnter={() => onHoverStop(idx)}
                    onMouseLeave={() => onHoverStop(null)}
                    className="flex w-[285px] shrink-0 items-center gap-3.5 rounded-[22px] border border-zinc-200/90 bg-zinc-100/90 p-2.5 transition-all hover:border-sky-400/60 hover:bg-white hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:bg-zinc-900"
                  >
                    <StopThumb stop={stop} />

                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-semibold text-zinc-400 tabular-nums">
                        Arrive {formatClock(arriveIso)}
                      </div>

                      <div className="mt-0.5 truncate text-[13.5px] font-bold tracking-tight text-zinc-900 dark:text-white">
                        {stop.name}
                      </div>

                      <DwellNumberControl
                        minutes={stayMin}
                        onChange={(next) => onChangeDwell(idx, next)}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
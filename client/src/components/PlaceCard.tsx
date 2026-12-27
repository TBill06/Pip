import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Accessibility,
  Clock,
  Minus,
  Plus,
  Star,
  X,
} from 'lucide-react';
import type { TripStopProposal } from '@nav/shared';

interface PlaceCardProps {
  stop: TripStopProposal;
  stopIndex: number;
  photoUrl?: string | null;
  dwellOverride?: number;
  onChangeDwell?: (stopIndex: number, minutes: number) => void;
}

export function PlaceCard({
  stop,
  stopIndex,
  photoUrl,
  dwellOverride,
  onChangeDwell
}: PlaceCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const currentDwell = dwellOverride ?? stop.estimatedStayMin;
  const resolvedPhoto =
    !imgFailed && (photoUrl || stop.photoRef)
      ? (photoUrl ?? `/api/maps/photo?ref=${encodeURIComponent(stop.photoRef!)}`)
      : null;

  const hoursToday =
    stop.openingHours?.[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1] ?? null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.96 }}
      transition={{ type: 'spring', damping: 24, stiffness: 320 }}
      className="w-76 overflow-hidden rounded-3xl border border-white/20 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-zinc-700/80 dark:bg-zinc-900/95"
    >
      {/* Clean Photo Header (no top-left badge!) */}
      <div className="relative h-28 w-full bg-gradient-to-br from-slate-600 via-slate-700 to-zinc-900 p-3.5">
        {resolvedPhoto && (
          <img
            src={resolvedPhoto}
            alt={stop.name}
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

        <div className="absolute inset-x-3.5 bottom-3">
          <h3 className="truncate text-[15px] font-bold text-white drop-shadow">
            {stop.name}
          </h3>
        </div>
      </div>

      {/* Details Body */}
      <div className="space-y-2.5 p-3.5">
        <p className="text-[11.5px] leading-snug text-zinc-500 dark:text-zinc-400">
          {stop.formattedAddress}
        </p>

        {hoursToday && (
          <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
            {hoursToday}
          </p>
        )}

        <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
          {stop.rating != null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-700 dark:text-amber-300">
              <Star className="h-3 w-3 fill-current" />
              {stop.rating.toFixed(1)}
            </span>
          )}
          {(stop.priceRange || stop.priceLevel) && (
            <span className="inline-flex items-center rounded-full bg-zinc-200/80 px-2.5 py-0.5 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
              {stop.priceRange ?? stop.priceLevel}
            </span>
          )}
          {stop.openNow !== null && stop.openNow !== undefined && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                stop.openNow
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
              }`}
            >
              <Clock className="h-3 w-3" />
              {stop.openNow ? 'Open' : 'Closed'}
            </span>
          )}
          {stop.wheelchairAccessibleParking === true && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-sky-700 dark:text-sky-300">
              <Accessibility className="h-3 w-3" />
              Accessible
            </span>
          )}
        </div>

        {/* Live Editable Stop Duration (only for active route stops, not clarify candidates) */}
        {stop.role === 'waypoint' && stop.estimatedStayMin > 0 && onChangeDwell && (
          <div className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-800/60">
            <span className="text-[11px] font-semibold">Stop time</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onChangeDwell(stopIndex, Math.max(2, currentDwell - 5))}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm hover:bg-zinc-100 dark:bg-zinc-900"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-11 text-center text-xs font-bold tabular-nums">
                {currentDwell} min
              </span>
              <button
                onClick={() => onChangeDwell(stopIndex, Math.min(120, currentDwell + 5))}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm hover:bg-zinc-100 dark:bg-zinc-900"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
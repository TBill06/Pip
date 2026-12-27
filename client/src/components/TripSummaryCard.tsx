import { motion } from 'framer-motion';
import { BookmarkCheck, Clock, Navigation } from 'lucide-react';
import type { RouteOption } from '@nav/shared';
import { formatClock, formatDistance, formatDuration } from '../utils/polyline';

interface TripSummaryCardProps {
  options: RouteOption[];
  selectedOption: RouteOption;
  liveTotalSeconds: number;
  appliedPreferences?: Array<{ key: string; value: string; category: string }>;
  saving: boolean;
  onSelectOption: (id: string) => void;
  onStartDrive: () => void;
  onSaveTrip: () => void;
  liveStopSeconds: number;
}

const MODE_WORD: Record<RouteOption['travelMode'], string> = {
  DRIVE: 'Drive',
  WALK: 'Walk',
  BICYCLE: 'Bike',
};

export function TripSummaryCard({
  options,
  selectedOption,
  liveTotalSeconds,
  appliedPreferences = [],
  saving,
  onSelectOption,
  onStartDrive,
  onSaveTrip,
  liveStopSeconds,
}: TripSummaryCardProps) {
  const etaIso = new Date(Date.now() + liveTotalSeconds * 1000).toISOString();
  const stops = selectedOption.orderedStops.filter((s) => s.role !== 'origin');

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-3.5 rounded-[22px] border border-zinc-200/90 bg-zinc-100/90 p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90"
    >
      {/* Scrollbar-free Mode Switcher */}
      {options.length > 1 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {options.map((opt) => {
            const active = opt.id === selectedOption.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectOption(opt.id)}
                className={`relative shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/25'
                    : 'bg-white/80 text-zinc-600 hover:bg-white hover:text-zinc-900 dark:bg-zinc-800/80 dark:text-zinc-400'
                }`}
              >
                {opt.label.split('·')[0]?.trim()}
              </button>
            );
          })}
        </div>
      )}

      {/* Hero Time + Distance + ETA */}
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-[26px] font-bold leading-none tracking-tight text-zinc-900 tabular-nums dark:text-white">
            {formatDuration(liveTotalSeconds)}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
            <span>{MODE_WORD[selectedOption.travelMode]} {formatDuration(selectedOption.driveSeconds)}</span>
            {liveStopSeconds > 0 && (
              <>
                <span>·</span>
                <span>Stops {formatDuration(liveStopSeconds)}</span>
              </>
            )}
          </div>
        </div>

        <div className="text-right tabular-nums">
          <div className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-semibold text-zinc-800 shadow-xs dark:bg-zinc-800 dark:text-zinc-100">
            <Clock className="h-3 w-3 text-sky-500" />
            {formatClock(etaIso)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            {formatDistance(selectedOption.route.distanceMeters)}
          </div>
        </div>
      </div>

      {/* Clean Stop Sequence Breadcrumb */}
      {stops.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-t border-zinc-200/70 pt-2.5 text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
          {stops.map((s, i) => (
            <span key={`${s.name}-${i}`} className="inline-flex items-center gap-1 font-medium">
              <span className={s.role === 'destination' ? 'font-semibold text-emerald-600 dark:text-emerald-400' : ''}>
                {s.name}
              </span>
              {i < stops.length - 1 && <span className="text-zinc-400">→</span>}
            </span>
          ))}
        </div>
      )}

      {/* Applied Memories + Traffic Confidence */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="rounded-full bg-white/80 px-2 py-0.5 font-medium text-zinc-500 dark:bg-zinc-800/80 dark:text-zinc-400">
          {selectedOption.confidenceNote}
        </span>
        {appliedPreferences.map((p) => (
          <span
            key={p.key}
            className="rounded-full bg-violet-500/12 px-2 py-0.5 font-semibold text-violet-600 dark:text-violet-300"
          >
            {p.key.replace(/_/g, ' ')}
          </span>
        ))}
      </div>

      {/* Primary Actions */}
      <div className="flex gap-2 pt-0.5">
        <button
          type="button"
          onClick={onStartDrive}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-sky-500 py-2.5 text-xs font-semibold text-white shadow-md shadow-sky-500/25 transition hover:bg-sky-400 active:scale-[0.98]"
        >
          <Navigation className="h-3.5 w-3.5" />
          Start {MODE_WORD[selectedOption.travelMode]}
        </button>
        <button
          type="button"
          onClick={onSaveTrip}
          disabled={saving}
          className="flex items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 py-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
        >
          <BookmarkCheck className="h-3.5 w-3.5 text-emerald-500" />
          {saving ? '…' : 'Save'}
        </button>
      </div>
    </motion.div>
  );
}
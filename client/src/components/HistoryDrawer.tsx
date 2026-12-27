import { AnimatePresence, motion } from 'framer-motion';
import { Clock, MapPin, Trash2, X } from 'lucide-react';
import type { SavedTrip } from '@nav/shared';
import { formatDistance, formatDuration } from '../utils/polyline';

interface HistoryDrawerProps {
  open: boolean;
  trips: SavedTrip[];
  loading: boolean;
  onClose: () => void;
  onSelect: (trip: SavedTrip) => void;
  onDeleteOne: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryDrawer({
  open,
  trips,
  loading,
  onClose,
  onSelect,
  onDeleteOne,
  onClearAll,
}: HistoryDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-zinc-200 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-sky-500" />
                <h2 className="text-sm font-semibold">Saved Trip History</h2>
              </div>
              <button
                onClick={onClose}
                className="rounded-full p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loading && (
                <p className="text-xs text-zinc-500 text-center py-8">Loading history…</p>
              )}
              {!loading && trips.length === 0 && (
                <div className="py-12 text-center text-xs text-zinc-500">
                  No saved trips yet. Confirm a planned route to store it in PostgreSQL.
                </div>
              )}
              {trips.map((trip) => (
                <div
                  key={trip.id}
                  className="group rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 transition hover:border-sky-500/40 dark:border-zinc-800 dark:bg-zinc-900/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => {
                        onSelect(trip);
                        onClose();
                      }}
                      className="flex-1 text-left"
                    >
                      <div className="text-sm font-semibold">{trip.title}</div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500">
                        <span>{formatDistance(trip.totalDistanceM)}</span>
                        <span>·</span>
                        <span>{formatDuration(trip.totalDurationS)}</span>
                        <span>·</span>
                        <span className="capitalize">{trip.routeMode.replace('_', ' ')}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1 text-[11px] text-zinc-400">
                        <MapPin className="h-3 w-3" />
                        <span>{trip.stops.length} stop(s)</span>
                      </div>
                    </button>
                    <button
                      onClick={() => onDeleteOne(trip.id)}
                      aria-label="Delete trip"
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {trips.length > 0 && (
              <div className="border-t border-zinc-200 p-4 dark:border-zinc-800">
                <button
                  onClick={onClearAll}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 py-2.5 text-xs font-medium text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All Stored History
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
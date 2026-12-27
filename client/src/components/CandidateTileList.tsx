import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Star } from 'lucide-react';
import type { Coordinates, PlaceCandidate } from '@nav/shared';
import { haversineMeters } from '../utils/geo';

interface CandidateTileListProps {
  candidates: PlaceCandidate[];
  userOrigin: Coordinates;
  activeIndex?: number | null;
  onSelect: (candidate: PlaceCandidate) => void;
  onHover: (index: number | null) => void;
}

function CandidateThumb({ place }: { place: PlaceCandidate }) {
  const [failed, setFailed] = useState(false);
  const src =
    !failed && place.photoRef
      ? `/api/maps/photo?ref=${encodeURIComponent(place.photoRef)}`
      : null;

  if (!src) {
    return (
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500/20 to-indigo-500/25 text-sky-600 dark:text-sky-300">
        <MapPin className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={place.name}
      onError={() => setFailed(true)}
      className="h-14 w-14 shrink-0 rounded-xl object-cover shadow-sm"
    />
  );
}

function formatDistanceValue(meters: number): { value: string; unit: string } {
  if (meters < 1000) return { value: String(Math.round(meters)), unit: 'm' };
  return { value: (meters / 1000).toFixed(1), unit: 'km' };
}

function shortAddress(full: string): string {
  // Show concise street portion ("179 Elizabeth Ave") cleanly
  return full.split(',')[0]?.trim() || full;
}

export function CandidateTileList({
  candidates,
  userOrigin,
  activeIndex = null,
  onSelect,
  onHover,
}: CandidateTileListProps) {
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Two-way highlight: when user clicks a map pin, scroll its tile cleanly into view!
  useEffect(() => {
    if (activeIndex === null || activeIndex === undefined) return;
    tileRefs.current[activeIndex]?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [activeIndex]);

  return (
    <div className="space-y-2">
      {candidates.map((c, idx) => {
        const dist = formatDistanceValue(haversineMeters(userOrigin, c.location));
        const price = c.priceRange ?? c.priceLevel;
        const isActive = activeIndex === idx;

        return (
          <motion.button
            key={c.placeId}
            ref={(el) => {
              tileRefs.current[idx] = el;
            }}
            type="button"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.34,
              delay: idx * 0.06,
              ease: [0.22, 1, 0.36, 1],
            }}
            onMouseEnter={() => onHover(idx)}
            onMouseLeave={() => onHover(null)}
            onClick={() => {
              onHover(null);
              onSelect(c);
            }}
            className={`flex w-full items-center gap-3 rounded-2xl border p-2 text-left transition-all duration-150 ${
              isActive
                ? 'border-sky-500 bg-sky-500/12 shadow-md ring-2 ring-sky-500/25 dark:border-sky-400 dark:bg-sky-500/15'
                : 'border-zinc-200/75 bg-white/80 hover:-translate-y-[1px] hover:border-sky-400/60 hover:bg-white hover:shadow-md dark:border-zinc-800/80 dark:bg-zinc-900/75 dark:hover:border-sky-500/50 dark:hover:bg-zinc-900'
            }`}
          >
            <CandidateThumb place={c} />

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="truncate text-[13px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {c.name}
              </div>

              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {shortAddress(c.formattedAddress)}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {c.rating != null && (
                  <span className="inline-flex items-center gap-0.5 font-medium text-amber-600 dark:text-amber-400">
                    <Star className="h-3 w-3 fill-current" />
                    {c.rating.toFixed(1)}
                    {c.userRatingCount ? (
                      <span className="text-zinc-400">({c.userRatingCount})</span>
                    ) : null}
                  </span>
                )}
                {price && <span className="font-medium">{price}</span>}
              </div>
            </div>

            {/* Right column: bold distance + clean Open/Closed status */}
            <div className="flex shrink-0 flex-col items-end gap-1 pr-1 text-right tabular-nums leading-tight">
              <div>
                <span className="text-[14px] font-bold text-zinc-900 dark:text-white">
                  {dist.value}
                </span>{' '}
                <span className="text-[10px] font-semibold uppercase text-zinc-400">
                  {dist.unit}
                </span>
              </div>

              {c.openNow !== null && c.openNow !== undefined && (
                <div
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                    c.openNow
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-500 dark:text-rose-400'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      c.openNow ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                  {c.openNow ? 'Open' : 'Closed'}
                </div>
              )}
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
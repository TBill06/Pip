import { useState } from 'react';
import { AlertTriangle, Navigation, X } from 'lucide-react';
import type { ComputedRoute, Coordinates, PlaceCandidate, TravelMode } from '@nav/shared';

interface FallbackFormProps {
  initialText: string;
  reason?: string;
  origin: Coordinates;
  travelMode: TravelMode;
  onClose: () => void;
  onFallbackRoute: (destination: PlaceCandidate, route: ComputedRoute) => void;
}

export function FallbackForm({
  initialText,
  reason,
  origin,
  travelMode,
  onClose,
  onFallbackRoute,
}: FallbackFormProps) {
  const [address, setAddress] = useState(initialText);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submitClassic(e: React.FormEvent) {
    e.preventDefault();
    if (!address.trim()) return;
    setLoading(true);
    setErr(null);
    try {
      const geoRes = await fetch(
        `/api/maps/geocode?q=${encodeURIComponent(address.trim())}&lat=${origin.lat}&lng=${origin.lng}`,
      );
      const geoData = await geoRes.json();
      if (!geoRes.ok || !geoData.candidates?.[0]) {
        throw new Error(geoData.error || 'Could not locate that address.');
      }
      const dest: PlaceCandidate = geoData.candidates[0];

      const routeRes = await fetch('/api/maps/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin,
          destination: dest.location,
          travelMode,
        }),
      });
      const routeData = await routeRes.json();
      if (!routeRes.ok || !routeData.route) {
        throw new Error(routeData.error || 'Could not compute fallback route.');
      }
      onFallbackRoute(dest, routeData.route);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Fallback routing failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-amber-500/40 bg-amber-50/95 p-4 shadow-xl backdrop-blur-md dark:bg-amber-950/90">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-wide">
            Classic Address Fallback Active
          </span>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1.5 text-xs text-amber-800/90 dark:text-amber-200/80">
        {reason ?? 'AI planner unavailable.'} Your input was preserved—route directly via Google Maps below.
      </p>

      <form onSubmit={submitClassic} className="mt-3 flex gap-2">
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Destination address or landmark"
          className="w-full rounded-xl border border-amber-400/50 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-amber-500 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={loading}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
        >
          <Navigation className="h-3.5 w-3.5" />
          {loading ? 'Routing...' : 'Route'}
        </button>
      </form>
      {err && <p className="mt-2 text-xs text-red-600 dark:text-red-300">{err}</p>}
    </div>
  );
}
import { useEffect, useMemo, useRef } from 'react';
import { AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
import { AnimatePresence } from 'framer-motion';
import {
  Coffee,
  Flag,
  Fuel,
  MapPin,
  Pill,
  ShoppingBag,
  Utensils,
} from 'lucide-react';
import type { TripStopProposal } from '@nav/shared';
import { decodePolyline } from '../utils/polyline';
import { PlaceCard } from './PlaceCard';

interface RouteOverlayProps {
  encodedPolyline: string | null;
  stops: TripStopProposal[];
  dark: boolean;
  accentColor?: string;
  disableAutoFit?: boolean;
  highlightedIndex?: number | null;
  openPlaceIdx?: number | null;
  dwellOverrides?: Record<number, number>;
  onChangeDwell?: (stopIndex: number, minutes: number) => void;
  onSelectStop?: (index: number | null) => void;
}

function getPinIcon(stop: TripStopProposal) {
  if (stop.role === 'destination') return Flag;
  const key = `${stop.stopType ?? ''} ${stop.name}`.toLowerCase();
  if (/coffee|cafe|tea|boba|majestea|tim hortons|starbucks/.test(key)) return Coffee;
  if (/fuel|gas|esso|shell|irving|north atlantic|ultramar|7-eleven|circle k/.test(key)) return Fuel;
  if (/pharmac|shoppers|lawtons|drug/.test(key)) return Pill;
  if (/pizza|sushi|taco|lunch|dinner|bistro|restaurant|food|subway/.test(key)) return Utensils;
  if (/mall|centre|center|shop|sobeys/.test(key)) return ShoppingBag;
  return MapPin;
}

function getPinFill(stop: TripStopProposal): string {
  if (stop.openNow === false) return '#ef4444'; // Closed -> crisp red
  if (stop.openNow === true) return '#22c55e';  // Open -> bright green
  if (stop.role === 'destination') return '#10b981';
  return '#3b82f6'; // Unknown hours -> crisp blue
}

export function RouteOverlay({
  encodedPolyline,
  stops,
  dark,
  accentColor = '#0ea5e9',
  disableAutoFit = false,
  highlightedIndex = null,
  openPlaceIdx = null,
  dwellOverrides = {},
  onChangeDwell,
  onSelectStop,
}: RouteOverlayProps) {
  const map = useMap();
  const path = useMemo(
    () => (encodedPolyline ? decodePolyline(encodedPolyline) : []),
    [encodedPolyline],
  );

  const stopsKey = useMemo(
    () => stops.map((s) => `${s.placeId ?? s.name}:${s.role}`).join('|'),
    [stops],
  );
  const lastFittedKey = useRef('');
  const lastMarkerClickAt = useRef(0);

  // Click empty map to dismiss open PlaceCard (ignores click within 150ms of marker tap)
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('click', () => {
      if (Date.now() - lastMarkerClickAt.current < 150) return;
      onSelectStop?.(null);
    });
    return () => listener.remove();
  }, [map, onSelectStop]);

  // Draw glowing route polyline + fit ONCE when polyline changes
  useEffect(() => {
    if (!map || path.length === 0) return;

    const glow = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: accentColor,
      strokeOpacity: 0.22,
      strokeWeight: 13,
      zIndex: 9,
      map,
    });

    const casing = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: dark ? '#09090b' : '#ffffff',
      strokeOpacity: 0.92,
      strokeWeight: 7.5,
      zIndex: 10,
      map,
    });

    const line = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: accentColor,
      strokeOpacity: 1,
      strokeWeight: 4.5,
      zIndex: 11,
      map,
    });

    if (!disableAutoFit && lastFittedKey.current !== encodedPolyline) {
      lastFittedKey.current = encodedPolyline ?? '';
      const bounds = new google.maps.LatLngBounds();
      for (const pt of path) bounds.extend(pt);
      const leftPad = window.innerWidth >= 768 ? 420 : 40;
      map.fitBounds(bounds, { top: 90, right: 80, bottom: 110, left: leftPad });
    }

    return () => {
      glow.setMap(null);
      casing.setMap(null);
      line.setMap(null);
    };
  }, [map, path, encodedPolyline, dark, accentColor, disableAutoFit]);

  // When showing candidate list without a route line, focus cleanly on first place
  useEffect(() => {
    if (!map || disableAutoFit || path.length > 0 || !stopsKey) return;
    if (lastFittedKey.current === stopsKey) return;
    const first = stops.find((s) => s.role !== 'origin');
    if (!first) return;
    lastFittedKey.current = stopsKey;
    map.panTo(first.location);
    map.setZoom(14);
  }, [map, stops, stopsKey, path.length, disableAutoFit]);

  // Hovering a chat tile gently pans if off-screen (never zooms out!)
  useEffect(() => {
    if (!map || disableAutoFit || highlightedIndex === null) return;
    const stop = stops[highlightedIndex];
    if (!stop) return;
    const bounds = map.getBounds();
    if (!bounds || !bounds.contains(stop.location)) {
      map.panTo(stop.location);
    }
  }, [map, stops, highlightedIndex, disableAutoFit]);

  // Clicking a pin zooms IN and shifts slightly north so PlaceCard sits centered cleanly
  useEffect(() => {
    if (!map || disableAutoFit || openPlaceIdx === null) return;
    const stop = stops[openPlaceIdx];
    if (!stop) return;
    const targetZoom = Math.max(map.getZoom() ?? 14, 15);
    map.setZoom(targetZoom);
    const latOffset = 0.0028 * Math.pow(2, 15 - targetZoom);
    map.panTo({ lat: stop.location.lat + latOffset, lng: stop.location.lng });
  }, [map, stops, openPlaceIdx, disableAutoFit]);

  return (
    <>
      {stops.map((stop, idx) => {
        if (stop.role === 'origin') return null;
        const Icon = getPinIcon(stop);
        const fill = getPinFill(stop);
        const isHighlighted = highlightedIndex === idx;
        const isOpen = openPlaceIdx === idx;

        const overlapIndex = stops.slice(0, idx).filter(
          (prev) =>
            prev.role !== 'origin' &&
            Math.abs(prev.location.lat - stop.location.lat) < 0.0004 &&
            Math.abs(prev.location.lng - stop.location.lng) < 0.0004,
        ).length;

        return (
          <AdvancedMarker
            key={`${stop.placeId ?? stop.name}-${idx}`}
            position={stop.location}
            onClick={() => {
              lastMarkerClickAt.current = Date.now();
              onSelectStop?.(isOpen ? null : idx);
            }}
            zIndex={isOpen ? 100 : isHighlighted ? 60 : stop.role === 'destination' ? 35 : 20}
            title={stop.name}
          >
            <div
              className="relative"
              style={
                overlapIndex > 0
                  ? { transform: `translateY(-${overlapIndex * 38}px)` }
                  : undefined
              }
            >
              {/* Floating frosted PlaceCard anchored directly above the pin */}
              <AnimatePresence>
                {isOpen && !disableAutoFit && (
                  <div
                    className="pointer-events-auto absolute bottom-12 left-1/2 z-50 -translate-x-1/2 cursor-default"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <PlaceCard
                      stop={stop}
                      stopIndex={idx}
                      dwellOverride={dwellOverrides[idx]}
                      onChangeDwell={onChangeDwell}
                    />
                  </div>
                )}
              </AnimatePresence>

              {/* Clickable Teardrop + Multi-line Side Name */}
              <div className="group relative cursor-pointer">
                <div
                  className={`relative h-[34px] w-[26px] transition-transform duration-150 ease-out ${
                    isHighlighted || isOpen ? 'scale-125' : 'group-hover:scale-110'
                  }`}
                >
                  <svg
                    width="26"
                    height="34"
                    viewBox="0 0 26 34"
                    fill="none"
                    className="drop-shadow-[0_3px_6px_rgba(0,0,0,0.42)]"
                  >
                    <path
                      d="M13 1C6.373 1 1 6.373 1 13c0 8.2 11 18.6 11.55 19.1a.65.65 0 0 0 .9 0C14 31.6 25 21.2 25 13 25 6.373 19.627 1 13 1Z"
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth="1.8"
                    />
                    <circle cx="13" cy="12.5" r="7.5" fill="#ffffff" />
                  </svg>
                  <div
                    className="pointer-events-none absolute left-1/2 top-[12.5px] -translate-x-1/2 -translate-y-1/2"
                    style={{ color: fill }}
                  >
                    <Icon className="h-[11px] w-[11px] stroke-[2.5]" />
                  </div>
                </div>

                {/* Multi-line Side Name */}
                <span
                  className={`absolute left-full top-1.5 ml-1 w-[130px] whitespace-normal break-words text-[13px] font-semibold leading-[1.15] tracking-tight transition-transform ${
                    dark
                      ? 'text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]'
                      : 'text-zinc-900 drop-shadow-[0_1px_3px_rgba(255,255,255,0.95)]'
                  } ${isHighlighted || isOpen ? 'scale-101' : ''}`}
                >
                  {stop.name}
                </span>
              </div>
            </div>
          </AdvancedMarker>
        );
      })}
    </>
  );
}
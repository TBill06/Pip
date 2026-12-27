import { useEffect, useRef } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import type { Coordinates } from '@nav/shared';

interface IdleOrbitCameraProps {
  active: boolean;
  center: Coordinates;
}

const START_ZOOM = 12.2;
const END_ZOOM = 15.6;
const INTRO_DURATION_MS = 1800;

export function IdleOrbitCamera({ active, center }: IdleOrbitCameraProps) {
  const map = useMap();
  const pausedByUser = useRef(false);

  useEffect(() => {
    if (!map) return;

    if (!active) {
      pausedByUser.current = false;
      map.moveCamera({ tilt: 0, heading: 0 });
      return;
    }

    const dragListener = map.addListener('dragstart', () => {
      pausedByUser.current = true;
    });

    let rafId = 0;
    let heading = 0;
    const startTime = performance.now();
    let last = startTime;

    map.moveCamera({ center, tilt: 28, zoom: START_ZOOM, heading: 0 });

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const elapsed = now - startTime;

      if (!pausedByUser.current) {
        // Ease-out cubic swoop from aerial zoom 12.2 down to 15.6 & 58° tilt
        const t = Math.min(1, elapsed / INTRO_DURATION_MS);
        const eased = 1 - Math.pow(1 - t, 3);
        const zoom = START_ZOOM + (END_ZOOM - START_ZOOM) * eased;
        const tilt = 28 + (58 - 28) * eased;
        heading = (heading + dt * (t < 1 ? 6 : 2.6)) % 360;

        map.moveCamera({ center, tilt, zoom, heading });
      }
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(rafId);
      dragListener.remove();
    };
  }, [map, active, center.lat, center.lng]);

  return null;
}
import { useEffect } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import type { Coordinates } from '@nav/shared';

interface CameraSyncProps {
  center: Coordinates;
  hasActiveRoute: boolean;
  triggerKey: number;
}

/** Smoothly pans the map to the user's GPS position when permission is granted. */
export function CameraSync({ center, hasActiveRoute, triggerKey }: CameraSyncProps) {
  const map = useMap();

  useEffect(() => {
    if (!map || hasActiveRoute || triggerKey === 0) return;
    map.panTo(center);
    map.setZoom(14);
  }, [map, center.lat, center.lng, hasActiveRoute, triggerKey]);

  return null;
}
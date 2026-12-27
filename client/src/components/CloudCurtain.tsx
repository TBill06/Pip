import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { motion } from 'framer-motion';

const cn = (...classes: Array<string | false | undefined>) =>
  classes.filter(Boolean).join(' ');

const FAR_CLOUD = '/images/sky-cloud-far.webp';
const NEAR_CLOUD = '/images/sky-cloud-near.webp';
const SIDE_CLOUD = '/images/sky-cloud-side.webp';
const FAR_ASPECT = 2400 / 560;
const NEAR_ASPECT = 2400 / 420;
const PHONE_WIDTH = 640;
const SPRING = { stiffness: 45, damping: 16, mass: 0.7 };
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

const subscribeRM = (cb: () => void) => {
  const list = window.matchMedia(REDUCED_MOTION);
  list.addEventListener('change', cb);
  return () => list.removeEventListener('change', cb);
};
const getRM = () => window.matchMedia(REDUCED_MOTION).matches;
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

function useAspect(src: string, fallback: number) {
  const [aspect, setAspect] = useState<{ src: string; value: number } | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalHeight) setAspect({ src, value: img.naturalWidth / img.naturalHeight });
    };
    img.src = src;
    return () => {
      img.onload = null;
    };
  }, [src]);
  return aspect?.src === src ? aspect.value : fallback;
}

interface BandProps {
  src: string;
  aspect: number;
  height: number;
  tint: string;
  tintStrength: number;
  saturation: number;
  brightness: number;
  outerRef: RefObject<HTMLDivElement | null>;
  innerRef: RefObject<HTMLDivElement | null>;
  className?: string;
  style?: CSSProperties;
}

function CloudBand({
  src,
  aspect,
  height,
  tint,
  tintStrength,
  saturation,
  brightness,
  outerRef,
  innerRef,
  className,
  style,
}: BandProps) {
  const tile = Math.max(1, Math.round(height * aspect));
  const image = `url("${src}")`;
  return (
    <div ref={outerRef} className={cn('absolute inset-x-0', className)} style={style}>
      <div
        ref={innerRef}
        className="relative isolate -ml-8 will-change-transform"
        style={{ height, width: `calc(100% + ${tile * 2 + 64}px)`, translate: `${-tile}px 0` }}
      >
        <div
          className="absolute inset-0 bg-repeat-x"
          style={{
            backgroundImage: image,
            backgroundSize: 'auto 100%',
            backgroundPosition: '0 100%',
            filter: `saturate(${saturation}) brightness(${brightness})`,
          }}
        />
        {tintStrength > 0 && (
          <div
            className="absolute inset-0 mix-blend-multiply"
            style={{
              backgroundColor: tint,
              opacity: tintStrength,
              maskImage: image,
              maskSize: 'auto 100%',
              maskRepeat: 'repeat-x',
              maskPosition: '0 100%',
            }}
          />
        )}
      </div>
    </div>
  );
}

export function CloudCurtain({ dark }: { dark: boolean }) {
  const [size, setSize] = useState({ w: 1280, h: 840 });
  const rootRef = useRef<HTMLDivElement>(null);

  const bFarOuter = useRef<HTMLDivElement>(null);
  const bFarInner = useRef<HTMLDivElement>(null);
  const bNearOuter = useRef<HTMLDivElement>(null);
  const bNearInner = useRef<HTMLDivElement>(null);

  const tFarOuter = useRef<HTMLDivElement>(null);
  const tFarInner = useRef<HTMLDivElement>(null);
  const tNearOuter = useRef<HTMLDivElement>(null);
  const tNearInner = useRef<HTMLDivElement>(null);

  const sideRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef({ far: 1, near: 1 });

  const isPhone = size.w < PHONE_WIDTH;
  const farHeight = Math.round(clamp(size.h * (isPhone ? 0.2 : 0.24), 140, 260));
  const nearHeight = Math.round(clamp(size.h * (isPhone ? 0.14 : 0.17), 95, 185));
  const sideHeight = Math.round(size.h * (isPhone ? 0.5 : 0.55));

  // Bright, crisp moonlit silver in Dark mode (no muddy transparency!)
  const cloudTint = dark ? '#cbd5e1' : '#ffffff';
  const cloudTintStrength = dark ? 0.2 : 0.05;
  const cloudSaturation = dark ? 0.22 : 0.9;
  const brightness = dark ? 1.08 : 1.0;
  const farOpacity = dark ? 0.85 : 0.85;
  const nearOpacity = dark ? 0.95 : 0.95;

  const reduce = useSyncExternalStore(subscribeRM, getRM, () => false);
  const farAspect = useAspect(FAR_CLOUD, FAR_ASPECT);
  const nearAspect = useAspect(NEAR_CLOUD, NEAR_ASPECT);

  useEffect(() => {
    tilesRef.current = {
      far: Math.max(1, Math.round(farHeight * farAspect)),
      near: Math.max(1, Math.round(nearHeight * nearAspect)),
    };
  }, [farHeight, nearHeight, farAspect, nearAspect]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const ro = new ResizeObserver(() => setSize({ w: root.clientWidth, h: root.clientHeight }));
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reduce) return;

    const target = { x: 0, y: 0 };
    const spring = { x: 0, y: 0, vx: 0, vy: 0 };
    let farOffset = 0;
    let nearOffset = 0;
    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const tiles = tilesRef.current;

      farOffset -= (tiles.far * dt) / 110;
      nearOffset -= (tiles.near * dt) / 72;

      const substeps = Math.ceil(dt / 0.008);
      const h = dt / substeps;
      for (let i = 0; i < substeps; i++) {
        spring.vx += ((SPRING.stiffness * (target.x - spring.x) - SPRING.damping * spring.vx) / SPRING.mass) * h;
        spring.vy += ((SPRING.stiffness * (target.y - spring.y) - SPRING.damping * spring.vy) / SPRING.mass) * h;
        spring.x += spring.vx * h;
        spring.y += spring.vy * h;
      }

      const far = ((farOffset % tiles.far) + tiles.far) % tiles.far;
      const near = ((nearOffset % tiles.near) + tiles.near) % tiles.near;

      for (const el of [bFarOuter.current, tFarOuter.current]) {
        if (el) el.style.transform = `translate3d(${-spring.x * 6}px, ${spring.y * 3}px, 0)`;
      }
      for (const el of [bNearOuter.current, tNearOuter.current]) {
        if (el) el.style.transform = `translate3d(${-spring.x * 18}px, ${spring.y * 6}px, 0)`;
      }
      if (sideRef.current) {
        sideRef.current.style.transform = `translate3d(${-spring.x * 12}px, ${spring.y * 5}px, 0)`;
      }
      for (const el of [bFarInner.current, tFarInner.current]) {
        if (el) el.style.transform = `translate3d(${far}px, 0, 0)`;
      }
      for (const el of [bNearInner.current, tNearInner.current]) {
        if (el) el.style.transform = `translate3d(${near}px, 0, 0)`;
      }

      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      target.x = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
      target.y = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, [reduce]);

  return (
    <motion.div
      ref={rootRef}
      aria-hidden
      initial={{ opacity: 0, scale: 1.05 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.14 }}
      transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {/* BOTTOM full drifting bands */}
      <CloudBand
        src={FAR_CLOUD}
        aspect={farAspect}
        height={farHeight}
        tint={cloudTint}
        tintStrength={cloudTintStrength}
        saturation={cloudSaturation}
        brightness={brightness}
        outerRef={bFarOuter}
        innerRef={bFarInner}
        className="-bottom-3"
        style={{ opacity: farOpacity }}
      />
      <CloudBand
        src={NEAR_CLOUD}
        aspect={nearAspect}
        height={nearHeight}
        tint={cloudTint}
        tintStrength={cloudTintStrength}
        saturation={cloudSaturation}
        brightness={brightness}
        outerRef={bNearOuter}
        innerRef={bNearInner}
        className="-bottom-6"
        style={{ opacity: nearOpacity }}
      />

      {/* TOP full drifting bands (vertically flipped, SAME opacity!) */}
      <div className="absolute inset-x-0 top-0 -scale-y-100">
        <CloudBand
          src={FAR_CLOUD}
          aspect={farAspect}
          height={farHeight}
          tint={cloudTint}
          tintStrength={cloudTintStrength}
          saturation={cloudSaturation}
          brightness={brightness}
          outerRef={tFarOuter}
          innerRef={tFarInner}
          className="-bottom-3"
          style={{ opacity: farOpacity }}
        />
        <CloudBand
          src={NEAR_CLOUD}
          aspect={nearAspect}
          height={nearHeight}
          tint={cloudTint}
          tintStrength={cloudTintStrength}
          saturation={cloudSaturation}
          brightness={brightness}
          outerRef={tNearOuter}
          innerRef={tNearInner}
          className="-bottom-6"
          style={{ opacity: nearOpacity }}
        />
      </div>

      {/* Lush 4-corner clouds framing both left & right edges without choking the center */}
      <div ref={sideRef} className="absolute inset-0">
        {[
          { key: 'bl', cls: '-bottom-[6%] -left-[4%]', flip: '' },
          { key: 'br', cls: '-bottom-[6%] -right-[4%]', flip: '-scale-x-100' },
          { key: 'tl', cls: '-top-[6%] -left-[4%]', flip: '-scale-y-100' },
          { key: 'tr', cls: '-top-[6%] -right-[4%]', flip: '-scale-x-100 -scale-y-100' },
        ].map(({ key, cls, flip }) => (
          <div
            key={key}
            className={cn('absolute isolate', cls, flip)}
            style={{ height: sideHeight, opacity: dark ? 0.88 : 0.92 }}
          >
            <img
              src={SIDE_CLOUD}
              alt=""
              decoding="async"
              draggable={false}
              className="h-full w-auto max-w-none select-none"
              style={{ filter: `saturate(${cloudSaturation}) brightness(${brightness})` }}
            />
            {cloudTintStrength > 0 && (
              <div
                className="absolute inset-0 mix-blend-multiply"
                style={{
                  backgroundColor: cloudTint,
                  opacity: cloudTintStrength,
                  maskImage: `url("${SIDE_CLOUD}")`,
                  maskSize: '100% 100%',
                }}
              />
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}
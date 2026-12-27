import { useEffect, useRef, useState } from 'react';

export type OrbPhase = 'idle' | 'listening' | 'thinking' | 'speaking';

interface VoiceOrbProps {
  state?: OrbPhase;
  /** Real 0..1 audio amplitude from AnalyserNode (mic or TTS playback) */
  level?: number;
  size?: number;
  /** [core, body, accent, rim] — defaults to React Bits blue palette */
  colors?: [string, string, string, string];
  followPointer?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uT, uLevel, uThink, uAwake;
uniform vec2 uCursor;
uniform vec3 c0, c1, c2, c3;

vec3 h3(vec3 p){
  p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6)));
  return -1. + 2.*fract(sin(p)*43758.5453);
}
float noise(vec3 p){
  vec3 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
  return mix(
    mix(mix(dot(h3(i),f),dot(h3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
        mix(dot(h3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(h3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
    mix(mix(dot(h3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(h3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
        mix(dot(h3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(h3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),
    u.z);
}
float fbm(vec3 p){ return noise(p)*.62 + noise(p*2.03)*.28 + noise(p*4.1)*.1; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }

void main(){
  vec2 uv = (gl_FragCoord.xy*2. - uRes)/uRes.y;
  float d = length(uv);
  float ang = atan(uv.y, uv.x);

  // Subtle living breathing + real voice amplitude ripple
  float wob = noise(vec3(cos(ang)*1.35, sin(ang)*1.35, uT*.78)) * (.022 + uLevel*.13);
  float R = .66 + uLevel*.065 + wob - uThink*.025;
  float r = d / R;
  float z = sqrt(max(0., 1. - r*r));
  vec3 n = vec3(uv/R, z);

  // Calmed thinking swirl + pointer parallax (no blender spin!)
  vec3 q = n;
  q.xy -= uCursor * 0.14 * z;
  q.xz *= rot(uT*(.32 + uThink*.38));
  q.xy *= rot(uT*.18 + z*0.95 + uThink*.42*(1.-r));

  // Broad liquid silk folds
  float a = fbm(q*.62 + vec3(0., uT*.24, uT*.13));
  float b = fbm(q*.78 + a*1.12 + vec3(uT*.18, 0., -uT*.19));
  float e = fbm(q*.7 - b*.88 + vec3(4.7, uT*.15, uT*.12));

  vec3 col = mix(c1, c2, smoothstep(-.22, .28, a + uv.y*.16));
  col = mix(col, c3, smoothstep(.04, .34, e)*.58);
  col = mix(col, c0, smoothstep(.08, .38, b + uLevel*.12)*.78);

  float fold = exp(-pow((b - .05 + a*.3)/(.13 + uLevel*.06), 2.));
  col += mix(c3, c0, .5) * fold * (.09 + uLevel*.18);

  // Frosted editorial shading (toned down reflections so it's sleek, not chrome!)
  vec3 l = normalize(vec3(-.45, .75, .62) + vec3(uCursor*0.18, 0.));
  float lamb = dot(n, l);
  col *= .68 + .38*smoothstep(-.7, .9, lamb) + uLevel*.14;
  float under = pow(max(dot(n, normalize(vec3(.42,-.78,.3))), 0.), 3.0);
  col += mix(c2, c0, .45) * under * .28;
  float fres = pow(1. - z, 3.4);
  col = mix(col, mix(c3, vec3(1.), .28), fres*.42);

  // Soft muted window reflection & subtle glint
  vec2 w = uv/R - vec2(-.34, .47); w = mat2(.82,.57,-.57,.82)*w;
  col += smoothstep(.32, .0, length(w*vec2(1., 2.1))) * .16;
  col += pow(max(lamb, 0.), 70.) * .18;

  col = mix(vec3(dot(col, vec3(.3,.59,.11)))*.92, col, .55 + .45*uAwake);
  float edge = smoothstep(1., 1. - 5./uRes.y/R*2., r);
  float halo = exp(-max(d - R, 0.)*(7.2 - uLevel*2.8)) * (.20 + uLevel*.38) * (.35 + .65*uAwake) * smoothstep(1., .80, d);
  float alpha = edge + (1. - edge)*halo;
  vec3 outc = mix(mix(c2, c3, .45), col, edge);
  gl_FragColor = vec4(outc*alpha, alpha);
}`;

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const fallbackSpeechWave = (t: number) => {
  const s = Math.pow(Math.abs(Math.sin(t * 7.1 + Math.sin(t * 2.1) * 1.6)), 1.5);
  const p = Math.max(0, Math.min(1, 0.72 + Math.sin(t * 1.3) * 0.65));
  return s * p;
};

export function VoiceOrb({
  state = 'idle',
  level,
  size = 180,
  colors = ['#e0f2fe', '#2852f5', '#4d8cff', '#7ec9ff'],
  followPointer = true,
  onClick,
  ariaLabel,
  className = '',
}: VoiceOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const live = useRef({ state, level, followPointer });
  live.current = { state, level, followPointer };
  const colorKey = colors.join(',');

  useEffect(() => {
    const el = canvasRef.current;
    const gl = el?.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!el || !gl) {
      setFailed(true);
      return;
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let prog: WebGLProgram | null = null;
    let buf: WebGLBuffer | null = null;
    let raf = 0;
    let visible = true;
    let cursorX = 0;
    let cursorY = 0;
    let curX = 0;
    let curY = 0;
    let uni: Record<string, WebGLUniformLocation | null> = {};

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };

    const resize = () => {
      if (!prog) return;
      const w = el.clientWidth || size;
      const px = Math.max(1, Math.min(900, Math.round(w * Math.min(window.devicePixelRatio || 1, 2))));
      el.width = el.height = px;
      gl.viewport(0, 0, px, px);
      gl.uniform2f(uni.res, px, px);
    };

    const init = () => {
      prog = gl.createProgram();
      const vs = compile(gl.VERTEX_SHADER, VERT);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG);
      if (!prog || !vs || !fs) {
        setFailed(true);
        return;
      }
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        setFailed(true);
        return;
      }
      gl.useProgram(prog);
      buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      uni = {
        res: gl.getUniformLocation(prog, 'uRes'),
        t: gl.getUniformLocation(prog, 'uT'),
        level: gl.getUniformLocation(prog, 'uLevel'),
        think: gl.getUniformLocation(prog, 'uThink'),
        awake: gl.getUniformLocation(prog, 'uAwake'),
        cursor: gl.getUniformLocation(prog, 'uCursor'),
      };
      colorKey.split(',').forEach((c, i) => gl.uniform3fv(gl.getUniformLocation(prog!, `c${i}`), rgb(c)));
      resize();
    };

    let prev = performance.now();
    let clock = 8;
    let lv = 0;
    let think = 0;
    let awake = 0.85;

    const frame = (now: number) => {
      if (!visible || !prog) return;
      const s = live.current;
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      clock += dt * (reduce ? 0.25 : 1);

      const talking = s.state === 'listening' || s.state === 'speaking';
      const wantLevel =
        s.level !== undefined
          ? s.level
          : talking
            ? fallbackSpeechWave(now / 1000) * (s.state === 'speaking' ? 0.9 : 0.52)
            : 0.06 + 0.04 * Math.sin(now / 950);

      // VU-meter smoothing: fast attack, smooth release
      lv += (wantLevel - lv) * (1 - Math.exp(-dt / (wantLevel > lv ? 0.045 : 0.16)));
      think += ((s.state === 'thinking' ? 1 : 0) - think) * (1 - Math.exp(-dt / 0.45));
      awake += ((s.state === 'idle' ? 0.88 : 1) - awake) * (1 - Math.exp(-dt / 0.4));
      curX += ((s.followPointer ? cursorX : 0) - curX) * (1 - Math.exp(-dt / 0.18));
      curY += ((s.followPointer ? cursorY : 0) - curY) * (1 - Math.exp(-dt / 0.18));

      gl.uniform1f(uni.t, clock);
      gl.uniform1f(uni.level, lv);
      gl.uniform1f(uni.think, think);
      gl.uniform1f(uni.awake, awake);
      gl.uniform2f(uni.cursor, curX, curY);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      cursorX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      cursorY = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    };
    const onLeave = () => {
      cursorX = cursorY = 0;
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      prog = null;
    };

    const ro = new ResizeObserver(resize);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(raf);
      prev = performance.now();
      if (visible && prog) raf = requestAnimationFrame(frame);
    });

    init();
    ro.observe(el);
    io.observe(el);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('webglcontextlost', onLost);
    el.addEventListener('webglcontextrestored', init);
    raf = requestAnimationFrame(frame);

    return () => {
      visible = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('webglcontextlost', onLost);
      el.removeEventListener('webglcontextrestored', init);
      if (prog && buf) {
        gl.deleteProgram(prog);
        gl.deleteBuffer(buf);
      }
    };
  }, [colorKey, size]);

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={ariaLabel ?? `Voice assistant ${state}`}
      style={{ width: size, height: size }}
      className={`relative block shrink-0 rounded-full border-0 bg-transparent p-0 outline-none ${
        onClick ? 'cursor-pointer transition-transform active:scale-[0.95]' : ''
      } ${className}`}
    >
      {failed ? (
        <span
          className="absolute inset-[14%] rounded-full"
          style={{
            background: `radial-gradient(circle at 35% 25%, ${colors[0]}, ${colors[2]} 48%, ${colors[1]})`,
          }}
        />
      ) : (
        <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      )}
    </Tag>
  );
}
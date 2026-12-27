import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUp, Bike, Car, Footprints, Mic } from 'lucide-react';
import type { TravelMode } from '@nav/shared';
import { VoiceOrb, type OrbPhase } from '../../components/VoiceOrb';

function timeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Evening';
}

interface SpotlightHeroProps {
  orbPhase: OrbPhase;
  prompt: string;
  travelMode: TravelMode;
  onChangePrompt: (v: string) => void;
  onChangeMode: (m: TravelMode) => void;
  onSubmit: () => void;
  onOpenVoice: () => void;
}

const MODES: Array<{ id: TravelMode; icon: typeof Car; label: string }> = [
  { id: 'DRIVE', icon: Car, label: 'Drive' },
  { id: 'WALK', icon: Footprints, label: 'Walk' },
  { id: 'BICYCLE', icon: Bike, label: 'Bike' },
];

export function SpotlightHero({
  orbPhase,
  prompt,
  travelMode,
  onChangePrompt,
  onChangeMode,
  onSubmit,
  onOpenVoice,
}: SpotlightHeroProps) {
  const [focused, setFocused] = useState(false);

  return (
    <>
      <div className="flex flex-col items-center text-center">
        {/* Animated Living Orb */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', damping: 20, stiffness: 200, delay: 0.05 }}
        >
          <VoiceOrb state={orbPhase} size={118} onClick={onOpenVoice} />
        </motion.div>

        {/* Staggered Welcome Copy */}
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.12 }}
          className="mt-2 text-[32px] font-semibold tracking-[-0.03em] text-zinc-900 dark:text-white"
        >
          {timeGreeting()}, I'm Pip.
        </motion.h1>
      </div>

      {/* Unified AI Prompt Box (Mode Switch Bottom-Left, Mic + Send Bottom-Right) */}
      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.27 }}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className={`mt-6 rounded-3xl border bg-white/85 p-3 transition-all duration-300 dark:bg-zinc-900/85 ${
          focused
            ? 'border-sky-500/60 shadow-[0_0_0_4px_rgba(14,165,233,0.14)]'
            : 'border-zinc-200/90 shadow-inner dark:border-zinc-800'
        }`}
      >
        <textarea
          value={prompt}
          rows={2}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChangePrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (prompt.trim()) onSubmit();
            }
          }}
          placeholder="Where are we headed? Tell me stops, vibe, or a deadline."
          className="w-full resize-none bg-transparent px-1.5 py-1 text-[14px] leading-relaxed text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100"
        />

        <div className="mt-2 flex items-center justify-between gap-2 pt-1">
          {/* Bottom-Left: Sliding layoutId Mode Switcher */}
          <div className="relative flex items-center gap-0.5 rounded-full bg-zinc-100/90 p-1 dark:bg-zinc-800/90">
            {MODES.map(({ id, icon: Icon, label }) => {
              const active = travelMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeMode(id)}
                  aria-label={label}
                  title={label}
                  className={`relative flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="welcome-mode-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-sky-500 shadow-sm shadow-sky-500/35"
                    />
                  )}
                  <Icon className="relative h-3.5 w-3.5" />
                  <span className="relative hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Bottom-Right: Mic + Send */}
          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={onOpenVoice}
              title="Speak your trip"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 transition-colors hover:bg-sky-500/15 hover:text-sky-600 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:text-sky-400"
            >
              <Mic className="h-4 w-4" />
            </motion.button>

            <motion.button
              type="submit"
              whileHover={{ scale: prompt.trim() ? 1.06 : 1 }}
              whileTap={{ scale: prompt.trim() ? 0.92 : 1 }}
              disabled={!prompt.trim()}
              aria-label="Send"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-white shadow-md shadow-sky-500/35 transition hover:bg-sky-400 disabled:opacity-35 disabled:shadow-none"
            >
              <ArrowUp className="h-4 w-4" />
            </motion.button>
          </div>
        </div>
      </motion.form>
    </>
  );
}
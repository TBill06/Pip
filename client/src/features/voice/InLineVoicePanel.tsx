import { motion } from 'framer-motion';
import { Check, Keyboard, Mic, MicOff } from 'lucide-react';
import type { ModifyTripResponse } from '@nav/shared';
import type { OrbPhase } from '../../components/VoiceOrb';

interface InlineVoicePanelProps {
  phase: OrbPhase;
  level: number;
  caption: string;
  followUpLeft: number;
  muted: boolean;
  pendingMod: ModifyTripResponse | null;
  onOrbTap: () => void;
  onToggleMute: () => void;
  onConfirmMod: () => void;
  onCancelMod: () => void;
  onBackToChat: () => void;
}

export function InlineVoicePanel({
  caption,
  followUpLeft,
  muted,
  pendingMod,
  onToggleMute,
  onConfirmMod,
  onCancelMod,
  onBackToChat,
}: InlineVoicePanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -8 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-1 flex-col items-center justify-between px-5 pb-6 pt-4 text-center"
    >
      {/* Top spacer for the flying Orb */}
      <div className="flex flex-1 flex-col items-center justify-center gap-5">
        <div className="h-[190px] w-[190px] shrink-0" />

        <motion.p
          key={caption}
          initial={{ opacity: 0, filter: 'blur(4px)' }}
          animate={{ opacity: 1, filter: 'blur(0px)' }}
          transition={{ duration: 0.22 }}
          className="min-h-[56px] max-w-[280px] text-balance text-[15px] font-medium leading-6 text-zinc-900 dark:text-zinc-100"
        >
          {caption || 'Say where you want to go, or ask to add a stop.'}
        </motion.p>

        {followUpLeft > 0 && !muted && (
          <span className="rounded-full bg-sky-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-600 tabular-nums dark:text-sky-400">
            {followUpLeft}s
          </span>
        )}

        {pendingMod && pendingMod.updatedRoute && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onConfirmMod}
              className="flex items-center gap-1 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-400 active:scale-95"
            >
              <Check className="h-3.5 w-3.5" />
              Confirm
            </button>
            <button
              type="button"
              onClick={onCancelMod}
              className="rounded-full border border-zinc-200 bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Cohesive Soft Light/Dark Bottom Controls */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute' : 'Mute'}
          className={`grid h-10 w-10 place-items-center rounded-full border transition active:scale-95 ${
            muted
              ? 'border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-400'
              : 'border-zinc-200/90 bg-zinc-100 text-zinc-700 hover:bg-zinc-200/80 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
          }`}
        >
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onBackToChat}
          className="flex h-10 items-center gap-2 rounded-full border border-zinc-200/90 bg-zinc-100 px-4 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-200/80 active:scale-95 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
        >
          <Keyboard className="h-3.5 w-3.5 text-sky-500" />
          Back to Chat
        </button>
      </div>
    </motion.div>
  );
}
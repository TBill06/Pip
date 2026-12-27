import { AnimatePresence, motion } from 'framer-motion';
import {
  Moon,
  Settings,
  ShieldAlert,
  Sun,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { VoiceName, VoicePersona } from '@nav/shared';

export type SttEngine = 'browser' | 'gemini';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  dark: boolean;
  onToggleDark: () => void;
  voiceReplies: boolean;
  onToggleVoiceReplies: () => void;
  voice: VoiceName;
  onChangeVoice: (v: VoiceName) => void;
  persona: VoicePersona;
  onChangePersona: (p: VoicePersona) => void;
  sttEngine: SttEngine;
  onChangeSttEngine: (e: SttEngine) => void;
}

const VOICES: Array<{ id: VoiceName; note: string }> = [
  { id: 'Sulafat', note: 'Warm' },
  { id: 'Aoede', note: 'Breezy' },
  { id: 'Puck', note: 'Playful' },
  { id: 'Kore', note: 'Crisp' }
];

const PERSONAS: Array<{ id: VoicePersona; label: string; desc: string }> = [
  { id: 'copilot', label: 'Co-Pilot', desc: 'Calm, warm & concise' },
  { id: 'nl_local', label: 'NL Local', desc: "Friendly St. John's vibe" },
  { id: 'unhinged', label: 'Unhinged', desc: 'Witty shotgun banter' },
];

export function SettingsDrawer({
  open,
  onClose,
  dark,
  onToggleDark,
  voiceReplies,
  onToggleVoiceReplies,
  voice,
  onChangeVoice,
  persona,
  onChangePersona,
  sttEngine,
  onChangeSttEngine,
}: SettingsDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-zinc-200/80 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            <div className="flex items-center justify-between border-b border-zinc-200/70 px-5 py-4 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-sky-500" />
                <h2 className="text-sm font-semibold">Settings</h2>
              </div>
              <button
                onClick={onClose}
                className="rounded-full p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="glass-scroll flex-1 space-y-6 overflow-y-auto p-5 text-xs">
              {/* Appearance */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Appearance
                </p>
                <button
                  onClick={onToggleDark}
                  className="flex w-full items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <span className="flex items-center gap-2 font-medium">
                    {dark ? <Moon className="h-4 w-4 text-sky-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
                    {dark ? 'Midnight Dark Map' : 'Crisp Light Map'}
                  </span>
                  <span className="text-[11px] text-zinc-400">Switch</span>
                </button>
              </div>

              {/* Voice Replies */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Voice & Audio
                </p>
                <button
                  onClick={onToggleVoiceReplies}
                  className="flex w-full items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <span className="flex items-center gap-2 font-medium">
                    {voiceReplies ? (
                      <Volume2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-zinc-400" />
                    )}
                    Spoken replies (Gemini TTS)
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      voiceReplies
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                        : 'bg-zinc-200 text-zinc-500 dark:bg-zinc-800'
                    }`}
                  >
                    {voiceReplies ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* STT Speed Selector */}
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'browser' as const, label: 'Instant STT', note: 'Browser · 0ms wait' },
                    { id: 'gemini' as const, label: 'Gemini STT', note: 'NL custom vocab' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onChangeSttEngine(opt.id)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        sttEngine === opt.id
                          ? 'border-sky-500 bg-sky-500/10'
                          : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900'
                      }`}
                    >
                      <div className="flex items-center gap-1 font-semibold">
                        {opt.id === 'browser' && <Zap className="h-3 w-3 text-sky-500" />}
                        {opt.label}
                      </div>
                      <div className="mt-0.5 text-[10px] text-zinc-400">{opt.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Studio Voice Picker */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Assistant Voice
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {VOICES.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => onChangeVoice(v.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left transition ${
                        voice === v.id
                          ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-300'
                          : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900'
                      }`}
                    >
                      <div className="font-semibold">{v.id}</div>
                      <div className="text-[10px] text-zinc-400">{v.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Co-Pilot Personality */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Personality Mode
                </p>
                <div className="space-y-1.5">
                  {PERSONAS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => onChangePersona(p.id)}
                      className={`flex w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-left transition ${
                        persona === p.id
                          ? p.id === 'unhinged'
                            ? 'border-amber-500/60 bg-amber-500/10'
                            : 'border-sky-500 bg-sky-500/10'
                          : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{p.label}</div>
                        <div className="text-[10px] text-zinc-400">{p.desc}</div>
                      </div>
                      {persona === p.id && (
                        <span className="h-2 w-2 rounded-full bg-sky-500" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Driving Safety Notice */}
              <div className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-800 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Voice preview is for parked or passenger use. Do not interact with the screen while driving.
                </span>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
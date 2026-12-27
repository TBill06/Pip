import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Brain, Plus, Shield, Trash2, X } from 'lucide-react';
import type { PreferenceCategory } from '@nav/shared';

export interface SavedPreference {
  id: string;
  key: string;
  value: string;
  category: PreferenceCategory;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface MemoryDrawerProps {
  open: boolean;
  preferences: SavedPreference[];
  loading: boolean;
  onClose: () => void;
  onAdd: (pref: { key: string; value: string; category: PreferenceCategory }) => Promise<void>;
  onToggle: (id: string, enabled: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const PRESETS: Array<{ key: string; value: string; category: PreferenceCategory }> = [
  { key: 'avoid_tolls', value: 'true', category: 'routing' },
  { key: 'accessible_parking', value: 'required', category: 'accessibility' },
  { key: 'fuel_type', value: 'regular unleaded', category: 'fuel' },
  { key: 'coffee_vibe', value: 'quiet with seating', category: 'places' },
];

export function MemoryDrawer({
  open,
  preferences,
  loading,
  onClose,
  onAdd,
  onToggle,
  onDelete,
}: MemoryDrawerProps) {
  const [keyInput, setKeyInput] = useState('');
  const [valInput, setValInput] = useState('');
  const [catInput, setCatInput] = useState<PreferenceCategory>('general');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!keyInput.trim() || !valInput.trim()) return;
    setSubmitting(true);
    try {
      await onAdd({ key: keyInput.trim(), value: valInput.trim(), category: catInput });
      setKeyInput('');
      setValInput('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-zinc-200 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Brain className="h-4 w-4 text-violet-500" />
                <h2 className="text-sm font-semibold">Trip Memory & Preferences</h2>
              </div>
              <button
                onClick={onClose}
                className="rounded-full p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-start gap-2 border-b border-zinc-200/70 bg-violet-500/5 px-5 py-2.5 text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
              <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
              <span>
                Long-term explicit preferences only—stored separately from chat session context. No sensitive traits inferred.
              </span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* Quick Presets */}
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  Quick Add
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => onAdd(p)}
                      className="flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium transition hover:border-violet-400 hover:text-violet-600 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-200"
                    >
                      <Plus className="h-3 w-3" />
                      {p.key.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Form */}
              <form
                onSubmit={handleSubmit}
                className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/70"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  Add Custom Memory
                </p>
                <input
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Key (e.g. avoid_highways)"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-violet-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <input
                  value={valInput}
                  onChange={(e) => setValInput(e.target.value)}
                  placeholder="Value (e.g. prefer coastal scenic roads)"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-violet-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
                <div className="flex gap-2">
                  <select
                    value={catInput}
                    onChange={(e) => setCatInput(e.target.value as PreferenceCategory)}
                    className="flex-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <option value="routing">Routing</option>
                    <option value="accessibility">Accessibility</option>
                    <option value="fuel">Fuel / EV</option>
                    <option value="places">Places</option>
                    <option value="general">General</option>
                  </select>
                  <button
                    type="submit"
                    disabled={submitting || !keyInput.trim() || !valInput.trim()}
                    className="rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
              </form>

              {/* Saved List */}
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  Stored in PostgreSQL ({preferences.length})
                </p>
                {loading && <p className="text-xs text-zinc-500">Loading…</p>}
                {!loading && preferences.length === 0 && (
                  <p className="rounded-xl border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-800">
                    No memories saved yet. Add one above—it will automatically guide future trips!
                  </p>
                )}
                {preferences.map((pref) => (
                  <div
                    key={pref.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 transition ${
                      pref.enabled
                        ? 'border-violet-500/40 bg-violet-500/5'
                        : 'border-zinc-200 bg-zinc-50/50 opacity-60 dark:border-zinc-800 dark:bg-zinc-900/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">
                        {pref.key.replace(/_/g, ' ')}
                      </div>
                      <div className="truncate text-[11px] text-zinc-500">
                        {pref.value} · <span className="capitalize">{pref.category}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        onClick={() => onToggle(pref.id, !pref.enabled)}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                          pref.enabled
                            ? 'bg-violet-600 text-white'
                            : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {pref.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        onClick={() => onDelete(pref.id)}
                        aria-label="Delete preference"
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
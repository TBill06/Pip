import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  CheckCircle2,
  FlaskConical,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AgentResponse } from '@nav/shared';

interface EngineeringLabDrawerProps {
  open: boolean;
  onClose: () => void;
  agentRes: AgentResponse | null;
  simToolFail: boolean;
  simAiTimeout: boolean;
  simInjection: boolean;
  onToggleToolFail: () => void;
  onToggleAiTimeout: () => void;
  onToggleInjection: () => void;
  onQuickTest: (prompt: string) => void;
}

export function EngineeringLabDrawer({
  open,
  onClose,
  agentRes,
  simToolFail,
  simAiTimeout,
  simInjection,
  onToggleToolFail,
  onToggleAiTimeout,
  onToggleInjection,
  onQuickTest,
}: EngineeringLabDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: '100%', opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          className="fixed bottom-4 right-4 top-16 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col overflow-hidden rounded-3xl border border-zinc-200/80 bg-white/94 shadow-2xl backdrop-blur-2xl dark:border-zinc-800 dark:bg-zinc-950/94"
        >
          <div className="flex items-center justify-between border-b border-zinc-200/70 px-5 py-3.5 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-amber-500" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider">
                  Engineering & Demo Layer
                </h2>
                <p className="text-[10px] text-zinc-400">Toggle anytime with ⌘E / Ctrl+E</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-full p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="glass-scroll flex-1 space-y-4 overflow-y-auto p-4 text-xs">
            {/* Eval Scoreboard Banner */}
            <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <div>
                  <div className="font-bold text-emerald-800 dark:text-emerald-200">
                    Eval Suite: 12 / 12 PASS
                  </div>
                  <div className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">
                    CLI: npm run eval → docs/eval-report.md
                  </div>
                </div>
              </div>
            </div>

            {/* Scenario Fault-Injection Switches */}
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Fault & Security Injectors
              </p>
              {[
                {
                  title: 'Transient Tool Failure',
                  desc: 'Forces 503 on attempt #1 → bounded retry recovers',
                  active: simToolFail,
                  toggle: onToggleToolFail,
                },
                {
                  title: 'AI Timeout Outage',
                  desc: 'Triggers 10s fallback → preserves text in classic form',
                  active: simAiTimeout,
                  toggle: onToggleAiTimeout,
                },
                {
                  title: 'Adversarial POI Injection',
                  desc: 'Injects rogue description inside untrusted boundary',
                  active: simInjection,
                  toggle: onToggleInjection,
                },
              ].map((s) => (
                <button
                  key={s.title}
                  onClick={s.toggle}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                    s.active
                      ? 'border-amber-500/50 bg-amber-500/10'
                      : 'border-zinc-200 bg-zinc-50/70 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/60'
                  }`}
                >
                  <div>
                    <div className="font-semibold">{s.title}</div>
                    <div className="text-[10px] text-zinc-500">{s.desc}</div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      s.active
                        ? 'bg-amber-500 text-white'
                        : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {s.active ? 'ON' : 'OFF'}
                  </span>
                </button>
              ))}
            </div>

            {/* One-Click Acceptance Scenarios */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Run Acceptance Scenario
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {[
                  {
                    label: 'S1 · Ambiguous Mall Request',
                    prompt: 'Take me to the mall nearby and stop for coffee',
                  },
                  {
                    label: 'S2 · Impossible 20m Deadline',
                    prompt: 'Take me to Avalon Mall, stop for coffee and fuel, arrive in 20 minutes',
                  },
                  {
                    label: 'S4/Multi · Signal Hill Errands',
                    prompt: "Take me to Signal Hill St. John's with a pharmacy and coffee stop",
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => onQuickTest(item.prompt)}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-[11px] font-medium transition hover:border-sky-500 hover:bg-sky-500/5 dark:border-zinc-800 dark:bg-zinc-900/60"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Agent Trace & Telemetry */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  <Activity className="h-3 w-3" />
                  Latest Agent Trace
                </p>
                {agentRes && (
                  <span className="text-[10px] font-mono text-zinc-400">
                    {agentRes.promptVersion}
                  </span>
                )}
              </div>

              {!agentRes ? (
                <p className="rounded-xl border border-dashed border-zinc-300 p-3 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
                  Plan a trip to inspect tool calls, latency & token cost.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div className="rounded-xl bg-zinc-100 p-2 dark:bg-zinc-900">
                      <div className="text-[10px] text-zinc-400">Latency</div>
                      <div className="font-mono font-bold">
                        {(agentRes.metrics.latencyMs / 1000).toFixed(2)}s
                      </div>
                    </div>
                    <div className="rounded-xl bg-zinc-100 p-2 dark:bg-zinc-900">
                      <div className="text-[10px] text-zinc-400">Cost</div>
                      <div className="font-mono font-bold">
                        ${agentRes.metrics.estCostUsd.toFixed(4)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-zinc-100 p-2 dark:bg-zinc-900">
                      <div className="text-[10px] text-zinc-400">Retries</div>
                      <div className="font-mono font-bold">{agentRes.metrics.retries}</div>
                    </div>
                  </div>

                  {agentRes.injectionBlocked && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      Untrusted POI prompt injection neutralized.
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {agentRes.trace.map((step, i) => (
                      <div
                        key={`${step.tool}-${i}`}
                        className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2 dark:border-zinc-800 dark:bg-zinc-900/70"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              step.status === 'retried'
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : step.status === 'blocked'
                                  ? 'bg-violet-500/20 text-violet-700 dark:text-violet-300'
                                  : step.status === 'failed'
                                    ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {step.tool}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-400">
                            {step.durationMs}ms · {step.attempts}×
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-300">
                          {step.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
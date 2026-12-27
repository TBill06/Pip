import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceName, VoicePersona } from '@nav/shared';
import type { OrbPhase } from '../../components/VoiceOrb';

interface UseVoiceAgentOptions {
  onUtterance: (
    transcript: string,
  ) => Promise<{ spokenReply: string; expectFollowUp?: boolean }>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechCtor = new () => SpeechRecognitionInstance;

function getSpeechCtor(): SpeechCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const FOLLOW_UP_WINDOW_SEC = 25;
const BARGE_RMS_THRESHOLD = 0.042;
const BARGE_HOLD_MS = 120;
const BARGE_STARTUP_GRACE_MS = 450;

export function useVoiceAgent({ onUtterance }: UseVoiceAgentOptions) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<OrbPhase>('idle');
  const [level, setLevel] = useState(0);
  const [caption, setCaption] = useState('');
  const [voice, setVoice] = useState<VoiceName>('Sulafat');
  const [persona, setPersona] = useState<VoicePersona>('copilot');
  const [followUpLeft, setFollowUpLeft] = useState(0);
  const [muted, setMuted] = useState(false);

  // Refs avoid stale closures when switching voice/persona mid-session
  const voiceRef = useRef<VoiceName>(voice);
  const personaRef = useRef<VoicePersona>(persona);
  const onUtteranceRef = useRef(onUtterance);
  voiceRef.current = voice;
  personaRef.current = persona;
  onUtteranceRef.current = onUtterance;

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const bargeStreamRef = useRef<MediaStream | null>(null);
  const bargeRafRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef(0);
  const followUpTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionActiveRef = useRef(false);

  const ensureAudioContext = useCallback(async () => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext();
    }
    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  const clearFollowUp = useCallback(() => {
    if (followUpTimerRef.current) {
      clearInterval(followUpTimerRef.current);
      followUpTimerRef.current = null;
    }
    setFollowUpLeft(0);
  }, []);

  const stopBargeMonitor = useCallback(() => {
    cancelAnimationFrame(bargeRafRef.current);
    bargeStreamRef.current?.getTracks().forEach((t) => t.stop());
    bargeStreamRef.current = null;
  }, []);

  const stopMic = useCallback(() => {
    if (recRef.current) {
      recRef.current.onend = null;
      recRef.current.onerror = null;
      try {
        recRef.current.stop();
      } catch {
        // already stopped
      }
      recRef.current = null;
    }
    setLevel(0);
  }, []);

  const stopPlayback = useCallback(() => {
    stopBargeMonitor();
    abortRef.current?.abort();
    abortRef.current = null;
    cancelAnimationFrame(rafRef.current);
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // already stopped
      }
      sourceNodeRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setLevel(0);
  }, [stopBargeMonitor]);

  /** Echo-cancelled mic monitor so speaking over the assistant interrupts immediately! */
  const startBargeMonitor = useCallback(
    async (onInterrupt: () => void) => {
      stopBargeMonitor();
      if (!sessionActiveRef.current) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (!sessionActiveRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        bargeStreamRef.current = stream;

        const ctx = await ensureAudioContext();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);

        const startedAt = performance.now();
        let loudSince: number | null = null;

        const check = () => {
          if (bargeStreamRef.current !== stream || !sessionActiveRef.current) {
            src.disconnect();
            return;
          }
          if (performance.now() - startedAt > BARGE_STARTUP_GRACE_MS) {
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i]! - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            if (rms > BARGE_RMS_THRESHOLD) {
              if (loudSince === null) {
                loudSince = performance.now();
              } else if (performance.now() - loudSince > BARGE_HOLD_MS) {
                src.disconnect();
                stopBargeMonitor();
                onInterrupt();
                return;
              }
            } else {
              loudSince = null;
            }
          }
          bargeRafRef.current = requestAnimationFrame(check);
        };
        bargeRafRef.current = requestAnimationFrame(check);
      } catch {
        // Mic unavailable/busy — tap-to-interrupt on the Orb still works cleanly
      }
    },
    [ensureAudioContext, stopBargeMonitor],
  );

  const speakWithGemini = useCallback(
    async (text: string, onBargeIn?: () => void): Promise<void> => {
      stopPlayback();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setPhase('speaking');
      setCaption(text);

      try {
        const res = await fetch('/api/voice/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            text,
            voice: voiceRef.current,
            persona: personaRef.current,
          }),
        });
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);

        const arrayBuffer = await res.arrayBuffer();
        if (ctrl.signal.aborted) return;

        const ctx = await ensureAudioContext();
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
        if (ctrl.signal.aborted) return;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        sourceNodeRef.current = source;

        const buf = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (sourceNodeRef.current !== source) return;
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i]! - 128) / 128;
            sum += v * v;
          }
          setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4.5));
          rafRef.current = requestAnimationFrame(tick);
        };

        if (onBargeIn && sessionActiveRef.current) {
          void startBargeMonitor(onBargeIn);
        }

        await new Promise<void>((resolve) => {
          source.onended = () => {
            if (sourceNodeRef.current === source) sourceNodeRef.current = null;
            stopBargeMonitor();
            cancelAnimationFrame(rafRef.current);
            setLevel(0);
            resolve();
          };
          source.start(0);
          rafRef.current = requestAnimationFrame(tick);
        });
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        console.warn('Gemini TTS unavailable, using browser fallback:', err);

        if (onBargeIn && sessionActiveRef.current) {
          void startBargeMonitor(onBargeIn);
        }

        await new Promise<void>((resolve) => {
          if (!('speechSynthesis' in window)) {
            stopBargeMonitor();
            return resolve();
          }
          const u = new SpeechSynthesisUtterance(text);
          u.onend = () => {
            stopBargeMonitor();
            resolve();
          };
          u.onerror = () => {
            stopBargeMonitor();
            resolve();
          };
          window.speechSynthesis.speak(u);
        });
      }
    },
    [ensureAudioContext, startBargeMonitor, stopBargeMonitor, stopPlayback],
  );

  const startListening = useCallback(
    (maxWindowSec = 0) => {
      stopPlayback();
      stopMic();
      clearFollowUp();
      if (!sessionActiveRef.current) return;

      const Ctor = getSpeechCtor();
      if (!Ctor) {
        setCaption('Browser speech recognition unavailable (use Chrome/Edge/Safari).');
        setPhase('idle');
        return;
      }

      if (maxWindowSec > 0) {
        setFollowUpLeft(maxWindowSec);
        followUpTimerRef.current = setInterval(() => {
          setFollowUpLeft((prev) => {
            if (prev <= 1) {
              clearFollowUp();
              stopMic();
              setPhase('idle');
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
      }

      let finalTranscript = '';
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-CA';

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (!item) continue;
          if (item.isFinal) finalTranscript += item[0].transcript;
          else interim += item[0].transcript;
        }
        const live = `${finalTranscript} ${interim}`.trim();
        if (live) {
          setCaption(live);
          setLevel(0.45);
        }
      };

      rec.onerror = () => {
        clearFollowUp();
        setLevel(0);
        setPhase('idle');
      };

      rec.onend = async () => {
        recRef.current = null;
        setLevel(0);
        const text = finalTranscript.trim();
        if (!sessionActiveRef.current) return;
        if (text.length < 2) {
          setPhase('idle');
          return;
        }

        clearFollowUp();
        setPhase('thinking');
        try {
          const reply = await onUtteranceRef.current(text);
          if (!sessionActiveRef.current) return;

          let interrupted = false;
          await speakWithGemini(reply.spokenReply, () => {
            interrupted = true;
            stopPlayback();
            startListening(0);
          });

          if (interrupted) return;
          // Auto-return smoothly back to Chat so user immediately sees cards, tiles & route!
          if (sessionActiveRef.current) {
            sessionActiveRef.current = false;
            clearFollowUp();
            stopMic();
            setPhase('idle');
            setOpen(false);
          } else {
            setPhase('idle');
          }
        } catch {
          setPhase('idle');
        }
      };

      recRef.current = rec;
      setPhase('listening');
      setCaption(maxWindowSec > 0 ? 'Listening for follow-up…' : 'Listening…');
      rec.start();
    },
    [clearFollowUp, speakWithGemini, stopMic, stopPlayback],
  );

  const openVoice = useCallback(() => {
    void ensureAudioContext();
    sessionActiveRef.current = true;
    setOpen(true);
    setMuted(false);
    startListening(0);
  }, [ensureAudioContext, startListening]);

  const closeVoice = useCallback(() => {
    sessionActiveRef.current = false;
    clearFollowUp();
    stopPlayback();
    stopMic();
    setPhase('idle');
    setOpen(false);
  }, [clearFollowUp, stopMic, stopPlayback]);

  const handleOrbTap = useCallback(() => {
    void ensureAudioContext();
    if (phase === 'speaking') {
      stopPlayback();
      startListening(0);
    } else if (phase === 'listening') {
      recRef.current?.stop();
    } else if (phase === 'idle') {
      startListening(0);
    }
  }, [ensureAudioContext, phase, startListening, stopPlayback]);

  const toggleMute = useCallback(() => {
    if (!muted) {
      stopMic();
      stopPlayback();
      clearFollowUp();
      setMuted(true);
      setPhase('idle');
    } else {
      setMuted(false);
      startListening(0);
    }
  }, [clearFollowUp, muted, startListening, stopMic, stopPlayback]);

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      clearFollowUp();
      stopPlayback();
      stopMic();
    };
  }, [clearFollowUp, stopMic, stopPlayback]);

  return {
    open,
    phase,
    level,
    caption,
    voice,
    persona,
    followUpLeft,
    muted,
    setVoice,
    setPersona,
    openVoice,
    closeVoice,
    handleOrbTap,
    toggleMute,
    speakWithGemini,
    stopPlayback,
  };
}
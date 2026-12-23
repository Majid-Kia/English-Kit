import { useEffect, useRef, useState } from 'react';
import { useUI } from '../state/ui';

/** Browser speech synthesis, with honest fallbacks. Nothing is recorded or stored. */

export function speechSupported(): boolean {
  return (
    !useUI.getState().flags.noSpeech &&
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/** Voices often load late (or only after `voiceschanged`): wait, but never forever. */
export function loadVoices(timeoutMs = 3500): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (!speechSupported()) return resolve([]);
    const synth = window.speechSynthesis;
    const first = synth.getVoices();
    if (first.length) return resolve(first);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(poll);
      clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    const poll = setInterval(() => {
      if (synth.getVoices().length) finish();
    }, 250);
    const timer = setTimeout(finish, timeoutMs);
    synth.addEventListener?.('voiceschanged', finish);
  });
}

export function englishVoices(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
}

function voiceScore(v: SpeechSynthesisVoice): number {
  let s = 0;
  if (/^en[-_]US/i.test(v.lang)) s += 4;
  else if (/^en[-_]GB/i.test(v.lang)) s += 3;
  if (/natural|neural|online/i.test(v.name)) s += 3;
  if (/google|samantha|aria|jenny|libby|sonia/i.test(v.name)) s += 2;
  if (v.default) s += 1;
  return s;
}

/** Prefer the learner's chosen voice, otherwise the best English voice on the device. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], preferredURI: string | null): SpeechSynthesisVoice | null {
  const en = englishVoices(voices);
  const chosen = preferredURI ? en.find((v) => v.voiceURI === preferredURI) : undefined;
  if (chosen) return chosen;
  return [...en].sort((a, b) => voiceScore(b) - voiceScore(a))[0] ?? null;
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export type SpeechStatus = 'checking' | 'ready' | 'no-voice' | 'unsupported';

export interface SpeechApi {
  status: SpeechStatus;
  voices: SpeechSynthesisVoice[];
  voice: SpeechSynthesisVoice | null;
  playing: boolean;
  /** Set when the engine reported an error or never started. */
  failed: boolean;
  /** Speak the text sentence by sentence (avoids engines that cut long utterances). */
  speak: (text: string, rate: number, onEnd?: () => void) => void;
  stop: () => void;
}

export function useSpeech(preferredURI: string | null): SpeechApi {
  const noSpeech = useUI((s) => s.flags.noSpeech);
  const [status, setStatus] = useState<SpeechStatus>('checking');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = useRef(0);
  const keep = useRef<SpeechSynthesisUtterance[]>([]);

  useEffect(() => {
    let alive = true;
    if (!speechSupported()) {
      setStatus('unsupported');
      setVoices([]);
      return;
    }
    setStatus('checking');
    void loadVoices().then((v) => {
      if (!alive) return;
      const en = englishVoices(v);
      setVoices(en);
      setStatus(en.length ? 'ready' : 'no-voice');
    });
    return () => {
      alive = false;
    };
  }, [noSpeech]);

  useEffect(
    () => () => {
      run.current++;
      if (speechSupported()) window.speechSynthesis.cancel();
    },
    [],
  );

  const voice = pickVoice(voices, preferredURI);

  const stop = () => {
    run.current++;
    keep.current = [];
    if (speechSupported()) window.speechSynthesis.cancel();
    setPlaying(false);
  };

  const speak = (text: string, rate: number, onEnd?: () => void) => {
    if (!speechSupported()) {
      setFailed(true);
      return;
    }
    const synth = window.speechSynthesis;
    const id = ++run.current;
    synth.cancel();
    const parts = splitSentences(text);
    if (parts.length === 0) return;
    setFailed(false);
    setPlaying(true);
    let started = false;
    const t0 = Date.now();
    // An engine with no audio output can report "end" at once without ever starting.
    const minPlausibleMs = Math.min(1500, text.length * 10);
    keep.current = parts.map((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = voice?.lang ?? 'en-US';
      if (voice) u.voice = voice;
      u.rate = rate;
      u.onstart = () => {
        started = true;
      };
      u.onerror = (e) => {
        if (run.current !== id) return;
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        setFailed(true);
        setPlaying(false);
      };
      if (i === parts.length - 1) {
        u.onend = () => {
          if (run.current !== id) return;
          setPlaying(false);
          if (!started || Date.now() - t0 < minPlausibleMs) {
            setFailed(true);
            return;
          }
          onEnd?.();
        };
      }
      return u;
    });
    for (const u of keep.current) synth.speak(u);
    // Some engines accept the request and stay silent: surface that instead of waiting forever.
    setTimeout(() => {
      if (run.current === id && !started && !synth.speaking) {
        setFailed(true);
        setPlaying(false);
      }
    }, 4000);
  };

  return { status, voices, voice, playing, failed, speak, stop };
}

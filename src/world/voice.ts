import type { VoiceKey } from "./types";

/**
 * Speaks a character line. Tries real ElevenLabs voices via /api/voice, and falls back
 * to the browser's built-in speech synthesis. One line plays at a time.
 * Safe to import from server-rendered modules: window is only touched inside functions.
 */

export type VoiceMode = "real" | "browser" | "unknown";

/** Browser fallback tuning. `prefer` is matched (case-insensitive substring) against system voice names, in order. */
const BROWSER: Record<VoiceKey, { pitch: number; rate: number; prefer: string[] }> = {
  rick: { pitch: 0.7, rate: 1.1, prefer: ["Ralph", "Fred", "Google US English", "Alex", "David"] },
  kevin: { pitch: 0.9, rate: 0.85, prefer: ["Tom", "Aaron", "Alex", "Google US English", "Mark"] },
  deb: { pitch: 1.0, rate: 1.0, prefer: ["Samantha", "Allison", "Ava", "Google US English", "Zira"] },
  commish: { pitch: 0.8, rate: 0.9, prefer: ["Daniel", "Arthur", "Google UK English Male", "George"] },
  owner: { pitch: 0.5, rate: 0.75, prefer: ["Grandpa", "Albert", "Fred", "Ralph", "David"] },
  bartender: { pitch: 0.55, rate: 0.95, prefer: ["Bruce", "Ralph", "Fred", "Google UK English Male"] },
  fan: { pitch: 1.2, rate: 1.25, prefer: ["Junior", "Alex", "Google US English", "Mark"] },
  coach: { pitch: 0.75, rate: 1.2, prefer: ["Fred", "Ralph", "Alex", "David"] },
  gm: { pitch: 1.0, rate: 1.0, prefer: ["Alex", "Aaron", "Google US English", "David"] },
  player: { pitch: 1.1, rate: 1.1, prefer: ["Evan", "Tom", "Alex", "Google US English"] },
  reporter: { pitch: 1.05, rate: 1.05, prefer: ["Karen", "Moira", "Google UK English Female", "Susan"] },
  janitor: { pitch: 0.85, rate: 0.9, prefer: ["Lee", "Gordon", "Google UK English Male", "Fred"] },
};

const audioCache = new Map<string, string>(); // voice|text -> object URL
let serverDisabled = false; // set after a 501: no key configured, stop asking this session
let mode: VoiceMode = "unknown";

let generation = 0; // bumped by every speak/stop; stale playbacks check it and bail
let currentAudio: HTMLAudioElement | null = null;
let currentAbort: AbortController | null = null;
let finishCurrent: (() => void) | null = null;

export function voiceMode(): VoiceMode {
  return mode;
}

export function stopSpeaking(): void {
  generation++;
  currentAbort?.abort();
  currentAbort = null;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.removeAttribute("src");
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  // Resolve whatever promise the interrupted line returned, so callers awaiting it move on.
  const done = finishCurrent;
  finishCurrent = null;
  done?.();
}

/** Resolves when the line finishes, is interrupted by another line, or fails silently. */
export function speak(text: string, voice: VoiceKey): Promise<void> {
  stopSpeaking();
  const line = text.trim();
  if (!line || typeof window === "undefined") return Promise.resolve();
  const gen = generation;

  return new Promise<void>((resolve) => {
    finishCurrent = resolve;
    const finish = () => {
      if (generation !== gen) return;
      finishCurrent = null;
      resolve();
    };
    void run(line, voice, gen, finish);
  });
}

async function run(text: string, voice: VoiceKey, gen: number, finish: () => void): Promise<void> {
  const url = await fetchAudio(text, voice, gen);
  if (generation !== gen) return;
  if (url && (await playAudio(url, gen))) {
    mode = "real";
    finish();
    return;
  }
  if (generation !== gen) return;
  mode = "browser";
  await speakBrowser(text, voice, gen);
  finish();
}

async function fetchAudio(text: string, voice: VoiceKey, gen: number): Promise<string | null> {
  const key = `${voice}|${text}`;
  const cached = audioCache.get(key);
  if (cached) return cached;
  if (serverDisabled) return null;

  const abort = new AbortController();
  currentAbort = abort;
  try {
    const res = await fetch("/api/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice }),
      signal: abort.signal,
    });
    if (res.status === 501) {
      serverDisabled = true;
      return null;
    }
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.size) return null;
    const url = URL.createObjectURL(blob);
    audioCache.set(key, url); // keep even if this line was interrupted; it may be replayed
    return url;
  } catch {
    return null;
  } finally {
    if (currentAbort === abort && generation === gen) currentAbort = null;
  }
}

/** Plays an object URL. Resolves true when it played to the end (or was interrupted), false on error. */
function playAudio(url: string, gen: number): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    currentAudio = audio;
    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
      if (currentAudio === audio) currentAudio = null;
    };
    audio.onended = () => {
      cleanup();
      resolve(true);
    };
    audio.onerror = () => {
      cleanup();
      resolve(generation !== gen); // interrupted counts as handled, not as a failure
    };
    audio.play().catch(() => {
      // Autoplay blocked or decode failure: let the caller try browser speech instead.
      cleanup();
      resolve(generation !== gen);
    });
  });
}

let voicesReady: Promise<SpeechSynthesisVoice[]> | null = null;

function systemVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  // Chrome loads the voice list asynchronously; wait briefly for it.
  voicesReady ??= new Promise((resolve) => {
    const done = () => {
      synth.removeEventListener("voiceschanged", done);
      resolve(synth.getVoices());
    };
    synth.addEventListener("voiceschanged", done);
    setTimeout(done, 1000);
  });
  return voicesReady;
}

function pickVoice(all: SpeechSynthesisVoice[], prefer: string[]): SpeechSynthesisVoice | undefined {
  const english = all.filter((v) => v.lang.toLowerCase().startsWith("en"));
  for (const name of prefer) {
    const hit = english.find((v) => v.name.toLowerCase().includes(name.toLowerCase()));
    if (hit) return hit;
  }
  return english.find((v) => v.default) ?? english[0];
}

async function speakBrowser(text: string, voice: VoiceKey, gen: number): Promise<void> {
  if (!("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  const cfg = BROWSER[voice];
  const voices = await systemVoices();
  if (generation !== gen) return;

  // Lower-case so engines don't spell out ALL-CAPS shouting letter by letter.
  const utter = new SpeechSynthesisUtterance(text.toLowerCase());
  const chosen = pickVoice(voices, cfg.prefer);
  if (chosen) utter.voice = chosen;
  utter.lang = chosen?.lang ?? "en-US";
  utter.pitch = cfg.pitch;
  utter.rate = cfg.rate;

  await new Promise<void>((resolve) => {
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    synth.cancel();
    synth.speak(utter);
  });
}

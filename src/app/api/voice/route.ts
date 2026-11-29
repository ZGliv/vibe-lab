import type { VoiceKey } from "@/world/types";

/**
 * POST /api/voice  { text: string, voice: VoiceKey }  ->  audio/mpeg
 *
 * Proxies ElevenLabs text-to-speech so the API key never reaches the browser.
 * Responses:
 *   200 audio/mpeg      generated speech
 *   400 { error }       bad JSON, empty/too-long text, unknown voice
 *   403 { error }       not a same-origin request
 *   429 { error }       per-IP rate limit hit
 *   501 { error }       ELEVENLABS_API_KEY not configured (client falls back to browser speech)
 *   502 { error }       ElevenLabs failed (bad key, quota, voice not available on plan, ...)
 */

const MAX_CHARS = 300;

// eleven_flash_v2_5: ElevenLabs' recommended fast (~100ms) and cheapest model.
const MODEL_ID = "eleven_flash_v2_5";
// 64kbps mono MP3 is plenty for short cartoon lines and halves the download size.
const OUTPUT_FORMAT = "mp3_44100_64";

type VoiceSpec = {
  /** Default voice ID: ElevenLabs "Infinity" voices (see note below). */
  id: string;
  stability: number;
  similarity: number;
  style: number;
  speed: number;
};

/*
 * Voice IDs come from ElevenLabs' official replacement table:
 * https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices
 * The old "Default"/premade voices expire on 2026-12-31 and are not offered to accounts
 * created after March 2026, so we use their "Infinity" replacements instead. The names
 * below are ElevenLabs' own labels; the character fit is our pick and should be checked
 * by ear. Override any of them with ELEVENLABS_VOICE_<KEY>, e.g. ELEVENLABS_VOICE_RICK.
 *
 * Lower stability = more emotional range; style exaggerates delivery; speed 1 = normal.
 */
const VOICES: Record<VoiceKey, VoiceSpec> = {
  // Wyatt - Seasoned Mentor (replaces Bill, older American man). Loud, gruff, unhinged.
  rick: { id: "FrS6cKLB1wg4WYgPa9GW", stability: 0.3, similarity: 0.75, style: 0.6, speed: 1.05 },
  // Warren - Effortless and Cool (replaces Will). Flat and tired: very stable, slow.
  kevin: { id: "7QN34D2r3hCNwbOYIeK0", stability: 0.85, similarity: 0.75, style: 0, speed: 0.9 },
  // Elara - Crisp Pro Narrator (replaces Laura). Dry, confident.
  deb: { id: "WQP7cQUF5aAS6Axh5yaa", stability: 0.65, similarity: 0.75, style: 0.25, speed: 1 },
  // Eldrin - Crisp British Baritone (replaces George). Pompous.
  commish: { id: "6WwXjDDEMyNmFG95zycZ", stability: 0.45, similarity: 0.8, style: 0.5, speed: 0.95 },
  // Callum - Husky Trickster. Raspy; slowed down to read as very old.
  owner: { id: "fs2OqxduwXgp9foh2xjK", stability: 0.4, similarity: 0.75, style: 0.4, speed: 0.8 },
  // Sawyer - Midnight Storyteller (replaces Brian, deep). Deep and gruff.
  bartender: { id: "8dEUmyPMdDdK91vboYih", stability: 0.55, similarity: 0.8, style: 0.3, speed: 0.95 },
  // Kaelen - Amateur Warrior (replaces Harry). Rowdy, excitable.
  fan: { id: "10NkTYmU7tSz3Kkl3Lex", stability: 0.25, similarity: 0.7, style: 0.7, speed: 1.15 },
  // Darian - Warm Grounded Storyteller (replaces Roger). Pushed hard to bark.
  coach: { id: "gOupLcAkjEnguROwi4oS", stability: 0.3, similarity: 0.75, style: 0.65, speed: 1.1 },
  // Caleb - Trusted Guide (replaces Chris).
  gm: { id: "AaOhDHYJ1XLZk74lXhdE", stability: 0.6, similarity: 0.75, style: 0.2, speed: 1 },
  // Lawrence - Bright and Informative (replaces Liam, young man).
  player: { id: "ktkP7Nsj67dw2zcplQYt", stability: 0.5, similarity: 0.75, style: 0.3, speed: 1.05 },
  // Finley - Articulate Anchor (replaces Daniel, broadcaster).
  reporter: { id: "fnYMz3F5gMEDGMWcH1ex", stability: 0.6, similarity: 0.8, style: 0.3, speed: 1.05 },
  // Baxter - Dry Calm Aussie (replaces Charlie).
  janitor: { id: "jSuBIjxMKhqIfb0wCK1F", stability: 0.7, similarity: 0.75, style: 0.15, speed: 0.95 },
};

function isVoiceKey(v: unknown): v is VoiceKey {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(VOICES, v);
}

function voiceId(key: VoiceKey): string {
  const override = process.env[`ELEVENLABS_VOICE_${key.toUpperCase()}`]?.trim();
  return override || VOICES[key].id;
}

function json(status: number, error: string, extra?: HeadersInit): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

/* ---------- same-origin check ---------- */

function sameOrigin(req: Request): boolean {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  const source = req.headers.get("origin") ?? req.headers.get("referer");
  if (!source) return false;
  try {
    return new URL(source).host === host;
  } catch {
    return false;
  }
}

/* ---------- rate limit ---------- */

// Best effort only: each serverless instance has its own memory, so on Vercel the real
// ceiling is (limit x number of warm instances). Good enough to stop a runaway loop or a
// casual abuser; use a shared store (e.g. Upstash/KV) if this ever needs to be strict.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
  }
  return false;
}

function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

/* ---------- handler ---------- */

/** Lets the page know whether real voices are configured, without spending anything. */
export async function GET(): Promise<Response> {
  return Response.json({ real: Boolean(process.env.ELEVENLABS_API_KEY) });
}

export async function POST(req: Request): Promise<Response> {
  if (!sameOrigin(req)) return json(403, "Cross-origin requests are not allowed.");

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, "Body must be JSON: { text, voice }.");
  }
  const { text, voice } = (body ?? {}) as { text?: unknown; voice?: unknown };

  if (typeof text !== "string" || !text.trim()) return json(400, "text is required.");
  const line = text.trim();
  if (line.length > MAX_CHARS) return json(400, `text must be ${MAX_CHARS} characters or fewer.`);
  if (!isVoiceKey(voice)) return json(400, "Unknown voice.");

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return json(501, "Real voices are not configured.");

  if (rateLimited(clientIp(req))) {
    return json(429, "Too many voice requests. Slow down.", { "Retry-After": "60" });
  }

  const spec = VOICES[voice];
  let upstream: Response;
  try {
    upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId(voice))}?output_format=${OUTPUT_FORMAT}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: line,
          model_id: MODEL_ID,
          voice_settings: {
            stability: spec.stability,
            similarity_boost: spec.similarity,
            style: spec.style,
            speed: spec.speed,
            use_speaker_boost: true,
          },
        }),
        signal: req.signal,
      },
    );
  } catch {
    return json(502, "Could not reach the voice service.");
  }

  if (!upstream.ok || !upstream.body) {
    // Log status and ElevenLabs' error text for debugging; never the key or request headers.
    const detail = await upstream.text().catch(() => "");
    console.error(`[api/voice] ElevenLabs ${upstream.status} for voice "${voice}": ${detail.slice(0, 300)}`);
    return json(502, "The voice service failed.");
  }

  // Stream the MP3 straight through. Note: browsers do not reuse cached POST responses, so
  // the real de-duplication is the client-side Map in src/world/voice.ts; these headers just
  // mark the audio as private and stable for any layer that does honor them.
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, max-age=86400, immutable",
    },
  });
}

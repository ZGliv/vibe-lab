import { cacheLife } from "next/cache";
import sharp from "sharp";

/**
 * GET /api/head?id=<sleeper player id>  ->  image/png
 *
 * Turns a Sleeper headshot (head and shoulders) into a cartoon bobblehead: background removed,
 * shoulders and jersey cut away, a painted neck, cel-shaded colours and an ink outline.
 *
 * Output contract (Character.tsx relies on it):
 *   - every source pixel becomes SCALE output pixels, for every player, so heads share one size;
 *   - the image is horizontally centred on the neck, and the bottom edge is the bottom of the neck.
 * Responses: 200 PNG (X-Head-Width / X-Head-Height headers), 400 bad id, 404 no photo or processing failed.
 */

const SCALE = 1.5;
const INK: [number, number, number] = [0x0f, 0x17, 0x2a];
/** Outline thickness in output px (about the art's line weight once drawn on the body). */
const OUTLINE = 5;
/** Chin to bottom of the neck, in source pixels. */
const NECK = 25;

type Head = { png: Uint8Array; width: number; height: number };

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^\d{1,8}$/.test(id)) {
    return Response.json({ error: "id must be a numeric Sleeper player id" }, { status: 400 });
  }
  let head: Head;
  try {
    head = await renderHead(id);
  } catch {
    return new Response("no head", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
  }
  return new Response(head.png as BodyInit, {
    headers: {
      "Content-Type": "image/png",
      // Browsers keep it a week, the CDN a year: headshots change about once a season.
      "Cache-Control": "public, max-age=604800, s-maxage=31536000, stale-while-revalidate=31536000",
      "X-Head-Width": String(head.width),
      "X-Head-Height": String(head.height),
    },
  });
}

/** Cached per id, so each head is fetched and processed once. Failures throw and are not cached. */
async function renderHead(id: string): Promise<Head> {
  "use cache";
  cacheLife("max");
  const res = await fetch(`https://sleepercdn.com/content/nfl/players/thumb/${id}.jpg`);
  if (!res.ok) throw new Error(`headshot ${res.status}`);
  return cutOut(Buffer.from(await res.arrayBuffer()));
}

async function cutOut(src: Buffer): Promise<Head> {
  const meta = await sharp(src).metadata();
  if (!meta.width || !meta.height) throw new Error("bad image");
  // Sleeper serves 350px and 250px wide versions of the same framing: normalise to one scale.
  const W = Math.round(350 * SCALE);
  const H = Math.round((meta.height * W) / meta.width);
  const N = W * H;
  const up = () => sharp(src).resize(W, H, { kernel: "lanczos3" });
  const rgba = await up().ensureAlpha().raw().toBuffer();

  // 1. Matte. Sleeper's "thumb .jpg" files are really PNGs with the background already removed,
  //    and that professional matte beats anything we can do, so use it when it is there.
  //    Otherwise (an opaque photo on white), cut the background out ourselves.
  let clear = 0;
  for (let i = 0; i < N; i++) if (rgba[i * 4 + 3] < 16) clear++;
  const matted = clear > N * 0.1;
  const alpha = new Float32Array(N);
  let flat: [number, number, number] = INK;
  if (matted) {
    for (let i = 0; i < N; i++) alpha[i] = rgba[i * 4 + 3] / 255;
  } else {
    flat = whiteMatte(rgba, W, H, alpha);
  }

  // 2. Colours: flattened onto `flat` (so edge pixels can be un-blended later), smoothed with a
  // median filter and given more saturation and contrast for a flat, cel-shaded feel.
  const toon = await up()
    .flatten({ background: { r: flat[0], g: flat[1], b: flat[2] } })
    .median(5)
    .modulate({ saturation: 1.2, brightness: 1.03 })
    .linear(1.07, -6)
    .raw()
    .toBuffer();
  const [br, bg, bb] = flat;

  // 3. Find the neck: the narrowest row of the silhouette below the face, above the shoulders.
  const solid = (i: number) => alpha[i] > 0.5;
  const rowL = new Int32Array(H).fill(-1);
  const rowR = new Int32Array(H).fill(-1);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) if (solid(y * W + x)) { rowL[y] = x; break; }
    for (let x = W - 1; x >= 0; x--) if (solid(y * W + x)) { rowR[y] = x; break; }
  }
  let top = 0;
  while (top < H && (rowL[top] < 0 || rowR[top] - rowL[top] < 8 * SCALE)) top++;
  if (top >= H * 0.6) throw new Error("no head found");
  let neckY = -1, neckW = Infinity;
  for (let y = Math.round(top + 118 * SCALE); y < Math.min(H, top + 190 * SCALE); y++) {
    const w = rowL[y] < 0 ? Infinity : rowR[y] - rowL[y];
    if (w < neckW) { neckW = w; neckY = y; }
  }
  if (neckY < 0) throw new Error("no neck found");
  const neckX = (rowL[neckY] + rowR[neckY]) / 2;

  // 4. Neck. Below the jaw everything is cut back to a neck column (dreads, shoulders and
  //    jersey go). The photo's own neck is used while it is still skin; past a collar, beard or
  //    undershirt the column is continued in the player's skin tone, so every head ends in a
  //    neck of the same length that slots into the body's V-neck.
  const jawY = neckY - 34 * SCALE;
  const half = Math.max(neckW / 2, 30 * SCALE);
  // Skin reference: the middle of the face (nose and cheeks).
  const ref = [0, 0, 0];
  const refToon = [0, 0, 0];
  let refN = 0;
  for (let y = Math.round(top + (neckY - top) * 0.55); y < top + (neckY - top) * 0.7; y++) {
    for (let x = Math.round(neckX - half * 0.4); x < neckX + half * 0.4; x++) {
      const i = y * W + x;
      if (alpha[i] < 0.9) continue;
      for (let c = 0; c < 3; c++) {
        ref[c] += rgba[i * 4 + c];
        refToon[c] += toon[i * 3 + c];
      }
      refN++;
    }
  }
  for (let c = 0; c < 3; c++) {
    ref[c] /= refN || 1;
    refToon[c] /= refN || 1;
  }
  const isSkin = (i: number) => {
    if (!refN) return true;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const s = r + g + b + 1, rs = ref[0] + ref[1] + ref[2] + 1;
    const lum = s / rs;
    const chroma = Math.abs(r / s - ref[0] / rs) + Math.abs(g / s - ref[1] / rs) + Math.abs(b / s - ref[2] / rs);
    return lum > 0.28 && lum < 1.6 && chroma < 0.09 && alpha[i] > 0.5;
  };
  const bottomY = Math.min(H - 1, Math.round(neckY + NECK * SCALE));
  let skinEnd = neckY;
  for (let y = neckY; y <= bottomY; y++) {
    let skin = 0, n = 0;
    for (let x = Math.round(neckX - half * 0.45); x < neckX + half * 0.45; x++) {
      n++;
      if (isSkin(y * W + x)) skin++;
    }
    if (skin < n * 0.5) break;
    skinEnd = y;
  }
  // Neck half-width: the skin's extent on the last skin row, within sane bounds of the jaw.
  let nl = Math.round(neckX), nr = Math.round(neckX);
  const sy = Math.max(neckY, skinEnd - Math.round(2 * SCALE));
  while (nl > 0 && isSkin(sy * W + nl - 1)) nl--;
  while (nr < W - 1 && isSkin(sy * W + nr + 1)) nr++;
  const ownNeck = skinEnd - neckY > 4 * SCALE;
  const nh = Math.min(Math.max(ownNeck ? (nr - nl) / 2 : 0, 28 * SCALE, half * 0.62), half * 0.88);
  // Flat neck colour: the neck's own skin where we saw it, else the face's.
  const neck = [0, 0, 0];
  let neckN = 0;
  if (ownNeck) {
    for (let x = Math.round(neckX - nh); x < neckX + nh; x++) {
      const i = sy * W + x;
      if (!isSkin(i)) continue;
      for (let c = 0; c < 3; c++) neck[c] += toon[i * 3 + c];
      neckN++;
    }
  }
  for (let c = 0; c < 3; c++) neck[c] = neckN ? neck[c] / neckN : refToon[c];
  for (let y = Math.max(0, Math.floor(jawY)); y < H; y++) {
    const t = Math.min(1, (y - jawY) / (neckY - jawY));
    const flare = 1 + 0.14 * Math.max(0, (y - neckY) / (bottomY - neckY));
    const hw = y <= neckY ? half * 1.9 - (half * 1.9 - nh * 1.05) * t * t : nh * flare;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const u = (x - neckX) / hw;
      const side = smooth(1.0, 0.94, Math.abs(u));
      const edge = bottomY - 7 * SCALE * u * u;
      const bottom = smooth(edge, edge - 2.5, y);
      if (y > neckY + 2 * SCALE && side * bottom > 0) {
        // Paint the neck as a flat cel-shaded column: a shadow band under the chin and a
        // darker rim down each side.
        const under = y < neckY + 9 * SCALE ? 0.8 : 1;
        const rim = Math.abs(u) > 0.72 ? 0.86 : 1;
        for (let c = 0; c < 3; c++) toon[i * 3 + c] = neck[c] * under * rim;
        alpha[i] = 1;
      }
      alpha[i] *= side * bottom;
    }
  }

  // 5. Crop to the head, centred on the neck, with room for the outline.
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (alpha[y * W + x] > 0.02) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) throw new Error("empty");
  const halfW = Math.ceil(Math.max(neckX - x0, x1 - neckX)) + OUTLINE + 2;
  const ox = Math.round(neckX) - halfW;
  const oy = y0 - OUTLINE - 2;
  const ow = 2 * halfW + 1;
  const oh = y1 - oy + 1 + OUTLINE + 2;

  // 6. Outline: distance from the solid silhouette, anti-aliased, drawn under the photo.
  const mask = new Uint8Array(ow * oh);
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const sx = x + ox, sy = y + oy;
      if (sx >= 0 && sx < W && sy >= 0 && sy < H && alpha[sy * W + sx] > 0.5) mask[y * ow + x] = 1;
    }
  }
  const dist = distance(mask, ow, oh);

  // 7. Composite: decontaminated colours over ink, light posterize for the cel look.
  const out = Buffer.alloc(ow * oh * 4);
  const LEVELS = 22;
  const q = (v: number) => Math.round((v / 255) * (LEVELS - 1)) * (255 / (LEVELS - 1));
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const sx = x + ox, sy = y + oy;
      const o = (y * ow + x) * 4;
      const inside = sx >= 0 && sx < W && sy >= 0 && sy < H;
      const si = sy * W + sx;
      const a = inside ? alpha[si] : 0;
      const ink = smooth(OUTLINE + 0.7, OUTLINE - 0.7, dist[y * ow + x]);
      const A = a + ink * (1 - a);
      if (A <= 0) continue;
      for (let c = 0; c < 3; c++) {
        // Undo the background blend on edge pixels so no halo is left around hair.
        const bgc = c === 0 ? br : c === 1 ? bg : bb;
        const px = inside ? toon[si * 3 + c] : 0;
        const clean = a > 0.05 ? Math.min(255, Math.max(0, (px - (1 - Math.min(1, a * 1.15)) * bgc) / Math.min(1, a * 1.15))) : 0;
        out[o + c] = Math.round((q(clean) * a + INK[c] * ink * (1 - a)) / A);
      }
      out[o + 3] = Math.round(A * 255);
    }
  }

  const png = await sharp(out, { raw: { width: ow, height: oh, channels: 4 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
  return { png: new Uint8Array(png), width: ow, height: oh };
}

/**
 * Background removal for an opaque photo on a plain light backdrop. Writes the matte into
 * `alpha` and returns the backdrop colour. Flood fills from the border, so only near-white
 * pixels connected to the outside go: teeth, eyes and white jerseys inside the silhouette stay.
 */
function whiteMatte(rgba: Buffer, W: number, H: number, alpha: Float32Array): [number, number, number] {
  const N = W * H;
  // Backdrop colour: the brightest of the four corners (they are not always pure 255).
  const corners = [0, W - 1, (H - 1) * W, N - 1].map((i) => [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]);
  const [br, bg, bb] = corners.sort((a, b) => b[0] + b[1] + b[2] - (a[0] + a[1] + a[2]))[0];
  const diff = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    diff[i] = Math.max(Math.abs(rgba[i * 4] - br), Math.abs(rgba[i * 4 + 1] - bg), Math.abs(rgba[i * 4 + 2] - bb));
  }
  const FILL = 26;
  const out = new Uint8Array(N);
  const stack: number[] = [];
  const seed = (i: number) => {
    if (!out[i] && diff[i] < FILL) {
      out[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % W;
    if (x > 0) seed(i - 1);
    if (x < W - 1) seed(i + 1);
    if (i >= W) seed(i - W);
    if (i < N - W) seed(i + W);
  }
  // Soft edge: pixels within a few px of the backdrop ramp with their distance from its
  // colour, which also feathers wispy hair and beards instead of leaving a white halo.
  const ring = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (out[i]) ring[i] = 1;
  for (let r = 2; r <= 4; r++) {
    for (let i = 0; i < N; i++) {
      if (ring[i]) continue;
      const x = i % W;
      const near = (x > 0 && ring[i - 1] === r - 1) || (x < W - 1 && ring[i + 1] === r - 1) ||
        (i >= W && ring[i - W] === r - 1) || (i < N - W && ring[i + W] === r - 1);
      if (near) ring[i] = r;
    }
  }
  for (let i = 0; i < N; i++) alpha[i] = out[i] ? 0 : ring[i] ? smooth(FILL + 30, 100, diff[i]) : 1;
  return [br, bg, bb];
}

/** Hermite smoothstep from e0 to e1 (either direction). */
function smooth(e0: number, e1: number, v: number) {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Exact Euclidean distance to the nearest set pixel (Felzenszwalb & Huttenlocher). */
function distance(mask: Uint8Array, w: number, h: number) {
  const INF = 1e12;
  const f = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) f[i] = mask[i] ? 0 : INF;
  const n = Math.max(w, h);
  const line = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  const pass = (len: number) => {
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (line[q] + q * q - (line[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (line[q] + q * q - (line[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + line[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) line[y] = f[y * w + x];
    pass(h);
    for (let y = 0; y < h; y++) f[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) line[x] = f[y * w + x];
    pass(w);
    for (let x = 0; x < w; x++) f[y * w + x] = Math.sqrt(d[x]);
  }
  return f;
}

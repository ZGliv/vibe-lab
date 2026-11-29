"use client";

import { useState } from "react";
import type { Actor } from "./engine";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

function Img({ src, logo, name }: { src: string; logo: boolean; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="font-display text-[0.9em] text-zinc-800">{initials(name)}</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      draggable={false}
      onError={() => setFailed(true)}
      className={logo ? "h-full w-full object-contain p-[12%]" : "h-full w-full scale-[1.35] object-cover object-[50%_18%]"}
    />
  );
}

/** Round bobblehead crop of a real Sleeper headshot. */
export default function Face({
  who,
  size = 48,
  bobble = false,
  ring = "ring-white/80",
}: {
  who: Actor;
  size?: number;
  bobble?: boolean;
  ring?: string;
}) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-2 ${ring} shadow-lg shadow-black/50 ${bobble ? "sd-bob" : ""}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      title={who.name}
    >
      {who.headshot ? (
        <Img key={who.headshot} src={who.headshot} logo={who.logo} name={who.name} />
      ) : (
        <span className="font-display text-zinc-800">{initials(who.name)}</span>
      )}
    </div>
  );
}

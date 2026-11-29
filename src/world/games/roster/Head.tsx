"use client";

import { useState } from "react";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** Round crop of a real Sleeper headshot on white. Team logos (defences) are shown whole. */
export default function Head({
  src,
  name,
  logo = false,
  size = 48,
  ring = "ring-white/70",
  className = "",
}: {
  src: string | null;
  name: string;
  logo?: boolean;
  size?: number;
  ring?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const broken = !src || failed === src;
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-2 ${ring} shadow-lg shadow-black/50 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {broken ? (
        <span className="font-display leading-none text-zinc-800">{initials(name)}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          draggable={false}
          loading="lazy"
          onError={() => setFailed(src)}
          className={
            logo
              ? "h-full w-full object-contain p-[14%]"
              : "h-full w-full scale-[1.35] object-cover object-[50%_18%]"
          }
        />
      )}
    </div>
  );
}

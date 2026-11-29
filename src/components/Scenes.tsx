import type { Setting, Who } from "@/data/episode";

const DISPLAY = { fontFamily: "var(--font-bebas), Impact, sans-serif" };

type Look = {
  skin: string;
  suit: string;
  tie?: string;
  hair: string;
  style: "balding" | "part" | "bob";
  glasses?: boolean;
  mustache?: boolean;
  brows: "angry" | "flat" | "up";
  mic?: boolean;
};

const LOOKS: Record<Who, Look> = {
  rick: { skin: "#f0a787", suit: "#1e293b", tie: "#dc2626", hair: "#8b7355", style: "balding", mustache: true, brows: "angry" },
  kevin: { skin: "#f3d9c4", suit: "#64748b", tie: "#1e3a8a", hair: "#292524", style: "part", glasses: true, brows: "flat" },
  deb: { skin: "#e8b796", suit: "#0f766e", hair: "#9a3412", style: "bob", brows: "up", mic: true },
};

export function Person({ who, x, y, scale = 1, speaking }: {
  who: Who; x: number; y: number; scale?: number; speaking: boolean;
}) {
  const k = LOOKS[who];
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className={speaking ? (who === "rick" ? "shout" : "nod") : undefined}>
        {k.style === "bob" && <rect x={-60} y={-222} width={120} height={150} rx={50} fill={k.hair} />}
        <path d="M-96,0 C-96,-74 -54,-98 0,-98 C54,-98 96,-74 96,0 Z" fill={k.suit} />
        <polygon points="-24,-98 0,-52 24,-98" fill="#f8fafc" />
        {k.tie && <polygon points="-7,-90 7,-90 10,-40 0,-26 -10,-40" fill={k.tie} />}
        <rect x={-17} y={-120} width={34} height={30} fill={k.skin} />
        <rect x={-17} y={-120} width={34} height={12} fill="#000" opacity={0.12} />
        <circle cx={-50} cy={-160} r={10} fill={k.skin} />
        <circle cx={50} cy={-160} r={10} fill={k.skin} />
        <rect x={-50} y={-216} width={100} height={110} rx={46} fill={k.skin} />
        {who === "rick" && (
          <>
            <ellipse cx={-30} cy={-146} rx={13} ry={8} fill="#ef4444" opacity={0.35} />
            <ellipse cx={30} cy={-146} rx={13} ry={8} fill="#ef4444" opacity={0.35} />
          </>
        )}

        {k.style === "balding" && (
          <>
            <path d="M-50,-170 C-58,-200 -44,-214 -34,-212 C-42,-198 -42,-182 -44,-166 Z" fill={k.hair} />
            <path d="M50,-170 C58,-200 44,-214 34,-212 C42,-198 42,-182 44,-166 Z" fill={k.hair} />
          </>
        )}
        {k.style === "part" && (
          <path d="M-52,-176 C-54,-226 40,-232 52,-190 C30,-204 -8,-206 -30,-196 C-40,-190 -48,-184 -52,-176 Z" fill={k.hair} />
        )}
        {k.style === "bob" && (
          <path d="M-52,-170 C-56,-228 56,-228 52,-170 C40,-196 6,-204 -22,-200 C-38,-196 -48,-186 -52,-170 Z" fill={k.hair} />
        )}

        {k.brows === "angry" && (
          <g stroke="#3f2d1e" strokeWidth={6} strokeLinecap="round">
            <line x1={-32} y1={-186} x2={-10} y2={-178} />
            <line x1={32} y1={-186} x2={10} y2={-178} />
          </g>
        )}
        {k.brows === "flat" && (
          <g stroke={k.hair} strokeWidth={4} strokeLinecap="round">
            <line x1={-30} y1={-184} x2={-10} y2={-184} />
            <line x1={30} y1={-184} x2={10} y2={-184} />
          </g>
        )}
        {k.brows === "up" && (
          <g stroke={k.hair} strokeWidth={4} strokeLinecap="round" fill="none">
            <path d="M-30,-184 Q-20,-192 -10,-186" />
            <path d="M30,-184 Q20,-192 10,-186" />
          </g>
        )}

        <g className="eyes">
          <circle cx={-20} cy={-166} r={5.5} fill="#111827" />
          <circle cx={20} cy={-166} r={5.5} fill="#111827" />
        </g>
        {who === "kevin" && (
          <g stroke="#a78b7a" strokeWidth={2} fill="none" opacity={0.8}>
            <path d="M-30,-154 Q-20,-149 -10,-154" />
            <path d="M30,-154 Q20,-149 10,-154" />
          </g>
        )}
        {k.glasses && (
          <g stroke="#0f172a" strokeWidth={3.5} fill="#bae6fd" fillOpacity={0.25}>
            <circle cx={-20} cy={-166} r={15} />
            <circle cx={20} cy={-166} r={15} />
            <line x1={-5} y1={-166} x2={5} y2={-166} />
          </g>
        )}

        {k.mustache && (
          <path d="M-26,-138 C-18,-150 -6,-146 0,-142 C6,-146 18,-150 26,-138 C14,-136 6,-134 0,-136 C-6,-134 -14,-136 -26,-138 Z" fill={k.hair} />
        )}
        {speaking ? (
          <ellipse className="talk" cx={0} cy={-126} rx={who === "rick" ? 16 : 11} ry={who === "rick" ? 13 : 8} fill="#3b0d0d" />
        ) : (
          <path d={who === "kevin" ? "M-10,-126 L10,-126" : "M-11,-128 Q0,-121 11,-128"} stroke="#3b0d0d" strokeWidth={3.5} strokeLinecap="round" fill="none" />
        )}

        {k.mic && (
          <g>
            <path d="M70,-60 C84,-70 78,-96 56,-102" stroke={k.suit} strokeWidth={26} strokeLinecap="round" fill="none" />
            <circle cx={54} cy={-104} r={13} fill={k.skin} />
            <rect x={46} y={-128} width={10} height={34} rx={4} fill="#111827" transform="rotate(-18 51 -110)" />
            <rect x={34} y={-126} width={26} height={16} rx={2} fill="#dc2626" transform="rotate(-18 47 -118)" />
            <text x={47} y={-114} fontSize={10} textAnchor="middle" fill="#fff" transform="rotate(-18 47 -118)" style={DISPLAY}>LJR</text>
            <circle cx={38} cy={-136} r={10} fill="#374151" />
          </g>
        )}
      </g>
    </g>
  );
}

function Flame({ x, y, s, delay }: { x: number; y: number; s: number; delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="flame" style={{ animationDelay: `${delay}s` }}>
        <path d="M0,0 C-22,-18 -12,-40 0,-68 C12,-40 22,-18 0,0Z" fill="#f97316" />
        <path d="M0,0 C-12,-12 -6,-26 0,-42 C6,-26 12,-12 0,0Z" fill="#fde047" />
      </g>
    </g>
  );
}

function Booth({ speaker, screen }: { speaker: Who; screen: string }) {
  return (
    <>
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1437" />
          <stop offset="1" stopColor="#1e1b4b" />
        </linearGradient>
        <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="1" stopColor="#94a3b8" />
        </linearGradient>
      </defs>
      <rect width={960} height={540} fill="url(#wall)" />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={i * 120 - 20} y={0} width={4} height={540} fill="#fff" opacity={0.04} />
      ))}
      <polygon points="150,0 330,0 430,540 60,540" fill="#fff" opacity={0.05} />
      <polygon points="630,0 810,0 900,540 530,540" fill="#fff" opacity={0.05} />

      <rect x={300} y={56} width={360} height={190} rx={10} fill="#020617" stroke="#dc2626" strokeWidth={5} />
      <rect x={312} y={68} width={336} height={166} rx={5} fill="#7f1d1d" />
      <rect x={312} y={68} width={336} height={40} fill="#dc2626" />
      <text x={480} y={98} textAnchor="middle" fontSize={30} fill="#fff" letterSpacing={3} style={DISPLAY}>BREAKING</text>
      <text x={480} y={182} textAnchor="middle" fontSize={screen.length > 18 ? 44 : 52} fill="#fff" letterSpacing={1} style={DISPLAY}>{screen}</text>

      <g transform="translate(96 70)">
        <rect width={120} height={44} rx={8} fill="#111827" stroke="#ef4444" strokeWidth={3} />
        <circle className="blink" cx={22} cy={22} r={8} fill="#ef4444" />
        <text x={40} y={31} fontSize={26} fill="#ef4444" letterSpacing={2} style={DISPLAY}>ON AIR</text>
      </g>
      <g transform="translate(744 70)">
        <rect width={120} height={44} rx={8} fill="#111827" stroke="#fbbf24" strokeWidth={3} />
        <text x={60} y={31} textAnchor="middle" fontSize={26} fill="#fbbf24" letterSpacing={2} style={DISPLAY}>WEEK 12</text>
      </g>

      <Person who="rick" x={290} y={440} scale={1.15} speaking={speaker === "rick"} />
      <Person who="kevin" x={670} y={440} scale={1.05} speaking={speaker === "kevin"} />

      <path d="M70,400 L890,400 L930,540 L30,540 Z" fill="url(#desk)" />
      <rect x={70} y={394} width={820} height={12} rx={6} fill="#dc2626" />
      <rect x={330} y={430} width={300} height={70} rx={10} fill="#0b0f1a" />
      <text x={480} y={462} textAnchor="middle" fontSize={22} fill="#ef4444" letterSpacing={3} style={DISPLAY}>THE LITTLE JERUSALEM</text>
      <text x={480} y={490} textAnchor="middle" fontSize={28} fill="#fff" letterSpacing={6} style={DISPLAY}>REPORT</text>
      <g transform="translate(210 384)">
        <rect x={-14} y={0} width={28} height={22} rx={3} fill="#fff" stroke="#94a3b8" />
        <path d="M14,5 q12,6 0,13" fill="none" stroke="#fff" strokeWidth={4} />
      </g>
      <rect x={724} y={388} width={46} height={10} rx={2} fill="#e2e8f0" stroke="#64748b" />
    </>
  );
}

function Stadium({ speaker }: { speaker: Who }) {
  const crowd = Array.from({ length: 150 }, (_, i) => ({
    x: 20 + ((i * 53) % 920),
    y: 150 + ((i * 29) % 110),
    c: ["#f87171", "#fbbf24", "#e5e7eb", "#60a5fa"][i % 4],
  }));
  return (
    <>
      <defs>
        <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#020617" />
          <stop offset="1" stopColor="#7c2d12" />
        </linearGradient>
      </defs>
      <rect width={960} height={540} fill="url(#night)" />
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} className="smoke" style={{ animationDelay: `${i * 0.8}s` }} cx={330 + i * 120} cy={120} r={46} fill="#57534e" />
      ))}
      <path d="M0,130 L960,130 L960,300 L0,300 Z" fill="#292524" />
      <path d="M0,130 L960,130 L960,144 L0,144 Z" fill="#44403c" />
      {crowd.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={7} fill={p.c} opacity={0.85} />
      ))}
      <Flame x={250} y={150} s={1.5} delay={0} />
      <Flame x={400} y={140} s={2.1} delay={0.2} />
      <Flame x={560} y={146} s={1.7} delay={0.1} />
      <Flame x={720} y={150} s={2.3} delay={0.3} />
      <Flame x={860} y={156} s={1.3} delay={0.15} />

      <g transform="translate(610 26)">
        <rect width={320} height={84} rx={8} fill="#0b0f1a" stroke="#fbbf24" strokeWidth={4} />
        <text x={160} y={38} textAnchor="middle" fontSize={30} fill="#fbbf24" letterSpacing={2} style={DISPLAY}>TONY FERNSBY IV</text>
        <text x={160} y={72} textAnchor="middle" fontSize={30} fill="#ef4444" letterSpacing={2} style={DISPLAY}>5-17 · LOST 11 STRAIGHT</text>
      </g>

      <rect x={0} y={300} width={960} height={240} fill="#166534" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={0} y={316 + i * 46} width={960} height={4 + i} fill="#fff" opacity={0.35} />
      ))}
      {[[520, 330, "FIRE THE GM"], [700, 318, "SELL THE TEAM"], [850, 336, "11 IN A ROW"]].map(([x, y, t], i) => (
        <g key={i} transform={`translate(${x} ${y})`} className="bobsign" style={{ animationDelay: `${i * 0.2}s` }}>
          <line x1={0} y1={0} x2={0} y2={70} stroke="#1f2937" strokeWidth={5} />
          <rect x={-70} y={-40} width={140} height={44} rx={3} fill={i === 1 ? "#fde047" : "#fff"} stroke="#1f2937" strokeWidth={3} />
          <text x={0} y={-8} textAnchor="middle" fontSize={26} fill="#b91c1c" style={DISPLAY}>{t}</text>
          <circle cx={0} cy={84} r={16} fill="#f5d0a9" />
          <rect x={-18} y={100} width={36} height={60} rx={12} fill={["#1d4ed8", "#7c3aed", "#be123c"][i]} />
        </g>
      ))}
      <Person who="deb" x={220} y={540} scale={1.5} speaking={speaker === "deb"} />
    </>
  );
}

function Locker({ speaker }: { speaker: Who }) {
  const plates = ["KNIGHT", "HARVEY", "WALLER", "LOCK", "ALLEN"];
  return (
    <>
      <rect width={960} height={540} fill="#1e3a5f" />
      <rect x={0} y={0} width={960} height={60} fill="#172554" />
      <text x={480} y={44} textAnchor="middle" fontSize={34} fill="#93c5fd" letterSpacing={8} style={DISPLAY}>BOWER RANGERS</text>
      {plates.map((p, i) => {
        const x = 30 + i * 150;
        const gone = p === "WALLER";
        return (
          <g key={p} transform={`translate(${x} 80)`}>
            <rect width={136} height={330} rx={4} fill="#a16207" />
            <rect x={8} y={50} width={120} height={272} fill="#1c1917" />
            <path d="M44,74 Q68,58 92,74" fill="none" stroke="#a8a29e" strokeWidth={3} />
            <line x1={68} y1={50} x2={68} y2={62} stroke="#a8a29e" strokeWidth={3} />
            {!gone && (
              <g transform="rotate(-12 68 190)">
                <rect x={26} y={166} width={84} height={46} rx={4} fill="none" stroke="#ef4444" strokeWidth={4} />
                <text x={68} y={202} textAnchor="middle" fontSize={38} fill="#ef4444" letterSpacing={3} style={DISPLAY}>CUT</text>
              </g>
            )}
            {gone && (
              <text x={68} y={200} textAnchor="middle" fontSize={24} fill="#78716c" style={DISPLAY}>STILL WARM</text>
            )}
            <g transform={gone ? "rotate(14 68 26)" : undefined} className={gone ? "wobble" : undefined}>
              <rect x={16} y={10} width={104} height={32} rx={3} fill="#f8fafc" stroke="#0f172a" strokeWidth={2} />
              <text x={68} y={35} textAnchor="middle" fontSize={24} fill="#0f172a" letterSpacing={1} style={DISPLAY}>{p}</text>
            </g>
          </g>
        );
      })}
      <g transform="translate(366 60)">
        <line x1={0} y1={0} x2={-26} y2={360} stroke="#cbd5e1" strokeWidth={7} />
        <line x1={44} y1={0} x2={70} y2={360} stroke="#cbd5e1" strokeWidth={7} />
        {[60, 130, 200, 270, 340].map((y) => (
          <line key={y} x1={-4 - y / 14} y1={y} x2={48 + y / 14} y2={y} stroke="#cbd5e1" strokeWidth={6} />
        ))}
        <g className="nod">
          <circle cx={22} cy={96} r={18} fill="#f5d0a9" />
          <rect x={2} y={114} width={40} height={64} rx={10} fill="#ea580c" />
          <path d="M42,128 L66,104" stroke="#ea580c" strokeWidth={12} strokeLinecap="round" />
          <rect x={62} y={84} width={6} height={26} rx={2} fill="#facc15" transform="rotate(30 65 97)" />
        </g>
      </g>
      <g transform="translate(446 96)">
        <rect width={130} height={40} rx={6} fill="#dc2626" />
        <text x={65} y={30} textAnchor="middle" fontSize={26} fill="#fff" letterSpacing={1} style={DISPLAY}>HERE 15 MIN</text>
      </g>
      <rect x={0} y={410} width={960} height={130} fill="#334155" />
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} x1={i * 120} y1={410} x2={i * 150 - 120} y2={540} stroke="#1e293b" strokeWidth={2} />
      ))}
      <rect x={60} y={440} width={520} height={22} rx={4} fill="#92400e" />
      <rect x={90} y={462} width={14} height={50} fill="#451a03" />
      <rect x={530} y={462} width={14} height={50} fill="#451a03" />
      <Person who="deb" x={760} y={540} scale={1.5} speaking={speaker === "deb"} />
    </>
  );
}

function Practice({ speaker }: { speaker: Who }) {
  return (
    <>
      <defs>
        <linearGradient id="day" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#bae6fd" />
        </linearGradient>
      </defs>
      <rect width={960} height={540} fill="url(#day)" />
      <circle cx={830} cy={80} r={44} fill="#fde047" />
      <ellipse cx={200} cy={90} rx={90} ry={26} fill="#fff" opacity={0.9} />
      <ellipse cx={560} cy={60} rx={70} ry={20} fill="#fff" opacity={0.8} />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`translate(${30 + i * 82} 228)`}>
          <rect x={-5} y={0} width={10} height={32} fill="#7c4a21" />
          <circle cx={0} cy={-14} r={34} fill={i % 2 ? "#15803d" : "#16a34a"} />
        </g>
      ))}
      <rect x={0} y={250} width={960} height={290} fill="#22c55e" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={0} y={262 + i * 44} width={960} height={3 + i} fill="#fff" opacity={0.55} />
      ))}
      <g transform="translate(600 150)">
        <rect x={0} y={0} width={330} height={62} rx={6} fill="#0b0f1a" stroke="#6366f1" strokeWidth={4} />
        <text x={165} y={30} textAnchor="middle" fontSize={24} fill="#a5b4fc" letterSpacing={2} style={DISPLAY}>ZGLIV TRAINING FACILITY</text>
        <text x={165} y={54} textAnchor="middle" fontSize={20} fill="#ef4444" letterSpacing={2} style={DISPLAY}>NOW HIRING: ANYONE</text>
      </g>
      {[[480, 330], [600, 372], [720, 414], [840, 456]].map(([x, y], i) => (
        <polygon key={i} points={`${x - 12},${y} ${x + 12},${y} ${x},${y - 28}`} fill="#f97316" stroke="#9a3412" strokeWidth={2} />
      ))}
      {[[0, 300, "#6366f1"], [1, 350, "#6366f1"], [2, 400, "#6366f1"]].map(([i, y, c]) => (
        <g key={i} className={i === 1 ? "runback" : "run"} style={{ animationDelay: `${Number(i) * 0.5}s` }}>
          <g transform={`translate(${440 + Number(i) * 40} ${y})`}>
            <g className="bob">
              <circle cx={0} cy={-52} r={15} fill="#e2e8f0" stroke="#0f172a" strokeWidth={2} />
              <rect x={-17} y={-38} width={34} height={44} rx={10} fill={String(c)} />
              <text x={0} y={-8} textAnchor="middle" fontSize={20} fill="#fff" style={DISPLAY}>{["?", "??", "?!"][Number(i)]}</text>
              <rect x={-14} y={6} width={10} height={22} rx={4} fill="#f8fafc" />
              <rect x={4} y={6} width={10} height={22} rx={4} fill="#f8fafc" />
            </g>
          </g>
        </g>
      ))}
      <Person who="deb" x={210} y={540} scale={1.5} speaking={speaker === "deb"} />
    </>
  );
}

export function Scene({ setting, speaker, screen }: {
  setting: Setting; speaker: Who; screen: string;
}) {
  return (
    <svg viewBox="0 0 960 540" className="block h-full w-full" role="img" aria-label={`Broadcast scene: ${setting}`}>
      {setting === "booth" && <Booth speaker={speaker} screen={screen} />}
      {setting === "stadium" && <Stadium speaker={speaker} />}
      {setting === "locker" && <Locker speaker={speaker} />}
      {setting === "practice" && <Practice speaker={speaker} />}
    </svg>
  );
}

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { TimeOfDay } from "@/lib/today";
import { cn } from "@/lib/utils";

/**
 * 村（ホーム）の景色。キャンプ場の空・山・森・焚き火を SVG で描き、CSS のアニメーションで動かす。
 * 時間帯で空の色が変わり、所属ギルドは焚き火を囲むテントとして並ぶ。
 * 動きは globals.css の .vs-* クラス（視差効果を減らす設定では止まる）。
 */

type Palette = {
  skyTop: string;
  skyBottom: string;
  far: string;
  near: string;
  trees: string;
  ground: string;
  clearing: string;
  glow: number;
  dark: boolean;
};

const PALETTES: Record<TimeOfDay, Palette> = {
  morning: {
    skyTop: "#b9d6dd",
    skyBottom: "#f4dcc0",
    far: "#a9bdb2",
    near: "#7c9886",
    trees: "#3f5f4c",
    ground: "#b6c294",
    clearing: "#c7cfa4",
    glow: 0.25,
    dark: false,
  },
  day: {
    skyTop: "#94c3d8",
    skyBottom: "#e4eff0",
    far: "#a2bab0",
    near: "#678a76",
    trees: "#2f4a3a",
    ground: "#a8b886",
    clearing: "#bcc79a",
    glow: 0.18,
    dark: false,
  },
  evening: {
    skyTop: "#47587a",
    skyBottom: "#efb987",
    far: "#86737e",
    near: "#544f5c",
    trees: "#2b3238",
    ground: "#5d5848",
    clearing: "#6b6450",
    glow: 0.45,
    dark: true,
  },
  night: {
    skyTop: "#0e1828",
    skyBottom: "#2a3c55",
    far: "#2a3b4e",
    near: "#1e2d3b",
    trees: "#121d26",
    ground: "#1c282a",
    clearing: "#243234",
    glow: 0.6,
    dark: true,
  },
};

const GREETING: Record<TimeOfDay, { hello: string; line: string }> = {
  morning: { hello: "おはようございます", line: "朝の焚き火で、コーヒーでもどうぞ。" },
  day: { hello: "こんにちは", line: "焚き火のそばで、次のキャンプの相談をしよう。" },
  evening: { hello: "こんばんは", line: "夕焼けの村へ、おかえりなさい。" },
  night: { hello: "こんばんは", line: "焚き火を囲んで、次の冒険の話をしよう。" },
};

// 星の位置（固定の疑似乱数。サーバーとブラウザで同じ値になるように）
const STARS = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 97 + 23) % 390,
  y: 8 + ((i * 53) % 120),
  r: i % 5 === 0 ? 1.4 : 0.9,
  delay: (i % 7) * 0.45,
}));

const FIREFLIES = [
  { x: 60, y: 228, delay: 0 },
  { x: 108, y: 214, delay: 1.6 },
  { x: 150, y: 240, delay: 3.1 },
  { x: 250, y: 222, delay: 0.8 },
  { x: 296, y: 238, delay: 2.4 },
  { x: 340, y: 216, delay: 4.2 },
  { x: 28, y: 252, delay: 5 },
  { x: 368, y: 250, delay: 3.6 },
];

const SPARKS = [
  { dx: -10, delay: 0 },
  { dx: 6, delay: 0.5 },
  { dx: -4, delay: 1.1 },
  { dx: 12, delay: 1.6 },
  { dx: -14, delay: 2.1 },
  { dx: 3, delay: 2.5 },
];

/** 森の針葉樹のシルエット（左右に寄せ、中央は少し低くして空き地に見せる） */
function treeline(base: number) {
  const trees: string[] = [];
  for (let x = -12; x < 400; x += 17) {
    const center = Math.abs(x + 8 - 195) < 70;
    const h = (center ? 18 : 30) + ((x * 37 + 400) % 19);
    const w = 9 + ((x * 13 + 400) % 4);
    trees.push(
      `M${x + 8 - w} ${base} L${x + 8} ${base - h} L${x + 8 + w} ${base} Z`,
    );
  }
  return trees.join(" ");
}

const TREES_BACK = treeline(196);
const TREES_FRONT = treeline(214);

export type VillageTent = { id: string; name: string };

// テントの置き場所（左右の手前 → 奥の順）
const TENT_SLOTS = [
  { left: "17%", bottom: 22, scale: 1 },
  { left: "83%", bottom: 22, scale: 1 },
  { left: "31%", bottom: 66, scale: 0.78 },
  { left: "69%", bottom: 66, scale: 0.78 },
];
const TENT_COLORS = ["#2F4A3A", "#C8743A", "#cdb27f", "#4f7f80"];

export function VillageScene({
  timeOfDay,
  userName,
  tents,
  children,
}: {
  timeOfDay: TimeOfDay;
  userName: string;
  tents: VillageTent[];
  children?: ReactNode;
}) {
  const p = PALETTES[timeOfDay];
  const greeting = GREETING[timeOfDay];
  const showStars = timeOfDay === "night" || timeOfDay === "evening";
  const showClouds = timeOfDay === "morning" || timeOfDay === "day";

  return (
    <section
      aria-label="村"
      className="relative -mx-5 -mt-6 h-[320px] overflow-hidden rounded-b-[28px] select-none"
      data-time={timeOfDay}
    >
      <svg
        viewBox="0 0 390 320"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 size-full"
        aria-hidden
      >
        <defs>
          <linearGradient id="vs-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={p.skyTop} />
            <stop offset="0.75" stopColor={p.skyBottom} />
          </linearGradient>
          <radialGradient id="vs-fireglow">
            <stop offset="0" stopColor="#ffc46b" stopOpacity="0.9" />
            <stop offset="0.45" stopColor="#f0883a" stopOpacity="0.35" />
            <stop offset="1" stopColor="#f0883a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="vs-sunglow">
            <stop offset="0" stopColor="#fff4d6" stopOpacity="0.8" />
            <stop offset="1" stopColor="#fff4d6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 空 */}
        <rect width="390" height="320" fill="url(#vs-sky)" />

        {/* 太陽・月 */}
        {timeOfDay === "morning" && (
          <g>
            <circle cx="344" cy="124" r="46" fill="url(#vs-sunglow)" />
            <circle cx="344" cy="124" r="18" fill="#ffe6b8" />
          </g>
        )}
        {timeOfDay === "day" && (
          <g>
            <circle cx="348" cy="100" r="52" fill="url(#vs-sunglow)" />
            <circle cx="348" cy="100" r="20" fill="#fff6d2" />
          </g>
        )}
        {timeOfDay === "evening" && (
          <g>
            <circle cx="300" cy="140" r="64" fill="#f7b37a" opacity="0.35" />
            <circle cx="300" cy="140" r="26" fill="#f39a5e" />
          </g>
        )}
        {timeOfDay === "night" && (
          <g>
            <circle cx="346" cy="98" r="34" fill="#f3ecd2" opacity="0.12" />
            <circle cx="346" cy="98" r="14" fill="#f1ead0" />
            <circle cx="352" cy="93" r="12" fill={p.skyTop} opacity="0.9" />
          </g>
        )}

        {/* 星 */}
        {showStars &&
          STARS.map((s, i) => (
            <circle
              key={i}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill="#fffbe8"
              className="vs-twinkle"
              style={{ animationDelay: `${s.delay}s`, opacity: timeOfDay === "evening" ? 0.5 : 1 }}
            />
          ))}

        {/* 雲 */}
        {showClouds && (
          <g fill="#ffffff" opacity="0.85">
            <g className="vs-drift" style={{ animationDuration: "70s", animationDelay: "-20s" }}>
              <ellipse cx="0" cy="40" rx="28" ry="9" />
              <ellipse cx="16" cy="34" rx="16" ry="10" />
              <ellipse cx="-12" cy="36" rx="12" ry="7" />
            </g>
            <g className="vs-drift" style={{ animationDuration: "95s", animationDelay: "-62s" }}>
              <ellipse cx="0" cy="82" rx="22" ry="7" />
              <ellipse cx="10" cy="77" rx="12" ry="8" />
            </g>
          </g>
        )}

        {/* 山並み */}
        <path
          d="M0 168 L38 132 L76 150 L128 104 L176 142 L222 116 L266 146 L312 108 L356 136 L390 118 L390 320 L0 320 Z"
          fill={p.far}
        />
        {/* 雪の残る頂 */}
        <path d="M128 104 L118 113 L124 112 L129 116 L134 111 L139 113 Z" fill="#ffffff" opacity={p.dark ? 0.25 : 0.7} />
        <path d="M312 108 L303 116 L309 115 L313 119 L318 114 L322 116 Z" fill="#ffffff" opacity={p.dark ? 0.25 : 0.7} />
        <path d="M0 196 Q70 158 140 180 T270 172 T390 168 L390 320 L0 320 Z" fill={p.near} />

        {/* 森 */}
        <path d={TREES_BACK} fill={p.trees} opacity="0.75" />
        <path d={TREES_FRONT} fill={p.trees} />

        {/* 草地と空き地 */}
        <path d="M0 222 Q195 200 390 222 L390 320 L0 320 Z" fill={p.ground} />
        <ellipse cx="195" cy="286" rx="150" ry="30" fill={p.clearing} />

        {/* 焚き火の明かり */}
        <circle
          cx="195"
          cy="276"
          r="96"
          fill="url(#vs-fireglow)"
          className="vs-glow"
          style={{ "--vs-glow": p.glow } as CSSProperties}
        />

        {/* 煙 */}
        {[0, 2, 4].map((d) => (
          <circle
            key={d}
            cx="195"
            cy="250"
            r="6"
            fill={p.dark ? "#9aa3ad" : "#ffffff"}
            className="vs-smoke"
            style={{ animationDelay: `${d}s` }}
          />
        ))}

        {/* 焚き火 */}
        <g>
          <ellipse cx="195" cy="292" rx="30" ry="6" fill="#000000" opacity="0.18" />
          {/* 石 */}
          {[-26, -15, 0, 15, 26].map((dx, i) => (
            <ellipse key={dx} cx={195 + dx} cy={290 - (i % 2)} rx="7" ry="4.5" fill={p.dark ? "#59595a" : "#8d8a84"} />
          ))}
          {/* 薪 */}
          <rect x="177" y="281" width="36" height="7" rx="3.5" fill="#6b4529" transform="rotate(-14 195 284)" />
          <rect x="177" y="281" width="36" height="7" rx="3.5" fill="#7d5434" transform="rotate(14 195 284)" />
          {/* 炎 */}
          <path className="vs-flame" d="M195 286 C180 274 182 258 195 236 C208 258 210 274 195 286 Z" fill="#e8783a" />
          <path
            className="vs-flame"
            style={{ animationDuration: "0.9s", animationDelay: "-0.3s" }}
            d="M195 286 C185 276 187 264 195 250 C203 264 205 276 195 286 Z"
            fill="#f6a443"
          />
          <path
            className="vs-flame"
            style={{ animationDuration: "0.7s", animationDelay: "-0.5s" }}
            d="M195 286 C189 279 190 271 195 263 C200 271 201 279 195 286 Z"
            fill="#ffdc85"
          />
        </g>

        {/* 火の粉 */}
        {SPARKS.map((s, i) => (
          <circle
            key={i}
            cx="195"
            cy="250"
            r="1.4"
            fill="#ffd27a"
            className="vs-spark"
            style={{ "--vs-dx": `${s.dx}px`, animationDelay: `${s.delay}s` } as CSSProperties}
          />
        ))}

        {/* 蛍 */}
        {p.dark &&
          FIREFLIES.map((f, i) => (
            <circle
              key={i}
              cx={f.x}
              cy={f.y}
              r="1.6"
              fill="#f7f0a0"
              className="vs-firefly"
              style={{ animationDelay: `${f.delay}s` }}
            />
          ))}
      </svg>

      {/* 挨拶 */}
      <div className={cn("relative px-5 pt-5", p.dark ? "text-paper" : "text-ink")}>
        <p
          className={cn(
            "text-[10px] font-bold tracking-[0.3em]",
            p.dark ? "text-[#f3c79a]" : "text-ember",
          )}
        >
          VILLAGE｜村
        </p>
        <h1
          className={cn(
            "mt-1 font-heading text-2xl leading-snug font-bold",
            p.dark && "[text-shadow:0_1px_8px_rgba(0,0,0,0.35)]",
          )}
        >
          {greeting.hello}、{userName}さん
        </h1>
        <p className={cn("mt-1 text-sm", p.dark ? "text-paper/80" : "text-ink/70")}>{greeting.line}</p>
      </div>

      {/* ギルドのテント */}
      {tents.length > 0 ? (
        tents.slice(0, TENT_SLOTS.length).map((tent, i) => (
          <Tent
            key={tent.id}
            href={`/guilds/${tent.id}`}
            label={tent.name}
            color={TENT_COLORS[i % TENT_COLORS.length]}
            slot={TENT_SLOTS[i]}
            lit={p.dark}
            flagDelay={i * 0.4}
          />
        ))
      ) : (
        <Tent href="/guilds/new" label="ギルドを作る" slot={TENT_SLOTS[0]} lit={p.dark} empty />
      )}

      {children}
    </section>
  );
}

function Tent({
  href,
  label,
  color = "#2F4A3A",
  slot,
  lit,
  empty = false,
  flagDelay = 0,
}: {
  href: string;
  label: string;
  color?: string;
  slot: (typeof TENT_SLOTS)[number];
  lit: boolean;
  empty?: boolean;
  flagDelay?: number;
}) {
  return (
    <Link
      href={href}
      aria-label={empty ? label : `${label}のテントへ`}
      className="group absolute flex -translate-x-1/2 flex-col items-center outline-none"
      style={{ left: slot.left, bottom: slot.bottom, width: 96 * slot.scale }}
    >
      <span
        className={cn(
          "mb-1 max-w-[7.5rem] truncate rounded-full px-2 py-0.5 text-[11px] leading-4 font-medium shadow-sm transition-transform group-hover:-translate-y-0.5 group-focus-visible:ring-2 group-focus-visible:ring-ember",
          lit ? "bg-ink/70 text-paper" : "bg-paper/90 text-ink",
        )}
      >
        {label}
      </span>
      <svg
        viewBox="0 0 80 60"
        className="w-full transition-transform duration-300 group-hover:-translate-y-0.5 group-active:scale-95"
        aria-hidden
      >
        <ellipse cx="40" cy="57" rx="36" ry="3.5" fill="#000000" opacity="0.18" />
        {empty ? (
          <>
            <path
              d="M6 56 L40 10 L74 56 Z"
              fill="#ffffff"
              fillOpacity="0.25"
              stroke={lit ? "#faf8f3" : "#2F4A3A"}
              strokeWidth="1.6"
              strokeDasharray="4 3"
              strokeLinejoin="round"
            />
            <path d="M40 30 V46 M32 38 H48" stroke={lit ? "#faf8f3" : "#2F4A3A"} strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : (
          <>
            {/* 旗 */}
            <line x1="40" y1="10" x2="40" y2="1" stroke="#5b4a2c" strokeWidth="1.4" />
            <path
              className="vs-flag"
              style={{ animationDelay: `${flagDelay}s` }}
              d="M40.5 1.5 L50 4 L40.5 6.5 Z"
              fill="#C8743A"
            />
            {/* 本体 */}
            <path d="M5 56 L40 10 L75 56 Z" fill={color} />
            <path d="M40 10 L75 56 L40 56 Z" fill="#000000" opacity="0.16" />
            {/* 入口 */}
            <path
              d="M29 56 L40 30 L51 56 Z"
              fill={lit ? "#ffcf86" : "#1d2a22"}
              className={lit ? "vs-lamp" : undefined}
            />
            <path d="M40 30 L33 56 L29 56 Z" fill="#ffffff" opacity="0.18" />
          </>
        )}
      </svg>
    </Link>
  );
}

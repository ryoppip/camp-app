import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { TimeOfDay } from "@/lib/today";
import { cn } from "@/lib/utils";

/**
 * 村（ホーム）の景色。画面いっぱいのキャンプ場を SVG と CSS のアニメーションで描く。
 *
 * - VillageBackdrop: 空・太陽や月・星・雲・山並み・森。画面に固定され、スクロールしても動かない
 * - VillageStage   : 手前の草地・焚き火・旗飾り・小屋・テント（＝所属ギルド）。ページと一緒にスクロールする
 *   → 奥が止まり手前だけ動くので、奥行きが出る
 *
 * 2つの層の位置は、VillageFrame が設定する CSS 変数（--vs-hero-h / --vs-fg-h）でそろえる。
 * --vs-k はパソコンで手前の景色とテントを大きくする倍率。
 * 景色の横幅は 2400 の座標で描き、画面の幅に合わせて中央を切り出す（スマホは中央だけが見える）。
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

export const PALETTES: Record<TimeOfDay, Palette> = {
  morning: {
    skyTop: "#b9d6dd",
    skyBottom: "#f4dcc0",
    far: "#a9bdb2",
    near: "#7c9886",
    trees: "#3f5f4c",
    ground: "#a9b886",
    clearing: "#bcc79a",
    glow: 0.25,
    dark: false,
  },
  day: {
    skyTop: "#8fc0d8",
    skyBottom: "#e4eff0",
    far: "#a2bab0",
    near: "#678a76",
    trees: "#2f4a3a",
    ground: "#9fb27d",
    clearing: "#b5c294",
    glow: 0.18,
    dark: false,
  },
  evening: {
    skyTop: "#43547a",
    skyBottom: "#efb987",
    far: "#86737e",
    near: "#544f5c",
    trees: "#2b3238",
    ground: "#55513f",
    clearing: "#67604b",
    glow: 0.45,
    dark: true,
  },
  night: {
    skyTop: "#0c1626",
    skyBottom: "#2a3c55",
    far: "#2a3b4e",
    near: "#1e2d3b",
    trees: "#121d26",
    ground: "#1a2628",
    clearing: "#233133",
    glow: 0.6,
    dark: true,
  },
};

/** 0〜1 の疑似乱数（同じ入力なら毎回同じ値） */
function rand(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** 針葉樹の並び（三角形をつなげたパス） */
function pines(base: number, from: number, to: number, seed: number, minH: number, varH: number) {
  const parts: string[] = [];
  let i = 0;
  for (let x = from; x < to; i++) {
    const h = minH + rand(seed + i) * varH;
    const w = h * (0.3 + rand(seed + i + 50) * 0.08);
    parts.push(`M${x - w} ${base} L${x} ${base - h} L${x + w} ${base} Z`);
    x += 11 + rand(seed + i + 99) * 14;
  }
  return parts.join(" ");
}

// ---- 遠景（2400 x 300）の形は一度だけ作る
const RIDGE = (() => {
  const pts: { x: number; y: number; peak: boolean }[] = [];
  let x = -100;
  let i = 0;
  while (x < 2500) {
    const peak = i % 2 === 0;
    pts.push({ x, y: peak ? 40 + rand(i + 7) * 80 : 118 + rand(i + 3) * 40, peak });
    x += 70 + rand(i + 11) * 70;
    i++;
  }
  const d = `M-100 300 ${pts.map((p) => `L${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join(" ")} L2500 300 Z`;
  const caps = pts
    .filter((p) => p.peak && p.y < 78)
    .map(
      (p) =>
        `M${p.x - 13} ${p.y + 15} L${p.x} ${p.y} L${p.x + 13} ${p.y + 15} L${p.x + 6} ${p.y + 11} L${p.x} ${p.y + 16} L${p.x - 6} ${p.y + 11} Z`,
    )
    .join(" ");
  return { d, caps };
})();

const HILLS = (() => {
  let d = "M-100 300 L-100 196";
  for (let x = -100, i = 0; x < 2500; x += 300, i++) {
    d += ` Q${x + 150} ${i % 2 ? 168 : 214} ${x + 300} ${190 + rand(i) * 14}`;
  }
  return `${d} L2500 300 Z`;
})();

const TREES_BACK = pines(246, -80, 2480, 1, 26, 26);
const TREES_FRONT = pines(292, -80, 2480, 300, 34, 34);

const STARS = Array.from({ length: 46 }, (_, i) => ({
  left: rand(i + 1000) * 100,
  top: rand(i + 2000) * 55,
  size: rand(i + 3000) > 0.8 ? 3 : 2,
  delay: rand(i + 4000) * 3,
}));

const FIREFLIES = Array.from({ length: 14 }, (_, i) => ({
  x: 760 + rand(i + 5000) * 880,
  y: 110 + rand(i + 6000) * 130,
  delay: rand(i + 7000) * 6,
}));

const SPARKS = [
  { dx: -10, delay: 0 },
  { dx: 6, delay: 0.5 },
  { dx: -4, delay: 1.1 },
  { dx: 12, delay: 1.6 },
  { dx: -14, delay: 2.1 },
  { dx: 3, delay: 2.5 },
];

// ---------------------------------------------------------------------

/** 2つの層の位置を合わせる外枠。ページの左右の余白を越えて、画面の端まで広げる */
export function VillageFrame({
  timeOfDay,
  children,
}: {
  timeOfDay: TimeOfDay;
  children: ReactNode;
}) {
  return (
    <div
      data-time={timeOfDay}
      className="relative -mt-6 -mb-16 mx-[calc(50%-50vw)] flex flex-1 flex-col [--vs-k:1] [--vs-fg-h:calc(320px*var(--vs-k))] [--vs-hero-h:clamp(500px,74svh,760px)] lg:[--vs-k:1.2]"
      style={{ backgroundColor: PALETTES[timeOfDay].ground }}
    >
      {children}
    </div>
  );
}

/** 奥の景色（画面に固定） */
export function VillageBackdrop({ timeOfDay }: { timeOfDay: TimeOfDay }) {
  const p = PALETTES[timeOfDay];
  const showStars = timeOfDay === "night" || timeOfDay === "evening";
  const showClouds = timeOfDay === "morning" || timeOfDay === "day";
  // 遠景の下端（手前の草地に少し隠れる位置）
  const horizon = "calc(3.5rem + var(--vs-hero-h) - var(--vs-fg-h) + 50px)";

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* 空 */}
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(to bottom, ${p.skyTop}, ${p.skyBottom} 70%)` }}
      />

      {/* 星 */}
      {showStars &&
        STARS.map((s, i) => (
          <span
            key={i}
            className="vs-twinkle absolute rounded-full bg-[#fffbe8]"
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              animationDelay: `${s.delay}s`,
              opacity: timeOfDay === "evening" ? 0.5 : undefined,
            }}
          />
        ))}

      {/* 太陽・月 */}
      {timeOfDay === "morning" && (
        <span
          className="absolute right-[12%] size-10 rounded-full bg-[#ffe6b8] shadow-[0_0_70px_30px_rgba(255,236,200,0.65)] lg:size-14"
          style={{ top: `calc(${horizon} - 230px)` }}
        />
      )}
      {timeOfDay === "day" && (
        <span className="absolute top-[16%] right-[10%] size-11 rounded-full bg-[#fff6d2] shadow-[0_0_80px_30px_rgba(255,244,214,0.7)] lg:size-16" />
      )}
      {timeOfDay === "evening" && (
        <span
          className="absolute right-[18%] size-16 rounded-full bg-[#f39a5e] shadow-[0_0_90px_40px_rgba(247,179,122,0.45)] lg:size-24"
          style={{ top: `calc(${horizon} - 200px)` }}
        />
      )}
      {timeOfDay === "night" && (
        <span className="absolute top-[15%] right-[10%] size-9 rounded-full shadow-[inset_-10px_6px_0_0_#f1ead0] drop-shadow-[0_0_18px_rgba(241,234,208,0.45)] lg:size-12 lg:shadow-[inset_-14px_8px_0_0_#f1ead0]" />
      )}

      {/* 雲 */}
      {showClouds && (
        <>
          <Cloud
            className="top-[12%] w-36 lg:w-52"
            style={{ animationDuration: "110s", animationDelay: "-30s" }}
          />
          <Cloud
            className="top-[24%] w-24 opacity-80 lg:w-36"
            style={{ animationDuration: "150s", animationDelay: "-95s" }}
          />
          <Cloud
            className="top-[7%] w-28 opacity-70 max-md:hidden"
            style={{ animationDuration: "130s", animationDelay: "-60s" }}
          />
        </>
      )}

      {/* 山並みと森 */}
      <svg
        viewBox="0 0 2400 300"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 h-[300px] w-full"
        style={{ top: `calc(${horizon} - 300px)` }}
      >
        <path d={RIDGE.d} fill={p.far} />
        <path d={RIDGE.caps} fill="#ffffff" opacity={p.dark ? 0.22 : 0.7} />
        <path d={HILLS} fill={p.near} />
        {/* 奥の木の列。根元を帯で埋めて、継ぎ目が見えないようにする */}
        <g opacity="0.7">
          <path d={TREES_BACK} fill={p.trees} />
          <rect x="-100" y="244" width="2600" height="60" fill={p.trees} />
        </g>
        <path d={TREES_FRONT} fill={p.trees} />
        <rect x="-100" y="290" width="2600" height="10" fill={p.trees} />
      </svg>
      <div
        className="absolute inset-x-0 bottom-0"
        style={{ top: horizon, backgroundColor: p.trees }}
      />
    </div>
  );
}

function Cloud({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 120 40" className={cn("vs-cloud absolute left-0", className)} style={style}>
      <g fill="#ffffff" opacity="0.9">
        <ellipse cx="60" cy="28" rx="56" ry="11" />
        <ellipse cx="44" cy="20" rx="22" ry="14" />
        <ellipse cx="72" cy="16" rx="20" ry="15" />
      </g>
    </svg>
  );
}

export type VillageTent = { id: string; name: string };

/** ギルドのテントの色。村のテントと一覧のアイコンで同じ色を使う */
export const TENT_COLORS = ["#2F4A3A", "#C8743A", "#b39457", "#4f7f80", "#8a5a44", "#6d7f4a"];
export function tentColor(index: number) {
  return TENT_COLORS[index % TENT_COLORS.length];
}

// テントの置き場所。焚き火（中央）からの距離と地面からの高さ（スマホ基準の px。--vs-k 倍される）。
// 手前の列（bottom が小さい）と、焚き火の奥の列。画面が広いほど外側まで並ぶ
const TENT_SLOTS = [
  { x: -128, bottom: 14, scale: 1, hide: "" },
  { x: 128, bottom: 14, scale: 1, hide: "" },
  { x: -70, bottom: 150, scale: 0.68, hide: "" },
  { x: 70, bottom: 150, scale: 0.68, hide: "" },
  { x: -290, bottom: 40, scale: 0.9, hide: "max-md:hidden" },
  { x: 290, bottom: 40, scale: 0.9, hide: "max-md:hidden" },
  { x: -225, bottom: 160, scale: 0.62, hide: "max-md:hidden" },
  { x: 225, bottom: 160, scale: 0.62, hide: "max-md:hidden" },
  { x: -440, bottom: 22, scale: 0.95, hide: "max-xl:hidden" },
  { x: 440, bottom: 22, scale: 0.95, hide: "max-xl:hidden" },
  { x: -395, bottom: 150, scale: 0.62, hide: "max-xl:hidden" },
  { x: 395, bottom: 150, scale: 0.62, hide: "max-xl:hidden" },
];

// 草むら（手前の草地に散らす）
const TUFTS = Array.from({ length: 60 }, (_, i) => ({
  x: 560 + rand(i + 8000) * 1280,
  y: 92 + rand(i + 8100) * 200,
  s: 0.7 + rand(i + 8200) * 0.7,
})).filter((t) => Math.abs(t.x - 1200) > 70 || t.y < 200);

// 小さな花（朝と昼だけ）
const FLOWERS = Array.from({ length: 26 }, (_, i) => ({
  x: 600 + rand(i + 8300) * 1200,
  y: 110 + rand(i + 8400) * 180,
  c: ["#f4e3a1", "#ffffff", "#e9a6a0"][i % 3],
})).filter((f) => Math.abs(f.x - 1200) > 80);

// 旗飾り（ガーランド）を張る柱
const POLES = [-520, -175, 175, 520].map((dx) => 1200 + dx);
const GARLAND = (() => {
  const top = 22;
  const sag = 18;
  const segments: { d: string; flags: { x: number; y: number }[] }[] = [];
  for (let i = 0; i < POLES.length - 1; i++) {
    const a = POLES[i];
    const b = POLES[i + 1];
    const c = (a + b) / 2;
    const cy = top + sag * 2;
    const flags: { x: number; y: number }[] = [];
    const n = Math.round((b - a) / 26);
    for (let j = 1; j < n; j++) {
      const t = j / n;
      flags.push({
        x: (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t ** 2 * b,
        y: (1 - t) ** 2 * top + 2 * t * (1 - t) * cy + t ** 2 * top,
      });
    }
    segments.push({ d: `M${a} ${top} Q${c} ${cy} ${b} ${top}`, flags });
  }
  return segments;
})();
const FLAG_COLORS = ["#C8743A", "#f0d9a8", "#4f7f80", "#e9a6a0", "#6d7f4a"];

/** 手前の景色（草地・焚き火・テント）。ページと一緒にスクロールする */
export function VillageStage({ timeOfDay, tents }: { timeOfDay: TimeOfDay; tents: VillageTent[] }) {
  const p = PALETTES[timeOfDay];

  return (
    <section
      aria-labelledby="village-heading"
      className="relative h-[var(--vs-hero-h)] select-none"
    >
      <h1 id="village-heading" className="sr-only">
        村
      </h1>

      {/* 手前の草地と焚き火 */}
      <svg
        viewBox="0 0 2400 300"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 h-[var(--vs-fg-h)] w-full"
        aria-hidden
      >
        <defs>
          <radialGradient id="vs-fireglow">
            <stop offset="0" stopColor="#ffc46b" stopOpacity="0.9" />
            <stop offset="0.45" stopColor="#f0883a" stopOpacity="0.35" />
            <stop offset="1" stopColor="#f0883a" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 旗飾りの柱と紐（草地の奥） */}
        <g>
          {POLES.map((x) => (
            <g key={x}>
              <rect x={x - 1.6} y="18" width="3.2" height="70" rx="1.2" fill="#5b4a2c" />
              <circle cx={x} cy="18" r="2.6" fill="#5b4a2c" />
            </g>
          ))}
          {GARLAND.map((seg, i) => (
            <g key={i}>
              <path
                d={seg.d}
                fill="none"
                stroke={p.dark ? "#c9c2ad" : "#6b5a3e"}
                strokeWidth="0.9"
              />
              {seg.flags.map((fl, j) =>
                p.dark ? (
                  <circle
                    key={j}
                    cx={fl.x}
                    cy={fl.y + 2}
                    r="2.4"
                    fill="#ffd98a"
                    className="vs-lamp"
                    style={{ animationDelay: `${(j % 4) * 0.6}s` }}
                  />
                ) : (
                  <path
                    key={j}
                    d={`M${fl.x - 5} ${fl.y} L${fl.x + 5} ${fl.y} L${fl.x} ${fl.y + 11} Z`}
                    fill={FLAG_COLORS[(i * 3 + j) % FLAG_COLORS.length]}
                  />
                ),
              )}
            </g>
          ))}
        </g>

        {/* 草地 */}
        <path d="M-100 300 L-100 78 Q600 34 1200 54 T2500 70 L2500 300 Z" fill={p.ground} />
        <ellipse cx="1200" cy="250" rx="430" ry="56" fill={p.clearing} />
        {/* 焚き火へ続く小道 */}
        <path
          d="M1150 300 C1170 290 1180 282 1188 276 L1212 276 C1220 282 1230 290 1250 300 Z"
          fill={p.clearing}
        />

        {/* 草むらと花 */}
        <g
          stroke={p.dark ? "#2c3a36" : "#7f9563"}
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        >
          {TUFTS.map((t, i) => (
            <path
              key={i}
              d={`M${t.x - 4 * t.s} ${t.y - 7 * t.s} L${t.x} ${t.y} L${t.x + 4 * t.s} ${t.y - 8 * t.s} M${t.x} ${t.y} L${t.x + 0.5} ${t.y - 10 * t.s}`}
            />
          ))}
        </g>
        {!p.dark &&
          FLOWERS.map((fl, i) => <circle key={i} cx={fl.x} cy={fl.y} r="2" fill={fl.c} />)}

        {/* 村の小屋（広い画面で見える） */}
        <Cabin x={690} y={96} dark={p.dark} />
        <Cabin x={1690} y={100} dark={p.dark} flip />

        {/* 焚き火まわり（明かり・煙・火・火の粉）を 1.55 倍で描く */}
        <g transform="translate(1200 276) scale(1.55) translate(-1200 -276)">
          <circle
            cx="1200"
            cy="262"
            r="120"
            fill="url(#vs-fireglow)"
            className="vs-glow"
            style={{ "--vs-glow": p.glow } as CSSProperties}
          />

          {[0, 2, 4].map((d) => (
            <circle
              key={d}
              cx="1200"
              cy="222"
              r="4"
              fill={p.dark ? "#9aa3ad" : "#ffffff"}
              className="vs-smoke"
              style={{ animationDelay: `${d}s` }}
            />
          ))}

          <ellipse cx="1200" cy="276" rx="32" ry="6" fill="#000000" opacity="0.18" />
          {[-27, -15, 0, 15, 27].map((dx, i) => (
            <ellipse
              key={dx}
              cx={1200 + dx}
              cy={274 - (i % 2)}
              rx="7.5"
              ry="4.8"
              fill={p.dark ? "#59595a" : "#8d8a84"}
            />
          ))}
          <rect
            x="1181"
            y="264"
            width="38"
            height="7"
            rx="3.5"
            fill="#6b4529"
            transform="rotate(-14 1200 267)"
          />
          <rect
            x="1181"
            y="264"
            width="38"
            height="7"
            rx="3.5"
            fill="#7d5434"
            transform="rotate(14 1200 267)"
          />
          <path
            className="vs-flame"
            d="M1200 270 C1184 257 1186 240 1200 216 C1214 240 1216 257 1200 270 Z"
            fill="#e8783a"
          />
          <path
            className="vs-flame"
            style={{ animationDuration: "0.9s", animationDelay: "-0.3s" }}
            d="M1200 270 C1189 259 1191 246 1200 231 C1209 246 1211 259 1200 270 Z"
            fill="#f6a443"
          />
          <path
            className="vs-flame"
            style={{ animationDuration: "0.7s", animationDelay: "-0.5s" }}
            d="M1200 270 C1193 262 1194 254 1200 245 C1206 254 1207 262 1200 270 Z"
            fill="#ffdc85"
          />

          {SPARKS.map((s, i) => (
            <circle
              key={i}
              cx="1200"
              cy="228"
              r="1.3"
              fill="#ffd27a"
              className="vs-spark"
              style={{ "--vs-dx": `${s.dx}px`, animationDelay: `${s.delay}s` } as CSSProperties}
            />
          ))}
        </g>

        {/* 蛍 */}
        {p.dark &&
          FIREFLIES.map((f, i) => (
            <circle
              key={i}
              cx={f.x}
              cy={f.y}
              r="1.8"
              fill="#f7f0a0"
              className="vs-firefly"
              style={{ animationDelay: `${f.delay}s` }}
            />
          ))}
      </svg>

      {/* ギルドのテント */}
      {tents.length > 0 ? (
        tents
          .slice(0, TENT_SLOTS.length)
          .map((tent, i) => (
            <Tent
              key={tent.id}
              href={`/guilds/${tent.id}`}
              label={tent.name}
              color={tentColor(i)}
              slot={TENT_SLOTS[i]}
              lit={p.dark}
              flagDelay={i * 0.4}
            />
          ))
      ) : (
        <Tent href="/guilds/new" label="ギルドを作る" slot={TENT_SLOTS[0]} lit={p.dark} empty />
      )}
    </section>
  );
}

function Cabin({
  x,
  y,
  dark,
  flip = false,
}: {
  x: number;
  y: number;
  dark: boolean;
  flip?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})${flip ? " scale(-1 1)" : ""}`}>
      <ellipse cx="0" cy="1" rx="40" ry="4" fill="#000000" opacity="0.15" />
      {/* 壁 */}
      <rect x="-30" y="-30" width="60" height="31" fill={dark ? "#4a3a2c" : "#9b6f48"} />
      {[-22, -14, -6, 2, 10, 18].map((dy) => (
        <line
          key={dy}
          x1="-30"
          x2="30"
          y1={dy - 8}
          y2={dy - 8}
          stroke="#000000"
          strokeOpacity="0.14"
          strokeWidth="1"
        />
      ))}
      {/* 屋根 */}
      <path d="M-38 -28 L0 -56 L38 -28 Z" fill={dark ? "#2b2622" : "#5b4030"} />
      {/* 煙突 */}
      <rect x="14" y="-54" width="7" height="16" fill={dark ? "#3b332c" : "#6d5242"} />
      {/* 窓と扉 */}
      <rect
        x="-22"
        y="-20"
        width="12"
        height="10"
        fill={dark ? "#ffcf86" : "#cfe0e4"}
        className={dark ? "vs-lamp" : undefined}
      />
      <rect x="6" y="-19" width="12" height="20" fill={dark ? "#1f1915" : "#5b4030"} />
    </g>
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
      className={cn(
        "group absolute flex -translate-x-1/2 flex-col items-center outline-none",
        slot.hide,
      )}
      style={{
        left: `calc(50% + ${slot.x}px * var(--vs-k))`,
        bottom: `calc(${slot.bottom}px * var(--vs-k))`,
        width: `calc(${Math.round(124 * slot.scale)}px * var(--vs-k))`,
        zIndex: 300 - slot.bottom,
      }}
    >
      <span
        className={cn(
          "mb-1 max-w-[9rem] truncate rounded-full px-2.5 py-0.5 text-xs leading-5 font-medium shadow-sm transition-transform group-hover:-translate-y-0.5 group-focus-visible:ring-2 group-focus-visible:ring-ember lg:text-[13px]",
          lit ? "bg-ink/75 text-paper" : "bg-paper/95 text-ink",
        )}
      >
        {label}
      </span>
      <svg
        viewBox="0 0 80 60"
        className="w-full transition-transform duration-300 group-hover:-translate-y-0.5 group-active:scale-95"
        aria-hidden
      >
        <ellipse cx="40" cy="57" rx="38" ry="3.5" fill="#000000" opacity="0.2" />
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
            <path
              d="M40 30 V46 M32 38 H48"
              stroke={lit ? "#faf8f3" : "#2F4A3A"}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            {/* 張り綱 */}
            <path
              d="M14 44 L1 57 M66 44 L79 57"
              stroke={lit ? "#8b8b84" : "#5b4a2c"}
              strokeWidth="0.6"
              opacity="0.8"
            />
            <line x1="40" y1="10" x2="40" y2="1" stroke="#5b4a2c" strokeWidth="1.4" />
            <path
              className="vs-flag"
              style={{ animationDelay: `${flagDelay}s` }}
              d="M40.5 1.5 L50 4 L40.5 6.5 Z"
              fill="#C8743A"
            />
            <path d="M5 56 L40 10 L75 56 Z" fill={color} />
            <path d="M40 10 L75 56 L40 56 Z" fill="#000000" opacity="0.16" />
            <path d="M40 10 L5 56 L9 56 Z" fill="#ffffff" opacity="0.12" />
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

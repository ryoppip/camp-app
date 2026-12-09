import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { TimeOfDay } from "@/lib/today";
import { cn } from "@/lib/utils";

/**
 * 村（ホーム）の景色。画面いっぱいのキャンプ場を SVG と CSS のアニメーションで描く。
 *
 * - VillageBackdrop: 空・太陽や月・星・雲・富士山・麓の森。画面に固定され、スクロールしても動かない
 * - VillageStage   : 手前の広い草地・焚き火・テント（＝所属ギルド）。ページと一緒にスクロールする
 *   → 奥が止まり手前だけ動くので、奥行きが出る
 *
 * 2つの層の位置は、VillageFrame が設定する CSS 変数（--vs-hero-h / --vs-fg-h）でそろえる。
 * --vs-k はパソコンで手前の景色とテントを大きくする倍率。
 * 景色の横幅は 2400 の座標で描き、画面の幅に合わせて中央を切り出す（スマホは中央だけが見える）。
 * 動きは globals.css の .vs-* クラス（視差効果を減らす設定では止まる）。
 */

type Palette = {
  fuji: string;
  snow: string;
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
    fuji: "#8ea6bb",
    snow: "#fbf7f0",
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
    fuji: "#7a9cb8",
    snow: "#ffffff",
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
    fuji: "#7c6276",
    snow: "#f3cdbf",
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
    fuji: "#26364c",
    snow: "#8b98ab",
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
// 富士山。左右の斜面は 3 次ベジェで、裾に向かってゆるやかに広がる形にする
type Pt = [number, number];
const FUJI_LEFT: [Pt, Pt, Pt, Pt] = [
  [470, 300],
  [820, 286],
  [1100, 170],
  [1186, 36],
];
const FUJI_RIGHT: [Pt, Pt, Pt, Pt] = [
  [1312, 37],
  [1400, 170],
  [1680, 286],
  [2030, 300],
];
const FUJI_TOP = "L1206 30 L1224 37 L1244 27 L1268 34 L1288 29";

function bezier([a, b, c, d]: [Pt, Pt, Pt, Pt], t: number): Pt {
  const u = 1 - t;
  return [0, 1].map(
    (k) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k],
  ) as Pt;
}
const pt = ([x, y]: Pt) => `${x.toFixed(0)} ${y.toFixed(0)}`;

const FUJI = `M-100 300 L${pt(FUJI_LEFT[0])} C${FUJI_LEFT.slice(1).map(pt).join(" ")} ${FUJI_TOP} L${pt(FUJI_RIGHT[0])} C${FUJI_RIGHT.slice(1).map(pt).join(" ")} L2500 300 Z`;
// 右の斜面の影
const FUJI_SHADE = `M1250 31 L1312 37 C${FUJI_RIGHT.slice(1).map(pt).join(" ")} L1500 300 Z`;
// 雪（山頂から斜面に沿って下り、下の縁は谷に沿ってぎざぎざに）
const FUJI_SNOW = (() => {
  const left = [0.8, 0.86, 0.93, 1].map((t) => bezier(FUJI_LEFT, t));
  const right = [0, 0.07, 0.14, 0.2].map((t) => bezier(FUJI_RIGHT, t));
  const from = left[0];
  const to = right[right.length - 1];
  const edge: Pt[] = [];
  const n = 26;
  for (let i = 1; i < n; i++) {
    const x = to[0] + ((from[0] - to[0]) * i) / n;
    const y = (to[1] + from[1]) / 2 + (i % 2 ? 8 + rand(i + 40) * 34 : -10 + rand(i + 60) * 8);
    edge.push([x, y]);
  }
  return `M${pt(from)} ${left
    .slice(1)
    .map((p) => `L${pt(p)}`)
    .join(
      " ",
    )} ${FUJI_TOP} ${right.map((p) => `L${pt(p)}`).join(" ")} ${edge.map((p) => `L${pt(p)}`).join(" ")} Z`;
})();

// 富士山の手前の低い山（左右の端に見える）
const HILLS =
  "M-100 300 L-100 200 Q220 168 520 226 Q720 260 920 276 L1600 280 Q1880 262 2100 214 Q2300 180 2500 206 L2500 300 Z";

// 麓の森。中央は低い木の帯にして、富士山の裾が見えるようにする。左右は高めの木立
const TREES_BAND = pines(298, -80, 2480, 1, 9, 12);
const TREES_SIDES = `${pines(298, -80, 860, 300, 22, 34)} ${pines(298, 1620, 2480, 600, 22, 34)}`;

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
          className="absolute left-[10%] size-10 rounded-full bg-[#ffe6b8] shadow-[0_0_70px_30px_rgba(255,236,200,0.65)] lg:size-14"
          style={{ top: `calc(${horizon} - 250px)` }}
        />
      )}
      {timeOfDay === "day" && (
        <span className="absolute top-[9%] right-[8%] size-11 rounded-full bg-[#fff6d2] shadow-[0_0_80px_30px_rgba(255,244,214,0.7)] lg:size-16" />
      )}
      {timeOfDay === "evening" && (
        <span
          className="absolute right-[18%] size-16 rounded-full bg-[#f39a5e] shadow-[0_0_90px_40px_rgba(247,179,122,0.45)] lg:size-24"
          style={{ top: `calc(${horizon} - 200px)` }}
        />
      )}
      {timeOfDay === "night" && (
        <span className="absolute top-[9%] right-[8%] size-9 rounded-full shadow-[inset_-10px_6px_0_0_#f1ead0] drop-shadow-[0_0_18px_rgba(241,234,208,0.45)] lg:size-12 lg:shadow-[inset_-14px_8px_0_0_#f1ead0]" />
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

      {/* 富士山と麓の森 */}
      <svg
        viewBox="0 0 2400 300"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 h-[300px] w-full"
        style={{ top: `calc(${horizon} - 300px)` }}
      >
        <path d={FUJI} fill={p.fuji} />
        <path d={FUJI_SHADE} fill="#000000" opacity="0.06" />
        <path d={FUJI_SNOW} fill={p.snow} opacity={p.dark ? 0.6 : 0.95} />
        <path d={HILLS} fill={p.far} />
        <path d={TREES_SIDES} fill={p.near} opacity="0.85" />
        <path d={TREES_BAND} fill={p.trees} />
        <rect x="-100" y="294" width="2600" height="6" fill={p.trees} />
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

// 遠くに張られた、ほかのキャンパーの小さなテント（広い草地のにぎわい）
const CAMPERS = Array.from({ length: 22 }, (_, i) => ({
  x: 560 + rand(i + 8000) * 1280,
  y: 66 + rand(i + 8100) * 26,
  s: 0.8 + rand(i + 8200) * 0.5,
  c: ["#e9e2d0", "#c98a5a", "#7d9a8a", "#d8c27e", "#9a6f5a"][i % 5],
})).filter((t) => Math.abs(t.x - 1200) > 110);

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

        {/* 草地 */}
        <path d="M-100 300 L-100 62 Q600 52 1200 58 T2500 62 L2500 300 Z" fill={p.ground} />
        <ellipse cx="1200" cy="252" rx="400" ry="46" fill={p.clearing} />

        {/* ほかのキャンパーのテント */}
        {CAMPERS.map((t, i) => (
          <g
            key={i}
            transform={`translate(${t.x.toFixed(0)} ${t.y.toFixed(0)}) scale(${t.s.toFixed(2)})`}
          >
            <path d="M-8 0 L0 -9 L8 0 Z" fill={t.c} opacity={p.dark ? 0.55 : 0.9} />
            <path d="M0 -9 L8 0 L0 0 Z" fill="#000000" opacity="0.15" />
            {p.dark && i % 3 === 0 && <path d="M-2 0 L0 -4 L2 0 Z" fill="#ffcf86" />}
          </g>
        ))}

        {/* 焚き火まわり（明かり・煙・火・火の粉）を 1.45 倍で描く */}
        <g transform="translate(1200 276) scale(1.45) translate(-1200 -276)">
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

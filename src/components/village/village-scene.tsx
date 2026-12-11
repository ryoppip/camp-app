import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { TimeOfDay } from "@/lib/today";
import { cn } from "@/lib/utils";

/**
 * 村（ホーム）の景色。画面いっぱいのキャンプ場を SVG と CSS のアニメーションで描く。
 *
 * - VillageBackdrop: 空・太陽や月・星・雲・山並み・森。画面に固定され、スクロールしても動かない
 * - VillageStage   : 手前の草地・焚き火・テント（＝所属ギルド）・遠くのテントや歩く人。ページと一緒にスクロールする
 *   → 奥が止まり手前だけ動くので、奥行きが出る
 *
 * 2つの層の位置は、VillageFrame が設定する CSS 変数（--vs-hero-h / --vs-fg-h）でそろえる。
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

// 遠くに張られた、ほかのキャンパーの小さなテント（中央の奥はギルドのテントがあるので空ける）
const CAMPERS = Array.from({ length: 26 }, (_, i) => ({
  x: 520 + rand(i + 8000) * 1360,
  y: 64 + rand(i + 8100) * 30,
  s: 0.75 + rand(i + 8200) * 0.5,
  c: ["#e9e2d0", "#c98a5a", "#7d9a8a", "#d8c27e", "#9a6f5a"][i % 5],
})).filter((t) => Math.abs(t.x - 1200) > 170);

// 草地を歩く人。dist だけ横に進んで、また最初から歩く
type Walker = {
  x: number;
  y: number;
  dist: number;
  dur: number;
  delay: number;
  scale: number;
  shirt: string;
  carry: "pack" | "wood" | "none";
  dog?: boolean;
};
const WALKERS: Walker[] = [
  {
    x: 620,
    y: 150,
    dist: 1160,
    dur: 80,
    delay: -22,
    scale: 1,
    shirt: "#4f7f80",
    carry: "pack",
    dog: true,
  },
  {
    x: 1800,
    y: 120,
    dist: -1180,
    dur: 100,
    delay: -64,
    scale: 0.85,
    shirt: "#C8743A",
    carry: "wood",
  },
  {
    x: 560,
    y: 102,
    dist: 1260,
    dur: 130,
    delay: -95,
    scale: 0.72,
    shirt: "#cdb27f",
    carry: "none",
  },
];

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
      className="relative -mt-6 -mb-16 mx-[calc(50%-50vw)] flex flex-1 flex-col [--vs-fg-h:250px] [--vs-hero-h:clamp(520px,80svh,820px)] lg:[--vs-fg-h:300px]"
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

// テントの置き場所。焚き火（中央）からの距離 px。画面が広いほど外側まで並ぶ
const TENT_SLOTS = [
  { x: -135, bottom: 30, scale: 1, hide: "" },
  { x: 135, bottom: 30, scale: 1, hide: "" },
  { x: -74, bottom: 88, scale: 0.72, hide: "" },
  { x: 74, bottom: 88, scale: 0.72, hide: "" },
  { x: -300, bottom: 44, scale: 0.95, hide: "max-md:hidden" },
  { x: 300, bottom: 44, scale: 0.95, hide: "max-md:hidden" },
  { x: -450, bottom: 92, scale: 0.78, hide: "max-lg:hidden" },
  { x: 450, bottom: 92, scale: 0.78, hide: "max-lg:hidden" },
  { x: -580, bottom: 38, scale: 1, hide: "max-xl:hidden" },
  { x: 580, bottom: 38, scale: 1, hide: "max-xl:hidden" },
];
const TENT_COLORS = ["#2F4A3A", "#C8743A", "#cdb27f", "#4f7f80", "#8a5a44", "#6d7f4a"];

/** 手前の景色（草地・焚き火・テント）。ページと一緒にスクロールする */
export function VillageStage({
  timeOfDay,
  tents,
  canCreate = true,
}: {
  timeOfDay: TimeOfDay;
  tents: VillageTent[];
  /** ゲストはギルドを作れないので、空のテント（ギルドを作る）を出さない */
  canCreate?: boolean;
}) {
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
        <path d="M-100 300 L-100 78 Q600 34 1200 54 T2500 70 L2500 300 Z" fill={p.ground} />
        <ellipse cx="1200" cy="252" rx="380" ry="44" fill={p.clearing} />

        {/* ほかのキャンパーのテント */}
        {CAMPERS.map((t, i) => (
          <g
            key={i}
            transform={`translate(${t.x.toFixed(0)} ${t.y.toFixed(0)}) scale(${t.s.toFixed(2)})`}
          >
            <ellipse cx="0" cy="0.5" rx="9" ry="1.2" fill="#000000" opacity="0.12" />
            <path d="M-8 0 L0 -9 L8 0 Z" fill={t.c} opacity={p.dark ? 0.55 : 0.92} />
            <path d="M0 -9 L8 0 L0 0 Z" fill="#000000" opacity="0.14" />
            {p.dark && i % 3 === 0 && (
              <path d="M-2 0 L0 -4.5 L2 0 Z" fill="#ffcf86" className="vs-lamp" />
            )}
          </g>
        ))}

        {/* 草地を歩く人 */}
        {WALKERS.map((w, i) => (
          <g key={i} transform={`translate(${w.x} ${w.y}) scale(${w.scale})`}>
            <g
              className="vs-walk"
              style={
                {
                  "--vs-walk": `${w.dist / w.scale}px`,
                  animationDuration: `${w.dur}s`,
                  animationDelay: `${w.delay}s`,
                } as CSSProperties
              }
            >
              <g transform={w.dist < 0 ? "scale(-1 1)" : undefined}>
                <Camper shirt={w.shirt} carry={w.carry} lantern={p.dark} />
                {w.dog && (
                  <g transform="translate(-16 0)">
                    <Dog />
                  </g>
                )}
              </g>
            </g>
          </g>
        ))}

        {/* 焚き火の明かり */}
        <circle
          cx="1200"
          cy="262"
          r="120"
          fill="url(#vs-fireglow)"
          className="vs-glow"
          style={{ "--vs-glow": p.glow } as CSSProperties}
        />

        {/* 煙 */}
        {[0, 2, 4].map((d) => (
          <circle
            key={d}
            cx="1200"
            cy="232"
            r="6"
            fill={p.dark ? "#9aa3ad" : "#ffffff"}
            className="vs-smoke"
            style={{ animationDelay: `${d}s` }}
          />
        ))}

        {/* 焚き火 */}
        <g>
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
        </g>

        {/* 火の粉 */}
        {SPARKS.map((s, i) => (
          <circle
            key={i}
            cx="1200"
            cy="232"
            r="1.5"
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
              color={TENT_COLORS[i % TENT_COLORS.length]}
              slot={TENT_SLOTS[i]}
              lit={p.dark}
              flagDelay={i * 0.4}
            />
          ))
      ) : (
        canCreate && (
          <Tent href="/guilds/new" label="ギルドを作る" slot={TENT_SLOTS[0]} lit={p.dark} empty />
        )
      )}
    </section>
  );
}

/** 歩く人（右向き。足もとが原点） */
function Camper({
  shirt,
  carry,
  lantern,
}: {
  shirt: string;
  carry: Walker["carry"];
  lantern: boolean;
}) {
  return (
    <g>
      <ellipse cx="0" cy="0.5" rx="5" ry="1.2" fill="#000000" opacity="0.15" />
      <line
        x1="0"
        y1="-8"
        x2="0"
        y2="0"
        stroke="#3b3a36"
        strokeWidth="2"
        strokeLinecap="round"
        className="vs-leg"
      />
      <line
        x1="0"
        y1="-8"
        x2="0"
        y2="0"
        stroke="#4a4842"
        strokeWidth="2"
        strokeLinecap="round"
        className="vs-leg"
        style={{ animationDelay: "-0.35s" }}
      />
      <g className="vs-bob">
        {carry === "pack" && (
          <rect x="-5.8" y="-16" width="3.8" height="7.5" rx="1.2" fill="#8a5a44" />
        )}
        <rect x="-2.6" y="-16.5" width="5.2" height="9.5" rx="2.2" fill={shirt} />
        <circle cx="0" cy="-19.6" r="2.7" fill="#e8c39e" />
        <path d="M-2.9 -20.4 Q0 -24 2.9 -20.4 Z" fill="#3b3a36" />
        {carry === "wood" && (
          <g fill="#7d5434">
            <rect x="0.5" y="-13.2" width="7" height="1.8" rx="0.9" />
            <rect x="0.8" y="-11.4" width="6.6" height="1.8" rx="0.9" />
          </g>
        )}
        {lantern && carry !== "wood" && (
          <g>
            <circle cx="4.2" cy="-8.5" r="7" fill="#ffd98a" opacity="0.18" />
            <circle cx="4.2" cy="-8.5" r="1.6" fill="#ffd98a" className="vs-lamp" />
          </g>
        )}
      </g>
    </g>
  );
}

/** 一緒に歩く犬 */
function Dog() {
  return (
    <g>
      <line
        x1="-2.4"
        y1="-2.6"
        x2="-2.4"
        y2="0"
        stroke="#6b4f36"
        strokeWidth="1.2"
        className="vs-leg"
      />
      <line
        x1="2"
        y1="-2.6"
        x2="2"
        y2="0"
        stroke="#6b4f36"
        strokeWidth="1.2"
        className="vs-leg"
        style={{ animationDelay: "-0.35s" }}
      />
      <g className="vs-bob">
        <ellipse cx="0" cy="-3.6" rx="3.8" ry="1.9" fill="#8a6a4a" />
        <circle cx="3.8" cy="-5.4" r="1.6" fill="#8a6a4a" />
        <path d="M-3.6 -4.2 L-5.4 -6.4" stroke="#8a6a4a" strokeWidth="1" strokeLinecap="round" />
      </g>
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
      style={{ left: `calc(50% + ${slot.x}px)`, bottom: slot.bottom, width: 96 * slot.scale }}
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
            <path
              d="M40 30 V46 M32 38 H48"
              stroke={lit ? "#faf8f3" : "#2F4A3A"}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <line x1="40" y1="10" x2="40" y2="1" stroke="#5b4a2c" strokeWidth="1.4" />
            <path
              className="vs-flag"
              style={{ animationDelay: `${flagDelay}s` }}
              d="M40.5 1.5 L50 4 L40.5 6.5 Z"
              fill="#C8743A"
            />
            <path d="M5 56 L40 10 L75 56 Z" fill={color} />
            <path d="M40 10 L75 56 L40 56 Z" fill="#000000" opacity="0.16" />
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

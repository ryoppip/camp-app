// 日程調整の計算（画面・サーバーの両方で使う。時刻の取得はしない純粋な関数）
// 日付は DB と同じ 'YYYY-MM-DD' 文字列で扱い、タイムゾーンのずれを避けるため UTC で計算する。

import type { Enums } from "@/types/database";

export type DateAnswer = Enums<"date_answer">;

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

export type YMD = { y: number; m: number; d: number };

export function parseYmd(value: string): YMD {
  const [y, m, d] = value.split("-").map(Number);
  return { y, m, d };
}

export function toYmdString({ y, m, d }: YMD): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function toUtc({ y, m, d }: YMD): Date {
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(date: Date): YMD {
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

export function addDays(value: string, days: number): string {
  const date = toUtc(parseYmd(value));
  date.setUTCDate(date.getUTCDate() + days);
  return toYmdString(fromUtc(date));
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function weekdayOf(value: string): number {
  return toUtc(parseYmd(value)).getUTCDay();
}

/** 1/9(土) */
export function formatDay(value: string): string {
  const { m, d } = parseYmd(value);
  return `${m}/${d}(${WEEKDAYS[weekdayOf(value)]})`;
}

/** 1/9(土)〜1/10(日)。同じ日なら1日だけ */
export function formatRange(start: string | null, end: string | null): string {
  if (!start) return "";
  if (!end || end === start) return formatDay(start);
  return `${formatDay(start)}〜${formatDay(end)}`;
}

/** 2027年1月9日(土)〜10日(日) のような、決定した日程の表示 */
export function formatDecided(start: string, end: string | null): string {
  const s = parseYmd(start);
  const head = `${s.y}年${s.m}月${s.d}日(${WEEKDAYS[weekdayOf(start)]})`;
  if (!end || end === start) return head;
  const e = parseYmd(end);
  const tail =
    e.y !== s.y
      ? `${e.y}年${e.m}月${e.d}日`
      : e.m !== s.m
        ? `${e.m}月${e.d}日`
        : `${e.d}日`;
  return `${head}〜${tail}(${WEEKDAYS[weekdayOf(end)]})`;
}

/** 泊数（1/9〜1/10 なら1泊2日） */
export function formatNights(start: string, end: string | null): string {
  if (!end || end === start) return "日帰り";
  const nights = Math.round(
    (toUtc(parseYmd(end)).getTime() - toUtc(parseYmd(start)).getTime()) / 86_400_000,
  );
  return `${nights}泊${nights + 1}日`;
}

export type PeriodDraft = {
  label: string;
  start_date: string | null;
  end_date: string | null;
};

/**
 * 今日から見て次の「◯月前半 / ◯月後半」を count 個作る。
 * 前半 = 1〜15日、後半 = 16日〜月末。今が前半ならその月の後半から始める。
 */
export function halfMonthPeriods(today: YMD, count = 6): PeriodDraft[] {
  let { y, m } = today;
  let firstHalf = today.d > 15; // 今が後半なら翌月の前半から
  if (firstHalf) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  const periods: PeriodDraft[] = [];
  for (let i = 0; i < count; i++) {
    const start = firstHalf ? 1 : 16;
    const end = firstHalf ? 15 : daysInMonth(y, m);
    periods.push({
      label: `${m}月${firstHalf ? "前半" : "後半"}`,
      start_date: toYmdString({ y, m, d: start }),
      end_date: toYmdString({ y, m, d: end }),
    });
    if (!firstHalf) {
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
    firstHalf = !firstHalf;
  }
  return periods;
}

/** 期間の中の週末（土〜日の1泊2日）を候補として挙げる */
export function weekendSuggestions(start: string, end: string): PeriodDraft[] {
  const result: PeriodDraft[] = [];
  let day = start;
  // 土曜日まで進める
  while (weekdayOf(day) !== 6 && day <= end) day = addDays(day, 1);
  while (day <= end) {
    const sunday = addDays(day, 1);
    result.push({ label: formatRange(day, sunday), start_date: day, end_date: sunday });
    day = addDays(day, 7);
  }
  return result;
}

// ---------------------------------------------------------------------
// 集計
// ---------------------------------------------------------------------

export type TallyMember = { userId: string; attendance: Enums<"attendance_status"> };
export type TallyResponse = { candidateId: string; userId: string; answer: DateAnswer };

export type CandidateTally = {
  candidateId: string;
  yes: string[];
  maybe: string[];
  no: string[];
  unanswered: string[];
  /** ◎ = 2点、△ = 1点 */
  score: number;
  isTop: boolean;
};

/**
 * 候補ごとに回答を集計する。
 * 回答の対象は「不参加」にしていない参加者。不参加の人の回答は数えない。
 */
export function tallyCandidates(
  candidateIds: string[],
  members: TallyMember[],
  responses: TallyResponse[],
): CandidateTally[] {
  const respondents = members.filter((m) => m.attendance !== "not_going").map((m) => m.userId);
  const respondentSet = new Set(respondents);

  const tallies = candidateIds.map((candidateId) => {
    const answers = new Map<string, DateAnswer>();
    for (const r of responses) {
      if (r.candidateId === candidateId && respondentSet.has(r.userId)) {
        answers.set(r.userId, r.answer);
      }
    }
    const pick = (a: DateAnswer) => respondents.filter((id) => answers.get(id) === a);
    const yes = pick("yes");
    const maybe = pick("maybe");
    return {
      candidateId,
      yes,
      maybe,
      no: pick("no"),
      unanswered: respondents.filter((id) => !answers.has(id)),
      score: yes.length * 2 + maybe.length,
      isTop: false,
    };
  });

  const best = Math.max(0, ...tallies.map((t) => t.score));
  if (best > 0) {
    for (const t of tallies) t.isTop = t.score === best;
  }
  return tallies;
}

export const ANSWER_LABEL: Record<DateAnswer, { symbol: string; text: string }> = {
  yes: { symbol: "◎", text: "参加できる" },
  maybe: { symbol: "△", text: "予定次第" },
  no: { symbol: "×", text: "参加できない" },
};

/** 期間から村の名前の例を作る（例：2027 春キャンプ） */
export function suggestVillageName(start: string | null, fallbackYear: number): string {
  if (!start) return `${fallbackYear} キャンプ`;
  const { y, m } = parseYmd(start);
  const season = m >= 3 && m <= 5 ? "春" : m >= 6 && m <= 8 ? "夏" : m >= 9 && m <= 11 ? "秋" : "冬";
  // 1〜2月の冬は前年から続く冬とせず、その年の冬とする
  return `${y} ${season}キャンプ`;
}

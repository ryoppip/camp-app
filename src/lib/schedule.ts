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
    e.y !== s.y ? `${e.y}年${e.m}月${e.d}日` : e.m !== s.m ? `${e.m}月${e.d}日` : `${e.d}日`;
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

export type TallyMember = { userId: string };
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
 * 回答の対象はクエストを受注している人。受注を取り消した人の回答は数えない。
 */
export function tallyCandidates(
  candidateIds: string[],
  members: TallyMember[],
  responses: TallyResponse[],
): CandidateTally[] {
  const respondents = members.map((m) => m.userId);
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

/** 期間からクエスト名の例を作る（例：2027 春キャンプ） */
export function suggestQuestTitle(start: string | null, fallbackYear: number): string {
  if (!start) return `${fallbackYear} キャンプ`;
  const { y, m } = parseYmd(start);
  const season =
    m >= 3 && m <= 5 ? "春" : m >= 6 && m <= 8 ? "夏" : m >= 9 && m <= 11 ? "秋" : "冬";
  // 1〜2月の冬は前年から続く冬とせず、その年の冬とする
  return `${y} ${season}キャンプ`;
}

// ---------------------------------------------------------------------
// 期間の選択肢（「1月」「1月前半」「1月後半」）と、行けない日の集計
// ---------------------------------------------------------------------

/** 日程の候補（期間）は最大 4 つ */
export const MAX_PERIODS = 4;

/**
 * 依頼主が選べる期間の選択肢。今日から months か月分の「◯月」「◯月前半」「◯月後半」。
 * すでに始まっている期間は出さない（今月の「◯月」、16日以降なら今月の「前半」も）。
 */
export function periodOptions(today: YMD, months = 6): PeriodDraft[] {
  const options: PeriodDraft[] = [];
  let { y, m } = today;
  for (let i = 0; i < months; i++) {
    const last = daysInMonth(y, m);
    const current = i === 0;
    if (!current || today.d === 1) {
      options.push({
        label: `${m}月`,
        start_date: toYmdString({ y, m, d: 1 }),
        end_date: toYmdString({ y, m, d: last }),
      });
    }
    if (!current || today.d <= 1) {
      options.push({
        label: `${m}月前半`,
        start_date: toYmdString({ y, m, d: 1 }),
        end_date: toYmdString({ y, m, d: 15 }),
      });
    }
    if (!current || today.d <= 16) {
      options.push({
        label: `${m}月後半`,
        start_date: toYmdString({ y, m, d: 16 }),
        end_date: toYmdString({ y, m, d: last }),
      });
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return options;
}

/** start〜end の日付を並べる */
export function daysBetween(start: string, end: string | null): string[] {
  const days: string[] = [];
  const last = end ?? start;
  for (let d = start; d <= last && days.length < 62; d = addDays(d, 1)) days.push(d);
  return days;
}

/** 回答 1 件（候補・人・◎△×・行けない日） */
export type DayResponse = {
  candidateId: string;
  userId: string;
  answer: DateAnswer;
  ngDates: string[];
};

export type DayAvailability = {
  date: string;
  /** その日に行ける人（◎）／ 予定次第で行ける人（△）／ 行けない日に入れた人 */
  yes: string[];
  maybe: string[];
  ng: string[];
};

/** 期間の中の日ごとに、行ける人を数える。× と未回答の人はどの日にも数えない */
export function dayAvailability(
  candidate: { id: string; startDate: string | null; endDate: string | null },
  memberIds: string[],
  responses: DayResponse[],
): DayAvailability[] {
  if (!candidate.startDate) return [];
  const members = new Set(memberIds);
  const mine = responses.filter((r) => r.candidateId === candidate.id && members.has(r.userId));
  return daysBetween(candidate.startDate, candidate.endDate).map((date) => {
    const day: DayAvailability = { date, yes: [], maybe: [], ng: [] };
    for (const r of mine) {
      if (r.answer === "no") continue;
      if (r.ngDates.includes(date)) day.ng.push(r.userId);
      else if (r.answer === "yes") day.yes.push(r.userId);
      else day.maybe.push(r.userId);
    }
    return day;
  });
}

/**
 * start〜end の全日程に行ける人。どの日も、その日を含む期間に ◎ か △ で答え、
 * 行けない日に入れていない人を数える（△ が 1 日でもあれば maybe）。
 */
export function rangeAvailability(
  start: string,
  end: string,
  candidates: { id: string; startDate: string | null; endDate: string | null }[],
  memberIds: string[],
  responses: DayResponse[],
): { yes: string[]; maybe: string[] } {
  const days = daysBetween(start, end);
  const yes: string[] = [];
  const maybe: string[] = [];
  for (const userId of memberIds) {
    let level: "yes" | "maybe" | null = "yes";
    for (const day of days) {
      const ok = responses.find((r) => {
        if (r.userId !== userId || r.answer === "no" || r.ngDates.includes(day)) return false;
        const c = candidates.find((c) => c.id === r.candidateId);
        return Boolean(c?.startDate && c.startDate <= day && day <= (c.endDate ?? c.startDate));
      });
      if (!ok) {
        level = null;
        break;
      }
      if (ok.answer === "maybe") level = "maybe";
    }
    if (level === "yes") yes.push(userId);
    else if (level === "maybe") maybe.push(userId);
  }
  return { yes, maybe };
}

/** カレンダー表示用：日付を週ごと（日曜始まり）に並べる。期間外は null */
export function calendarWeeks(days: string[]): (string | null)[][] {
  if (days.length === 0) return [];
  const cells: (string | null)[] = Array(weekdayOf(days[0])).fill(null);
  cells.push(...days);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export { WEEKDAYS };

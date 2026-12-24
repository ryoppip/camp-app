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
// 行けない日の集計
// ---------------------------------------------------------------------

/** 日程の候補（期間）は最大 5 つ（ボタンで選ぶ 4 つ＋自由に書く 1 つ） */
export const MAX_PERIODS = 5;

/** 貼り出すとき、ボタンで選べる候補の数 */
export const PRESET_PERIODS = 4;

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
  /** この期間に × と答えた人（どの日も行けない） */
  no: string[];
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
    const day: DayAvailability = { date, yes: [], maybe: [], ng: [], no: [] };
    for (const r of mine) {
      if (r.answer === "no") {
        day.no.push(r.userId);
        continue;
      }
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

export type RangeSuggestion = {
  start: string;
  end: string;
  /** 全日程に ◎ で行ける人 / △ が混ざる人 */
  yes: string[];
  maybe: string[];
  /** 土日・祝日の日数 */
  offDays: number;
};

/**
 * 集計から、決めやすい日程（nights 泊。日帰りは 0）を良い順に出す。
 * 候補の期間の中で、全日程に行ける人（◎ = 2点、△ = 1点）が多い順、同じなら土日・祝日が多い順、
 * それも同じなら早い順。重なる日程は出さない。今日より前の日は除く。
 */
export function suggestRanges(
  candidates: { id: string; startDate: string | null; endDate: string | null }[],
  memberIds: string[],
  responses: DayResponse[],
  nights: number,
  today: string,
  limit = 3,
): RangeSuggestion[] {
  const daySet = new Set<string>();
  for (const c of candidates) {
    if (!c.startDate) continue;
    for (const d of daysBetween(c.startDate, c.endDate)) if (d >= today) daySet.add(d);
  }
  const all: (RangeSuggestion & { score: number })[] = [];
  for (const start of [...daySet].sort()) {
    const end = addDays(start, nights);
    const days = daysBetween(start, end);
    if (!days.every((d) => daySet.has(d))) continue;
    const { yes, maybe } = rangeAvailability(start, end, candidates, memberIds, responses);
    if (yes.length + maybe.length === 0) continue;
    all.push({
      start,
      end,
      yes,
      maybe,
      offDays: days.filter(isDayOff).length,
      score: yes.length * 2 + maybe.length,
    });
  }
  all.sort((a, b) => b.score - a.score || b.offDays - a.offDays || a.start.localeCompare(b.start));
  const picked: RangeSuggestion[] = [];
  for (const r of all) {
    if (picked.some((p) => r.start <= p.end && p.start <= r.end)) continue;
    picked.push({ start: r.start, end: r.end, yes: r.yes, maybe: r.maybe, offDays: r.offDays });
    if (picked.length >= limit) break;
  }
  return picked;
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

/**
 * 「2月」「2月前半」「2月後半」「2月上旬/中旬/下旬」から日付の範囲を作る。
 * 今日より前の月なら翌年とみなす。当てはまらなければ null。
 */
export function datesFromLabel(
  label: string,
  today: YMD,
): { start_date: string; end_date: string } | null {
  const text = label
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const match = /^(\d{1,2})月(前半|後半|上旬|中旬|下旬)?$/.exec(text);
  if (!match) return null;
  const m = Number(match[1]);
  if (m < 1 || m > 12) return null;
  const y = m < today.m ? today.y + 1 : today.y;
  const last = daysInMonth(y, m);
  const [from, to] = (
    {
      前半: [1, 15],
      後半: [16, last],
      上旬: [1, 10],
      中旬: [11, 20],
      下旬: [21, last],
    } as Record<string, [number, number]>
  )[match[2] ?? ""] ?? [1, last];
  return { start_date: toYmdString({ y, m, d: from }), end_date: toYmdString({ y, m, d: to }) };
}

// ---------------------------------------------------------------------
// 日本の祝日（振替休日・国民の休日を含む。2020 年以降の決まり）
// ---------------------------------------------------------------------

const holidayCache = new Map<number, Set<string>>();

/** その年の n 番目の月曜日 */
function nthMonday(y: number, m: number, n: number): number {
  const first = weekdayOf(toYmdString({ y, m, d: 1 }));
  return 1 + ((8 - first) % 7) + (n - 1) * 7;
}

function holidaysOf(y: number): Set<string> {
  const cached = holidayCache.get(y);
  if (cached) return cached;
  const base = Math.floor((y - 1980) / 4);
  const spring = Math.floor(20.8431 + 0.242194 * (y - 1980) - base);
  const autumn = Math.floor(23.2488 + 0.242194 * (y - 1980) - base);
  const days: [number, number][] = [
    [1, 1],
    [1, nthMonday(y, 1, 2)],
    [2, 11],
    [2, 23],
    [3, spring],
    [4, 29],
    [5, 3],
    [5, 4],
    [5, 5],
    [7, nthMonday(y, 7, 3)],
    [8, 11],
    [9, nthMonday(y, 9, 3)],
    [9, autumn],
    [10, nthMonday(y, 10, 2)],
    [11, 3],
    [11, 23],
  ];
  const set = new Set(days.map(([m, d]) => toYmdString({ y, m, d })));
  // 国民の休日：祝日にはさまれた平日
  for (const day of [...set]) {
    const next = addDays(day, 1);
    if (!set.has(next) && set.has(addDays(day, 2)) && weekdayOf(next) !== 0) set.add(next);
  }
  // 振替休日：日曜の祝日の後の、最初の祝日でない日
  for (const day of [...set].sort()) {
    if (weekdayOf(day) !== 0) continue;
    let d = addDays(day, 1);
    while (set.has(d)) d = addDays(d, 1);
    set.add(d);
  }
  holidayCache.set(y, set);
  return set;
}

/** 土日・祝日なら true */
export function isDayOff(date: string): boolean {
  const w = weekdayOf(date);
  return w === 0 || w === 6 || holidaysOf(parseYmd(date).y).has(date);
}

// ---------------------------------------------------------------------
// 日程調整の回答の期限（目安。過ぎても回答はできる）
// ---------------------------------------------------------------------

/** 期限を選ぶときの早見（今日から何日後か） */
export const DEADLINE_PRESETS = [
  { days: 3, label: "3日後" },
  { days: 7, label: "1週間後" },
  { days: 14, label: "2週間後" },
] as const;

/** 期限まであと何日か（今日が期限なら 0、過ぎていればマイナス） */
export function daysUntil(today: string, deadline: string): number {
  const diff = toUtc(parseYmd(deadline)).getTime() - toUtc(parseYmd(today)).getTime();
  return Math.round(diff / 86_400_000);
}

/** 画面に出す期限の文（「12/28(月)までに回答してね（あと4日）」など） */
export function deadlineText(deadline: string, today: string): { text: string; past: boolean } {
  const left = daysUntil(today, deadline);
  const day = formatDay(deadline);
  if (left < 0) {
    return { text: `回答の期限（${day}）を過ぎました。まだの人も今から回答できます`, past: true };
  }
  if (left === 0) return { text: `今日 ${day} が回答の期限です`, past: false };
  return { text: `${day}までに回答してね（あと${left}日）`, past: false };
}

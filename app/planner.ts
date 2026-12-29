import type { Word, Deck } from "./model.ts";

export interface Memory {
  word: Word;
  first: string;
  last: string;
  due: string;
  days: number;
  stage: number;
  log?: string[];
  tests: number;
  errors: number;
  tested?: string;
  outcome?: number;
}
export type Round = {
  uid: string;
  date: string;
  mode: "daily" | "extra" | "review" | "browse";
  title: string;
  words: Word[];
  order: number[];
  studyAt: number;
  quizAt: number;
  scores: number[];
  seen: boolean[];
  old: boolean[];
  revealed: boolean[];
  completed: boolean;
};
export interface Profile {
  version: 3;
  current: string;
  custom: Deck[];
  favorites: Word[];
  wrong: Word[];
  goal: number;
  percent: number;
  records: Record<string, Memory>;
  rounds: Record<string, Round>;
  past: { book: string; round: Round }[];
}
export const fresh = (): Profile => ({
  version: 3,
  current: "cet6",
  custom: [],
  favorites: [],
  wrong: [],
  goal: 20,
  percent: 70,
  records: {},
  rounds: {},
  past: [],
});
export function dateKey(day = new Date()) {
  return [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, "0"),
    String(day.getDate()).padStart(2, "0"),
  ].join("-");
}
function plus(date: string, days: number) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + days);
  return dateKey(d);
}
export function key(w: Word) {
  return (
    "w:" +
    w.w
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/’/g, "'")
      .replace(/\s+/g, " ")
  );
}
export function has(words: Word[], w: Word) {
  return words.some((v) => key(v) === key(w));
}
export function flip(words: Word[], w: Word) {
  return has(words, w) ? words.filter((v) => key(v) !== key(w)) : [w, ...words];
}
export function uniqueId() {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("")
  );
}
function shuffle<T>(items: T[]) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
export function stats(p: Profile, date: string) {
  let added = 0,
    reviews = 0;
  for (const x of Object.values(p.records)) {
    if (x.last === date) {
      if (x.first === date) added++;
      else reviews++;
    }
  }
  return { added, reviews, total: added + reviews };
}
export function makeRound(
  p: Profile,
  words: Word[],
  mode: Round["mode"],
  date: string,
  title: string,
  at = 0,
): Round {
  if (!words.length) throw Error("没有可练习的单词");
  const order = shuffle(words.map((_, i) => i));
  if (order.length > 1 && order[0] === words.length - 1)
    [order[0], order[1]] = [order[1], order[0]];
  return {
    uid: uniqueId(),
    date,
    mode,
    title,
    words,
    order,
    studyAt: at,
    quizAt: 0,
    completed: false,
    scores: words.map(() => -1),
    seen: words.map(() => false),
    old: words.map((w) => !!p.records[key(w)]),
    revealed: words.map(() => false),
  };
}
export function daily(
  p: Profile,
  book: Deck,
  date: string,
  extra = false,
  skip: Word[] = [],
): Round {
  const done = stats(p, date);
  const remaining =
    extra || done.total >= p.goal ? p.goal : p.goal - done.total;
  const size = Math.min(remaining, book.words.length);
  const planned = Math.round((p.goal * p.percent) / 100);
  const quota = Math.min(
    size,
    Math.max(0, extra || done.total >= p.goal ? planned : planned - done.added),
  );
  const last = new Set(skip.map(key)),
    mistakes = new Set(p.wrong.map(key));
  const unseen: Word[] = [],
    review: Word[] = [],
    used: Word[] = [];
  for (const w of shuffle(book.words)) {
    const m = p.records[key(w)];
    if (!m) unseen.push(w);
    else if (m.last === date) used.push(w);
    else review.push(w);
  }
  const bucket = (w: Word) => {
    const m = p.records[key(w)];
    return (
      (last.has(key(w)) ? 4 : 0) +
      (m.due <= date ? 0 : 2) +
      (mistakes.has(key(w)) ? 0 : 1)
    );
  };
  const later = (a: Word, b: Word) =>
    Number(last.has(key(a))) - Number(last.has(key(b)));
  unseen.sort(later);
  used.sort(later);
  review.sort(
    (a, b) =>
      bucket(a) - bucket(b) ||
      p.records[key(a)].due.localeCompare(p.records[key(b)].due),
  );
  // Never consume a previously unseen item merely by planning it.
  const n = Math.min(unseen.length, Math.max(quota, size - review.length));
  const result = [...unseen.slice(0, n), ...review.slice(0, size - n)];
  if (result.length < size) result.push(...used.slice(0, size - result.length));
  const bonus = extra || done.total >= p.goal;
  return makeRound(
    p,
    shuffle(result),
    bonus ? "extra" : "daily",
    date,
    bonus ? "加练" : "今日计划",
  );
}
export function storeRound(
  p: Profile,
  id: string,
  round: Round,
  archive = false,
): Profile {
  const before = p.rounds[id];
  const past =
    archive && before && before.uid !== round.uid
      ? [
          { book: id, round: before },
          ...p.past.filter(
            (x) => x.round.uid !== before.uid && x.round.uid !== round.uid,
          ),
        ].slice(0, 24)
      : p.past;
  return { ...p, current: id, rounds: { ...p.rounds, [id]: round }, past };
}
export function track(
  p: Profile,
  w: Word,
  date: string,
  score?: number,
): Profile {
  const id = key(w),
    prev = p.records[id];
  if (prev?.last === date && score === undefined) return p;
  const row: Memory = prev
    ? { ...prev }
    : {
        word: w,
        first: date,
        last: date,
        due: plus(date, 1),
        stage: 0,
        days: 1,
        tests: 0,
        errors: 0,
      };
  if (row.last !== date) row.days++;
  row.log = Array.from(new Set([...(row.log || [row.first]), date]));
  row.last = date;
  if (score !== undefined) {
    row.tests++;
    row.outcome = score;
    if (score !== 1) {
      row.stage = 0;
      row.errors++;
    } else if (row.tested !== date) row.stage = Math.min(row.stage + 1, 6);
    row.due = plus(date, [1, 1, 2, 4, 7, 15, 30][row.stage]);
    row.tested = date;
  }
  return { ...p, records: { ...p.records, [id]: row } };
}
export function seen(p: Profile, round: Round, index: number, date: string) {
  const flags = round.seen.slice();
  flags[index] = true;
  return storeRound(track(p, round.words[index], date), p.current, {
    ...round,
    seen: flags,
  });
}
export function answer(
  p: Profile,
  r: Round,
  at: number,
  score: number,
  date: string,
  finish: boolean,
): Profile {
  const i = r.order[at];
  const w = r.words[i];
  const scores = r.scores.slice(),
    revealed = r.revealed.slice();
  const first = scores[at] === -1;
  if (score !== 1) revealed[at] = true;
  const code = score === 1 && revealed[at] ? 2 : score;
  scores[at] = code;
  const retryDay = p.records[key(w)]?.tested !== date;
  let result = first || retryDay ? track(p, w, date, code) : p;
  if ((first || retryDay) && code !== 1 && !has(result.wrong, w))
    result = { ...result, wrong: [w, ...result.wrong] };
  let quizAt = at;
  if (finish) {
    const next = scores.findIndex((s, index) => index > at && s < 0);
    quizAt = next >= 0 ? next : scores.indexOf(-1);
  }
  return storeRound(result, p.current, {
    ...r,
    scores,
    revealed,
    quizAt: quizAt < 0 ? at : quizAt,
    completed: quizAt < 0,
  });
}
export function restart(r: Round): Round {
  return {
    ...r,
    quizAt: 0,
    order: shuffle(r.order),
    scores: r.scores.map(() => -1),
    revealed: r.revealed.map(() => false),
    completed: false,
  };
}

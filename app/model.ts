export type Word = {
  w: string;
  m: string;
  p: string;
  ipa: string;
  ex?: string;
};
export type Deck = { id: string; name: string; words: Word[] };
export type Books = { decks: Deck[]; dict: Map<string, Word> };
export const labels: Record<string, string> = {
  cet6: "大学英语六级",
  ielts: "雅思词汇",
  cet4: "大学英语四级",
  ky: "考研英语",
  toefl: "托福词汇",
  gre: "GRE 词汇",
};
export function makeBooks(json: {
  words: Word[];
  decks: Record<string, string[]>;
}): Books {
  const dict = new Map(json.words.map((w) => [w.w, w]));
  return {
    dict,
    decks: Object.entries(labels).map(([id, name]) => ({
      id,
      name,
      words: json.decks[id].map((w) => dict.get(w)!),
    })),
  };
}
export const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9]/g, "");
export const matches = (s: string, w: Word) =>
  !!normalize(s) && normalize(s) === normalize(w.w);
function cells(line: string) {
  const sep = line.includes("\t")
    ? "\t"
    : line.includes(",")
      ? ","
      : line.includes("，")
        ? "，"
        : "";
  if (!sep)
    return (
      line
        .match(/^(.+?)\s+(?=(?:[a-z]{1,6}\.\s*)?[\u3400-\u9fff])(.+)$/i)
        ?.slice(1) ?? [line]
    );
  let quoted = false,
    cell = "";
  const row: string[] = [];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === sep) {
      row.push(cell.trim());
      cell = "";
    } else cell += c;
  }
  return [...row, cell.trim()];
}
export function parseWords(raw: string, dict: Map<string, Word>) {
  const seen = new Set<string>();
  const words: Word[] = [];
  let dup = 0,
    bad = 0,
    listen = 0;
  for (const line of raw.replace(/^\uFEFF/, "").split(/\r\n?|\n/g)) {
    if (!line.trim()) continue;
    const [w, ...rest] = cells(line.trim());
    if (
      !words.length &&
      /^(word|english|term|单词|英文|英语|英文单词)$/i.test(w) &&
      rest.length &&
      /^(meaning|中文|释义|翻译|中文释义|translation|chinese|definition)$/i.test(
        rest[0],
      )
    )
      continue;
    let m = rest.join("，").trim();
    if (!/^[A-Za-z][A-Za-z'’. -]{0,79}$/.test(w) || m.length > 180) {
      bad++;
      continue;
    }
    const k = w.toLowerCase();
    if (seen.has(k)) {
      dup++;
      continue;
    }
    seen.add(k);
    const found = dict.get(k);
    let p = "";
    if (!m && found) {
      m = found.m;
      p = found.p;
    } else if (m) {
      const prefix = m.match(/^([a-z]{1,6}\.)\s*(.+)$/i);
      if (prefix) {
        p = prefix[1];
        m = prefix[2];
      }
    }
    if (!m) listen++;
    words.push({
      w,
      m,
      p,
      ipa: found?.ipa || "",
      ...(found?.ex ? { ex: found.ex } : {}),
    });
  }
  return { words, dup, bad, listen };
}
export function summarize(words: Word[], scores: number[]) {
  const missed = words.filter((_, i) => scores[i] !== 1);
  const correct = scores.filter((s) => s === 1).length;
  return {
    missed,
    correct,
    skipped: scores.filter((s) => s === 0).length,
    percent: Math.round((100 * correct) / Math.max(words.length, 1)),
  };
}

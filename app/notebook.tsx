import { useState } from "react";
import {
  X,
  BookX,
  BookCheck,
  Star,
  Search,
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  Shuffle,
  RotateCcw,
} from "lucide-react";
import { key, stats, has, type Profile, type Round } from "./planner";
import type { Deck, Word, Books } from "./model";
export function Head({ name, back }: { name: string; back: () => void }) {
  return (
    <div className="head">
      <h1>{name}</h1>
      <button className="icon" aria-label="返回" onClick={back}>
        <X />
      </button>
    </div>
  );
}
export function Plan({
  p,
  deck,
  date,
  back,
  apply,
}: {
  p: Profile;
  deck: Deck;
  date: string;
  back: () => void;
  apply: (n: number, ratio: number) => void;
}) {
  const [total, set] = useState(String(p.goal)),
    [percent, range] = useState(p.percent);
  const n = Number(total),
    ok = Number.isInteger(n) && n > 0 && n <= 300;
  const added = ok ? Math.round((n * percent) / 100) : 0;
  const remaining = deck.words.filter((w) => !p.records[key(w)]).length;
  const done = stats(p, date);
  return (
    <section className="section narrow">
      <Head name="每日计划" back={back} />
      <form
        className="plan"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) apply(n, percent);
        }}
      >
        <div className="planTitle">
          <strong>{deck.name}</strong>
          <span>还剩 {remaining.toLocaleString()} 个新词</span>
        </div>
        <p className="helper">
          今天已学 {done.added} 个新词，复习 {done.reviews} 个旧词。
        </p>
        <label>
          每日总词数
          <input
            type="number"
            required
            min={1}
            max={300}
            inputMode="numeric"
            value={total}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <div className="quick">
          {[10, 20, 30, 50, 100].map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={x === n}
              onClick={() => set(String(x))}
            >
              {x}
            </button>
          ))}
        </div>
        <div className="planTitle">
          <strong>新词 {percent}%</strong>
          <strong>复习 {100 - percent}%</strong>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          aria-label="新词比例"
          value={percent}
          onChange={(e) => range(Number(e.target.value))}
        />
        {ok ? (
          <div className="mix">
            <span>
              每天新学 <b>{added}</b> 个
            </span>
            <span>
              复习 <b>{n - added}</b> 个
            </span>
          </div>
        ) : (
          <p className="error">请输入 1 到 300 的整数。</p>
        )}
        <p className="helper">
          {remaining && added
            ? "按目前的新词额度，约需 " +
              Math.ceil(remaining / added) +
              " 天学完剩余新词。"
            : ""}
          新词从未学过的单词里随机抽取，复习优先安排到期词和错题。一类不足时由另一类补齐，同组不重复。
        </p>
        <p className="helper">
          保存时保留今天的学习记录，按剩余额度重新组词。已达标后可继续加练。
        </p>
        <button className="yellow full" disabled={!ok}>
          保存计划
        </button>
      </form>
    </section>
  );
}
function Filter({ value, set }: { value: string; set: (s: string) => void }) {
  return (
    <div className="search">
      <Search size={19} />
      <input
        type="search"
        value={value}
        placeholder="搜索单词或释义"
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
const matches = (w: Word, s: string) =>
  (w.w + " " + w.m).toLowerCase().includes(s.trim().toLowerCase());
function Pages({
  page,
  count,
  set,
}: {
  page: number;
  count: number;
  set: (x: number) => void;
}) {
  return count > 1 ? (
    <div className="pager">
      <button disabled={!page} onClick={() => set(page - 1)}>
        <ChevronLeft size={18} />
        上一组
      </button>
      <label>
        <input
          key={page}
          aria-label="跳转到第几组"
          type="number"
          min={1}
          max={count}
          defaultValue={page + 1}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const n = Number(e.target.value);
            if (Number.isInteger(n) && n >= 1 && n <= count) set(n - 1);
            else e.target.value = String(page + 1);
          }}
        />{" "}
        / {count}
      </label>
      <button disabled={page === count - 1} onClick={() => set(page + 1)}>
        下一组
        <ChevronRight size={18} />
      </button>
    </div>
  ) : null;
}
type Common = {
  p: Profile;
  deck: Deck;
  date: string;
  back: () => void;
  practice: (
    words: Word[],
    at: number,
    title: string,
    mode: "browse" | "review",
  ) => void;
  wrong: (w: Word) => void;
};
export function Group({
  p,
  deck,
  date,
  back,
  practice,
  wrong,
  quiz,
  jump,
  resume,
  shuffle,
}: {
  quiz: boolean;
  jump: (at: number) => void;
  resume: (r: Round) => void;
  shuffle: () => void;
} & Common) {
  const [section, show] = useState(0),
    [page, move] = useState(0),
    [q, set] = useState("");
  const r = p.rounds[p.current];
  const all = deck.words.filter((w) => matches(w, q));
  const group = all.slice(page * p.goal, (page + 1) * p.goal);
  const previous = p.past.filter((x) => x.book === deck.id);
  const grouped = quiz ? r.order.map((i) => r.words[i]) : r.words;
  const list = section === 0 ? grouped : group;
  const mistakes = new Set(p.wrong.map(key));
  return (
    <section className="section narrow">
      <Head name={deck.name} back={back} />
      <div className="segments">
        {["本组词单", "全部单词", "最近分组"].map((n, i) => (
          <button key={n} aria-pressed={section === i} onClick={() => show(i)}>
            {n}
          </button>
        ))}
      </div>
      {section === 0 && (
        <div className="actions">
          <span>
            {r.title} · {r.old.filter((v) => !v).length} 新词 /{" "}
            {r.old.filter(Boolean).length} 旧词
          </span>
          <button onClick={shuffle}>
            <Shuffle size={17} />
            换一组
          </button>
        </div>
      )}
      {section === 1 && (
        <>
          <Filter
            value={q}
            set={(s) => {
              set(s);
              move(0);
            }}
          />
          <div className="actions">
            <span>
              共 {all.length} 词 · 每组 {p.goal} 词
            </span>
            <button
              onClick={() =>
                practice(group, 0, "词库第 " + (page + 1) + " 组", "browse")
              }
              disabled={!group.length}
            >
              学习本组
            </button>
          </div>
          <Pages
            page={page}
            count={Math.ceil(all.length / p.goal)}
            set={move}
          />
        </>
      )}
      {section === 2 ? (
        <div className="list">
          {!previous.length ? (
            <p className="noRows">换组后，可以在这里找回之前的词单。</p>
          ) : (
            previous.map(({ round: x }) => (
              <button
                className="line row"
                key={x.uid}
                onClick={() => resume(x)}
              >
                <span className="details">
                  <strong>
                    {x.date} · {x.title}
                  </strong>
                  <small>
                    {x.words.length} 词　已学 {x.seen.filter(Boolean).length}
                    　已测 {x.scores.filter((s) => s >= 0).length}
                  </small>
                </span>
                <RotateCcw size={19} />
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="list">
          {!list.length && <p className="noRows">没有匹配的单词</p>}
          {list.map((w, i) => {
            const idx = quiz ? r.order[i] : i;
            const score = quiz ? r.scores[i] : r.scores[r.order.indexOf(i)];
            const blind = quiz && section === 0 && score < 0;
            const label =
              section === 1
                ? p.records[key(w)]
                  ? "已学"
                  : "新词"
                : quiz
                  ? score < 0
                    ? "未测"
                    : score === 1
                      ? "答对"
                      : score === 0
                        ? "跳过"
                        : "待复习"
                  : r.seen[idx]
                    ? "已学"
                    : "未学";
            const selected =
              section === 0 && i === (quiz ? r.quizAt : r.studyAt);
            return (
              <div className={"line " + (selected ? "here" : "")} key={key(w)}>
                <button
                  className="item"
                  onClick={() =>
                    section === 0
                      ? jump(i)
                      : practice(
                          group,
                          i,
                          "词库第 " + (page + 1) + " 组",
                          "browse",
                        )
                  }
                >
                  <span className="serial">
                    {section === 0 ? i + 1 : page * p.goal + i + 1}
                  </span>
                  <span className="details">
                    <strong>{blind ? w.m || "听音跟读" : w.w}</strong>
                    {!blind && <small>{w.m || w.ipa}</small>}
                  </span>
                  <small>{label}</small>
                </button>
                <Wrong active={mistakes.has(key(w))} toggle={() => wrong(w)} />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
function Wrong({ active, toggle }: { active: boolean; toggle: () => void }) {
  return (
    <button
      className={"icon wrong " + (active ? "kept" : "")}
      aria-pressed={active}
      aria-label={active ? "移出错题本" : "加入错题本"}
      onClick={toggle}
    >
      {active ? <BookCheck size={20} /> : <BookX size={20} />}
    </button>
  );
}
export function Notebook({
  p,
  deck,
  date,
  back,
  practice,
  wrong,
  books,
  star,
  initial,
}: { books: Books; star: (w: Word) => void; initial: number } & Common) {
  const [section, setSection] = useState(initial),
    [q, find] = useState(""),
    [page, move] = useState(0),
    [day, filter] = useState("");
  const records = Object.values(p.records),
    sorted = records.sort(
      (a, b) => b.last.localeCompare(a.last) || b.errors - a.errors,
    );
  const dates = [...new Set(records.flatMap((m) => m.log || [m.last]))]
    .sort()
    .reverse();
  const due = records
    .filter((m) => m.due <= date)
    .sort((a, b) => a.due.localeCompare(b.due) || b.errors - a.errors);
  const titles = ["学习记录", "待复习", "错题本", "收藏"];
  const choices =
    section === 4
      ? Array.from(
          new Map(
            [...books.dict.values(), ...p.custom.flatMap((d) => d.words)].map(
              (w) => [key(w), w],
            ),
          ).values(),
        )
      : section === 3
        ? p.favorites
        : section === 2
          ? p.wrong
          : section === 1
            ? due.map((m) => m.word)
            : sorted
                .filter((m) => !day || (m.log || [m.last]).includes(day))
                .map((m) => m.word);
  const words = choices.filter((w) => matches(w, q)),
    size = section === 4 ? 30 : p.goal;
  const pages = Math.ceil(words.length / size);
  const at = Math.min(page, Math.max(0, pages - 1)),
    group = words.slice(at * size, (at + 1) * size);
  const wrongKeys = new Set(p.wrong.map(key));
  function tab(i: number) {
    setSection(i);
    find("");
    filter("");
    move(0);
  }
  return (
    <section className="section narrow">
      <Head
        name={section === 4 ? "添加错题" : "复习"}
        back={section === 4 ? () => tab(2) : back}
      />
      {section !== 4 && (
        <div className="segments reviewTabs">
          {titles.map((n, i) => (
            <button key={n} aria-pressed={section === i} onClick={() => tab(i)}>
              {n}
            </button>
          ))}
        </div>
      )}
      <Filter
        value={q}
        set={(s) => {
          find(s);
          move(0);
        }}
      />
      {section === 0 && dates.length > 0 && (
        <div className="dayFilter">
          <label>
            学习日期
            <input
              type="date"
              value={day}
              max={date}
              onChange={(e) => {
                filter(e.target.value);
                move(0);
              }}
            />
          </label>
          {day && <button onClick={() => filter("")}>全部日期</button>}
        </div>
      )}
      <div className="actions">
        <span>共 {words.length} 词</span>
        {section === 2 && (
          <button onClick={() => tab(4)}>
            <Plus size={17} />
            添加错题
          </button>
        )}
        {section !== 4 && !!group.length && (
          <button
            className="yellow small"
            onClick={() => practice(group, 0, titles[section], "review")}
          >
            复习本组
          </button>
        )}
      </div>
      <Pages page={at} count={pages} set={move} />
      <div className="list">
        {!words.length && (
          <p className="noRows">
            {q || day
              ? "没有匹配的单词"
              : [
                  "学过的单词会出现在这里。",
                  "今天没有到期的词，也可以在学习记录里提前复习。",
                  "自测答错、跳过或查看答案的词会自动加入。",
                  "点词卡右上角的星星收藏单词。",
                ][section]}
          </p>
        )}
        {group.map((w, i) => {
          const m = p.records[key(w)],
            active = wrongKeys.has(key(w));
          const action =
            section === 4
              ? () => wrong(w)
              : () => practice(group, i, titles[section], "review");
          return (
            <div className="line" key={key(w)}>
              <button className="item" onClick={action}>
                <span className="details">
                  <strong>{w.w}</strong>
                  <small>
                    {w.p} {w.m || w.ipa || "听音跟读"}
                  </small>
                  {m && section !== 4 && (
                    <small>
                      {m.last} · {m.days} 天 · 自测 {m.tests} 次
                      {m.errors ? " · 需复习 " + m.errors + " 次" : ""}
                      {section === 0 ? " · 下次 " + m.due : ""}
                    </small>
                  )}
                </span>
              </button>
              {section === 3 ? (
                <button
                  className="icon"
                  aria-label="取消收藏"
                  onClick={() => star(w)}
                >
                  <Star size={19} fill="#ffce37" />
                </button>
              ) : section >= 2 ? (
                <button className="plain" onClick={() => wrong(w)}>
                  {active ? "移除" : "加入"}
                </button>
              ) : (
                <Wrong active={active} toggle={() => wrong(w)} />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

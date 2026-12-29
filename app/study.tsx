import { useState, useEffect, useRef } from "react";
import {
  Layers,
  AudioLines,
  LibraryBig,
  UserRound,
  RotateCcw,
  History,
  CalendarRange,
  Shuffle,
  BookX,
  BookCheck,
} from "lucide-react";
import { Learning } from "./learning";
import { Practice, Progress, Summary, Skeleton } from "./practice";
import { Library, Importer } from "./books";
import { Group, Notebook, Plan } from "./notebook";
import { Account } from "./account";
import { useRemoval } from "./particles";
import { pick, useLearner } from "./useLearner";
import {
  answer,
  daily,
  flip,
  has,
  makeRound,
  restart,
  seen,
  stats,
  storeRound,
  type Round,
  type Profile,
} from "./planner";
import { type Word, type Deck } from "./model";
const tabs = [
  ["study", "学习", Layers],
  ["quiz", "自测", AudioLines],
  ["books", "词库", LibraryBig],
  ["notes", "复习", History],
] as const;
const lastLogin = "talkvocal:last";
function welcome() {
  try {
    return localStorage.getItem(lastLogin) || "";
  } catch {
    return "";
  }
}
type View =
  | "study"
  | "quiz"
  | "books"
  | "notes"
  | "account"
  | "plan"
  | "group"
  | "import";
export default function Study() {
  const {
    data: p,
    books,
    date,
    name,
    failure,
    blocked,
    account,
    change,
    persist,
  } = useLearner();
  const [last, remember] = useState(welcome);
  const [view, viewAs] = useState<View>(() => (last ? "account" : "study")),
    [mode, setMode] = useState<"study" | "quiz">("study");
  const [toast, show] = useState(""),
    removed = useRemoval();
  const t = useRef(0),
    voice = useRef<SpeechSynthesisUtterance | null>(null);
  function notify(s: string) {
    show(s);
    clearTimeout(t.current);
    t.current = window.setTimeout(() => show(""), 3300);
  }
  function go(v: View) {
    window.speechSynthesis?.cancel();
    voice.current = null;
    if (v === "study" || v === "quiz") setMode(v);

    viewAs(v);
    window.scrollTo({ top: 0, behavior: "instant" });
    show("");
  }
  useEffect(
    () => () => {
      window.speechSynthesis?.cancel();
      clearTimeout(t.current);
    },
    [],
  );
  function say(w: string, slow = false) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      notify("请检查浏览器的英语朗读功能。");
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(w);
    u.lang = "en-US";
    u.rate = slow ? 0.58 : 0.92;
    const list = speechSynthesis.getVoices(),
      en =
        list.find((v) => v.lang.replace("_", "-") === "en-US") ||
        list.find((v) => v.lang.startsWith("en"));
    if (en) u.voice = en;
    voice.current = u;
    u.onerror = (e) => {
      if (voice.current === u && !["canceled", "interrupted"].includes(e.error))
        notify("请检查设备的英语语音包。");
    };
    speechSynthesis.speak(u);
  }
  if (blocked)
    return (
      <div className="empty">
        <p>词库加载失败，请检查网络。</p>
        <button className="yellow small" onClick={() => location.reload()}>
          重新加载
        </button>
      </div>
    );
  if (!books || !p.rounds[p.current])
    return (
      <>
        <header>
          <div className="bar">
            <span className="brand">语粒</span>
          </div>
        </header>
        <main>
          <Skeleton />
        </main>
      </>
    );
  const deck = [...books.decks, ...p.custom].find((d) => d.id === p.current)!;
  const id = deck.id,
    r = p.rounds[id],
    words = r.words,
    testWords = r.order.map((i) => words[i]);
  const quiz = mode === "quiz",
    at = quiz ? r.quizAt : r.studyAt;
  const current = quiz ? testWords[at] : words[at];
  const done = stats(p, date),
    mistake = has(p.wrong, current);
  const manual = r.mode === "review" || r.mode === "browse" || r.date !== date;
  const next = r.scores.findIndex((s, i) => i > at && s < 0);
  const nextAt =
    next >= 0 ? next : r.scores.findIndex((s, i) => s < 0 && i !== at);
  function star(w: Word) {
    change((d) => ({ ...d, favorites: flip(d.favorites, w) }));
  }
  function wrong(w: Word) {
    change((d) => ({ ...d, wrong: flip(d.wrong, w) }));
  }
  function select(id: string) {
    change((d) => pick(d, books!, id, date));
    go("study");
  }
  function add(d: Deck) {
    if (p.custom.length >= 40) {
      notify("请先清理不用的词库，最多保留 40 本。");
      return;
    }
    change((v) => pick({ ...v, custom: [d, ...v.custom] }, books!, d.id, date));
    go("study");
  }
  function remove(book: string) {
    change((d) => {
      const rounds = { ...d.rounds };
      delete rounds[book];
      const next = {
        ...d,
        custom: d.custom.filter((x) => x.id !== book),
        past: d.past.filter((x) => x.book !== book),
        rounds,
      };
      return book === d.current ? pick(next, books!, "cet6", date) : next;
    });
  }
  function modify(f: (d: Profile, x: Round) => Profile) {
    change((d) =>
      d.current === id && d.rounds[id]?.uid === r.uid ? f(d, d.rounds[id]) : d,
    );
  }
  function register() {
    modify((d, x) =>
      x.studyAt === r.studyAt && (!x.seen[x.studyAt] || x.date !== date)
        ? seen(d, x, x.studyAt, date)
        : d,
    );
  }
  function learnAt(index: number) {
    modify((d, x) => seen(d, { ...x, studyAt: index }, x.studyAt, date));
  }
  function begin() {
    modify((d, x) => seen(d, x.completed ? restart(x) : x, x.studyAt, date));
    go("quiz");
  }
  function update(code: number, finish: boolean) {
    modify((d, x) => answer(d, x, at, code, date, finish));
  }
  function place(round: Round, target: "study" | "quiz" = mode) {
    change((d) => storeRound(d, id, round, true));
    go(target);
  }
  function another(target: "study" | "quiz" = mode) {
    const next = daily(p, deck, date, true, r.words);
    place(next, target);
    if (deck.words.length <= p.goal) notify("本组已覆盖整本词库，已重新排序。");
  }
  function practice(
    list: Word[],
    start: number,
    title: string,
    m: "browse" | "review",
  ) {
    if (!list.length) return;
    const round = makeRound(p, list, m, date, title, start);
    place(round, "study");
  }
  function returnToday() {
    const previous = p.past.find(
      (x) => x.book === id && x.round.date === date && x.round.mode === "daily",
    );
    if (previous) place(previous.round, "study");
    else place(daily(p, deck, date), "study");
  }
  function jump(index: number) {
    modify((d, x) =>
      storeRound(
        d,
        id,
        quiz
          ? { ...x, quizAt: index, completed: false }
          : { ...x, studyAt: index },
      ),
    );
    go(mode);
  }
  function apply(goal: number, percent: number) {
    change((d) =>
      goal === d.goal && percent === d.percent
        ? d
        : pick({ ...d, goal, percent }, books!, id, date, true),
    );
    go(mode);
  }
  const back = () => go(mode);
  const common = { p, deck, date, back, practice, wrong };
  const barMode =
    view === "group" || view === "plan"
      ? mode
      : view === "import"
        ? "books"
        : view;

  return (
    <>
      <header>
        <div className="bar">
          <button
            className="brand"
            aria-label="语粒首页"
            onClick={() => go("study")}
          >
            <img width="38" height="38" src="./favicon.svg" alt="" />
            语粒
          </button>
          <nav aria-label="主栏目">
            {tabs.map(([v, label, Icon]) => (
              <button
                key={v}
                aria-current={barMode === v ? "page" : undefined}
                onClick={() => go(v)}
              >
                <Icon size={20} />
                {label}
              </button>
            ))}
          </nav>
          <button
            className="profile"
            aria-label={name || "本地账号"}
            onClick={() => go("account")}
          >
            <UserRound size={18} />
            <span>{name || "本地账号"}</span>
          </button>
        </div>
      </header>
      <main>
        {view === "study" || view === "quiz" ? (
          <section className="learn">
            <Progress
              name={deck.name}
              count={quiz && r.completed ? words.length : at + 1}
              total={words.length}
              choose={() => go("books")}
              open={() => go("group")}
            />
            <div className="studyActions">
              <button onClick={() => go("plan")} aria-label="每日计划">
                <CalendarRange size={17} />
                计划 {done.total}/{p.goal}
              </button>
              {(manual || r.mode === "extra") && (
                <button onClick={returnToday}>
                  <RotateCcw size={16} />
                  回计划
                </button>
              )}
              <button onClick={() => another()}>
                <Shuffle size={17} />
                换一组
              </button>
              {!(quiz && r.completed) && (
                <button
                  aria-pressed={mistake}
                  className={mistake ? "kept" : ""}
                  onClick={() => wrong(current)}
                >
                  {mistake ? <BookCheck size={17} /> : <BookX size={17} />}
                  {mistake ? "移出错题" : "加入错题"}
                </button>
              )}
            </div>
            {view === "study" ? (
              <Learning
                key={r.uid}
                words={words}
                at={at}
                stars={p.favorites}
                star={star}
                say={say}
                moveTo={learnAt}
                register={register}
                test={begin}
                resuming={!r.completed && r.scores.some((s) => s >= 0)}
              />
            ) : !r.completed ? (
              <Practice
                key={r.uid + "-" + at}
                words={testWords}
                at={at}
                stars={p.favorites}
                star={star}
                say={say}
                advance={(code) => update(code, true)}
                gradeNow={(code) => update(code, false)}
                finalStep={nextAt === -1}
                nextWord={testWords[nextAt] || current}
                assistedBefore={r.revealed[at]}
              />
            ) : (
              <Summary
                words={testWords}
                scores={r.scores}
                star={star}
                stars={p.favorites}
                say={say}
                repeat={() => modify((d, x) => storeRound(d, id, restart(x)))}
                more={manual ? returnToday : () => another("study")}
                review={(ws) => practice(ws, 0, "本组错题", "review")}
                last={manual}
              />
            )}
          </section>
        ) : view === "group" ? (
          <Group
            {...common}
            quiz={quiz}
            jump={jump}
            resume={(x) => place(x)}
            shuffle={() => another()}
          />
        ) : view === "plan" ? (
          <Plan p={p} date={date} deck={deck} apply={apply} back={back} />
        ) : view === "books" ? (
          <Library
            books={books}
            data={p}
            select={select}
            create={() => go("import")}
            remove={remove}
            erase={removed}
          />
        ) : view === "import" ? (
          <Importer books={books} save={add} close={() => go("books")} />
        ) : view === "notes" ? (
          <Notebook {...common} initial={0} books={books} star={star} />
        ) : (
          <Account
            initial={last}
            close={back}
            name={name}
            guestData={
              !!(
                p.custom.length ||
                p.favorites.length ||
                Object.keys(p.records).length
              )
            }
            run={async (a, n, s, f) => {
              if (removed.removed)
                throw Error("请等待词库删除完成，或先撤销。");
              await account(a, n, s, f);
              if (a !== "backup") {
                const next = a === "logout" ? "" : n;
                remember(next);
                try {
                  if (next) localStorage.setItem(lastLogin, next);
                  else localStorage.removeItem(lastLogin);
                } catch {}
                go("study");
              }
            }}
          />
        )}
      </main>
      {failure ? (
        <div className="toast" role="alert">
          {failure}
          <button onClick={persist}>重试</button>
        </div>
      ) : removed.removed ? (
        <div className="toast" role="status">
          词库已移除
          <button onClick={removed.undo}>
            <RotateCcw size={16} />
            撤销
          </button>
        </div>
      ) : (
        toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )
      )}
    </>
  );
}

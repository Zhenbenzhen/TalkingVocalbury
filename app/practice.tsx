import { cancelVoice } from "./speech";
import { useEffect, useRef, useState } from "react";
import {
  ListChecks,
  ChevronDown,
  Volume2,
  Star,
  Keyboard,
  Lightbulb,
  SkipForward,
  Check,
  BookOpen,
  RefreshCw,
  Eye,
  AudioLines,
} from "lucide-react";
import { Art } from "./art";
import { Glow, Recorder } from "./voice";
import { matches, summarize, type Word } from "./model";
import { List } from "./books";

export function Progress({
  name,
  count,
  total,
  choose,
  open,
}: {
  name: string;
  count: number;
  total: number;
  choose: () => void;
  open: () => void;
}) {
  return (
    <div className="progress">
      <button onClick={choose} aria-label={"切换词库，当前" + name}>
        <BookOpen size={21} strokeWidth={2.1} />
        <strong>{name}</strong>
        <ChevronDown size={17} />
      </button>
      <button
        className="counter"
        aria-label={"本组词单，第 " + count + " 个，共 " + total + " 个"}
        onClick={open}
      >
        <span className="track">
          <span style={{ width: (count / total) * 100 + "%" }} />
        </span>
        <span>
          <b>{count}</b>
          <em>/</em>
          {total}
        </span>
        <ListChecks size={20} />
        <span className="groupLabel">本组词单</span>
      </button>
    </div>
  );
}
function Prompt({
  word,
  answer,
  tip,
}: {
  word: Word;
  answer: boolean;
  tip: boolean;
}) {
  const [before, after] = word.ex?.split("___") || [];
  const hint = word.w
    .split(" ")
    .map(
      (s) =>
        s.slice(0, 1) +
        (s.length > 1 ? " ·".repeat(Math.min(s.length - 1, 12)) : ""),
    )
    .join("   ");
  return (
    <div className="prompt">
      <Art word={word.w} />
      <h1
        className={
          word.m.length > 16 ? "dense" : word.m.length > 9 ? "medium" : ""
        }
      >
        {word.p && <i>{word.p}</i>}
        {word.m || "听音跟读"}
      </h1>
      <div className="example" lang="en">
        {answer ? (
          <span className="reveal">
            {word.w} {word.ipa && <small>/{word.ipa}/</small>}
          </span>
        ) : tip ? (
          <span className="hint">{hint}</span>
        ) : word.ex ? (
          <>
            {before}
            <span className="gap" aria-label="空白" />
            {after}
          </>
        ) : word.m ? (
          <span className="letters">
            {word.w.replace(/\s/g, "").length} 个字母
          </span>
        ) : (
          <span className="letters">点左上角听发音</span>
        )}
      </div>
    </div>
  );
}
type PracticeProps = {
  words: Word[];
  at: number;
  stars: Word[];
  star: (w: Word) => void;
  say: (w: string, slow?: boolean) => void;
  advance: (score: number) => void;
  gradeNow: (score: number) => void;
  finalStep: boolean;
  nextWord: Word;
  assistedBefore: boolean;
};
export function Practice({
  words,
  at,
  stars,
  star,
  say,
  advance,
  gradeNow,
  finalStep,
  nextWord,
  assistedBefore,
}: PracticeProps) {
  const [input, setInput] = useState("");
  const [tip, setTip] = useState(0);
  const [active, setActive] = useState(false);
  const [result, judge] = useState<"correct" | "miss" | "">("");
  const [msg, note] = useState("");
  const [changed, move] = useState(false);
  const [assisted, helped] = useState(assistedBefore);
  const [typing, type] = useState(false);
  const [drag, nudge] = useState(0);
  const [focus, focused] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const word = words[at];
  const next = nextWord;
  const marked = stars.some((s) => s.w === word.w);
  const right = result === "correct";
  const locked = changed || active;
  function feedback(text: string) {
    note(text);
    if (text) {
      type(true);
      judge("");
    }
  }
  function grade(s: string) {
    if (changed || !s.trim()) return;
    const ok = matches(s, word);
    if (!ok) helped(true);
    gradeNow(ok && !assisted && tip === 0 ? 1 : 2);
    setInput(s.trim());
    judge(ok ? "correct" : "miss");
    note("");
    type(false);
    field.current?.blur();
  }
  function proceed() {
    if (locked) return;
    cancelVoice();
    field.current?.blur();
    move(true);
    nudge(0);
    const score =
      right && !assisted && tip < 2
        ? 1
        : assisted || tip === 2 || right
          ? 2
          : 0;
    timer.current = window.setTimeout(
      () => {
        advance(score);
        move(false);
        note("");
        judge("");
        helped(false);
        setInput("");
        setTip(0);
        type(false);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 30 : 1420,
    );
  }
  function hint() {
    if (tip === 2) {
      say(word.w);
      return;
    }
    setTip(tip + 1);
    helped(true);
    if (tip === 1) gradeNow(2);
    note("");
  }
  const submit = !!input.trim() && !result && typing;
  const showAnswer = tip === 2 || right;
  return (
    <>
      <div className={"stack " + (changed ? "turning" : "")}>
        <div className="sheet back" />
        <div className="sheet middle" aria-hidden="true">
          {changed && !finalStep && (
            <>
              <div className="tools">
                <span>
                  <Volume2 size={22} />
                  听发音
                </span>
                <Star
                  size={23}
                  fill={stars.some((f) => f.w === next.w) ? "#ffcd37" : "none"}
                />
              </div>
              <Prompt word={next} answer={false} tip={false} />
              <div className="field dummy">
                <span>说出对应的英文单词</span>
                <Keyboard size={22} />
              </div>
            </>
          )}
        </div>
        <article
          className={"sheet face " + (drag ? "drag" : "")}
          style={
            drag
              ? {
                  transform:
                    "translateX(" + drag + "px) rotate(" + drag / 70 + "deg)",
                }
              : {}
          }
          onPointerDown={(e) => {
            if (
              locked ||
              e.button !== 0 ||
              (e.target as Element).closest("button,input")
            )
              return;
            swipe.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const p = swipe.current;
            if (!p) return;
            const dx = e.clientX - p.x,
              dy = e.clientY - p.y;
            if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
              swipe.current = null;
              nudge(0);
            } else nudge(Math.max(-95, Math.min(0, dx * 0.35)));
          }}
          onPointerCancel={() => {
            swipe.current = null;
            nudge(0);
          }}
          onPointerUp={(e) => {
            const p = swipe.current;
            swipe.current = null;
            nudge(0);
            if (
              p &&
              p.x - e.clientX > 52 &&
              Math.abs(p.y - e.clientY) < Math.abs(p.x - e.clientX) * 0.8
            )
              proceed();
          }}
        >
          <Glow active={active} />
          <div className="tools">
            <button
              disabled={locked}
              onClick={() => {
                say(word.w);
                if (word.m && !right) helped(true);
              }}
            >
              <Volume2 size={22} />
              听发音
            </button>
            <button
              onClick={() => star(word)}
              disabled={changed}
              aria-label={marked ? "取消收藏" : "收藏单词"}
              aria-pressed={marked}
            >
              <Star
                strokeWidth={1.85}
                fill={marked ? "#ffce35" : "none"}
                size={24}
              />
            </button>
          </div>
          <Prompt word={word} answer={showAnswer} tip={tip === 1} />
          <form
            className={
              "field " +
              result +
              (active ? " live" : "") +
              (focus ? " typing" : "")
            }
            onSubmit={(e) => {
              e.preventDefault();
              if (locked) return;
              if (right) proceed();
              else grade(input);
            }}
          >
            {active && <AudioLines className="audioIcon" size={22} />}
            <input
              ref={field}
              aria-label="英文答案"
              value={input}
              placeholder={
                active
                  ? "正在聆听…"
                  : typing
                    ? "输入英文单词"
                    : "说出对应的英文单词"
              }
              readOnly={locked || right}
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              lang="en"
              enterKeyHint="done"
              onFocus={() => {
                if (!locked && !right) {
                  type(true);
                  focused(true);
                }
              }}
              onBlur={() => {
                focused(false);
                if (!input) setTimeout(() => type(false), 120);
              }}
              onChange={(e) => {
                setInput(e.target.value);
                type(true);
                judge("");
                note("");
              }}
              maxLength={120}
            />
            {right ? (
              <Check className="ok" size={23} />
            ) : (
              <button
                disabled={locked}
                type="button"
                aria-label={submit ? "提交英文答案" : "使用键盘输入"}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (submit) grade(input);
                  else {
                    field.current?.focus();
                    field.current?.select();
                  }
                }}
              >
                {submit ? (
                  <Check size={23} />
                ) : (
                  <Keyboard size={23} strokeWidth={1.8} />
                )}
              </button>
            )}
          </form>
          <div className="feedback" aria-live="polite">
            {msg ||
              (right ? (
                <span>回答正确</span>
              ) : result === "miss" ? (
                "和目标词不一致，请再试一次。"
              ) : (
                ""
              ))}
          </div>
        </article>
      </div>
      <div className={"controls " + (changed ? "busy" : "")}>
        <button
          disabled={locked}
          className="side"
          onClick={showAnswer ? () => say(word.w, true) : hint}
        >
          {showAnswer ? <Volume2 /> : tip ? <Eye /> : <Lightbulb />}
          {showAnswer ? "慢读" : tip ? "看答案" : "提示"}
        </button>
        {right || tip === 2 ? (
          <button className="yellow next" disabled={locked} onClick={proceed}>
            {finalStep ? "查看摘要" : "下一个"}
            <SkipForward size={19} />
          </button>
        ) : (
          <div className="micSlot">
            <Recorder
              candidates={words.map((item) => item.w)}
              targetWord={word.w}
              key={at}
              value={input}
              active={active}
              setActive={setActive}
              disabled={changed}
              onResult={(value) => {
                if (submit || matches(value, word)) {
                  grade(value);
                  return;
                }
                setInput(value);
                judge("");
                type(false);
                note("识别结果不符，可重读或点输入框修改。");
              }}
              message={feedback}
              submit={submit}
              onPartial={(s) => {
                type(false);
                setInput(s);
                judge("");
                note("");
              }}
            />
          </div>
        )}
        <button
          disabled={locked}
          className="side"
          onClick={
            showAnswer
              ? () => {
                  setTip(0);
                  judge("");
                  setInput("");
                  helped(true);
                  note("");
                }
              : proceed
          }
        >
          {showAnswer ? <RefreshCw /> : <SkipForward />}
          {showAnswer ? "再练" : "跳过"}
        </button>
      </div>
    </>
  );
}
export function Summary({
  words,
  scores,
  star,
  stars,
  say,
  repeat,
  more,
  review,
  last,
}: {
  words: Word[];
  scores: number[];
  star: (w: Word) => void;
  stars: Word[];
  say: (w: string) => void;
  repeat: () => void;
  more: () => void;
  review: (w: Word[]) => void;
  last: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const summary = summarize(words, scores);
  useEffect(() => {
    // Keep the outline animated while the recap is assembled and the statistics settle.
    const id = setTimeout(
      () => setLoading(false),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1250,
    );
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="recap">
      <div className="summary">
        <Glow active={loading} />
        <h1>{loading ? "正在生成练习摘要" : "本轮练习摘要"}</h1>
        <div className="numbers">
          {[
            [summary.percent + "%", "独立答对率"],
            [summary.correct, "独立答对"],
            [summary.skipped, "跳过"],
            [summary.missed.length - summary.skipped, "重试或提示"],
          ].map(([n, l]) => (
            <div key={l}>
              <strong>{n}</strong>
              <small>{l}</small>
            </div>
          ))}
        </div>
        <div className="options">
          <button onClick={repeat}>重练本轮</button>
          {summary.missed.length > 0 && (
            <button onClick={() => review(summary.missed)}>复习生词</button>
          )}
          <button className="yellow" onClick={more}>
            {last ? "返回今日计划" : "学习下一组"}
          </button>
        </div>
      </div>
      {summary.missed.length > 0 && (
        <>
          <h2>待复习 · {summary.missed.length}</h2>
          <List
            words={summary.missed}
            highlight={stars}
            say={say}
            star={star}
          />
        </>
      )}
    </div>
  );
}
export function Skeleton() {
  return (
    <div className="learn skeleton" role="status" aria-label="正在加载练习">
      <div className="progress">
        <span />
        <span />
      </div>
      <div className="stack">
        <div className="sheet back" />
        <div className="sheet middle" />
        <div className="sheet face">
          <div className="tools">
            <span />
            <span />
          </div>
          <div className="reading">
            <div className="art" />
            <h1 />
            <div className="example" />
            <div className="meaningPlaceholder" />
          </div>
        </div>
      </div>
      <div className="controls">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

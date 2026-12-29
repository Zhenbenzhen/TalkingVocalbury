import { cancelVoice } from "./speech";
import { useState, useRef, useEffect } from "react";
import { Star, SkipBack, SkipForward, Volume2, ListChecks } from "lucide-react";
import { Art } from "./art";
import { Glow, Recorder } from "./voice";
import { matches, type Word } from "./model";

type LearningProps = {
  words: Word[];
  at: number;
  stars: Word[];
  star: (w: Word) => void;
  say: (w: string, slow?: boolean) => void;
  moveTo: (index: number) => void;
  test: () => void;
  resuming: boolean;
  register: () => void;
};
export function Learning({
  words,
  at,
  stars,
  star,
  say,
  moveTo,
  test,
  resuming,
  register,
}: LearningProps) {
  const [active, setActive] = useState(false);
  const [target, setTarget] = useState<number | null>(null);
  const [heard, hear] = useState("");
  const [feedback, inform] = useState("");
  const [right, correct] = useState(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const last = at === words.length - 1;
  const locked = target !== null || active;
  const word = words[at];
  useEffect(() => {
    let id = 0;
    function tick() {
      clearTimeout(id);
      if (!document.hidden) id = window.setTimeout(register, 2200);
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [at]);
  function navigate(n: number) {
    if (locked) return;
    if (n >= words.length) {
      test();
      return;
    }
    if (n < 0 || n === at) return;
    cancelVoice();
    setTarget(n);
    timer.current = window.setTimeout(
      () => {
        moveTo(n);
        setTarget(null);
        hear("");
        inform("");
        correct(false);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 30 : 1420,
    );
  }
  function content(w: Word, front: boolean) {
    const marked = stars.some((s) => s.w === w.w);
    const [before, after] = w.ex?.split("___") || [];
    return (
      <>
        <div className="tools">
          <button
            disabled={locked || !front}
            onClick={() => {
              register();
              say(w.w);
            }}
          >
            <Volume2 size={22} />
            听发音
          </button>
          <button
            onClick={() => star(w)}
            disabled={!front || target !== null}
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
        <div className="reading">
          <Art word={w.w} />
          <h1
            lang="en"
            className={
              w.w.length > 19 ? "phrase" : w.w.length > 11 ? "longword" : ""
            }
          >
            {w.w}
          </h1>
          {w.ipa && (
            <p className="phonetic" lang="en">
              /{w.ipa}/
            </p>
          )}
          {w.m && (
            <p className={"definition" + (w.m.length > 16 ? " extended" : "")}>
              {w.p && <i>{w.p}</i>}
              {w.m}
            </p>
          )}
          {w.ex && (
            <p className="usage" lang="en">
              {before}
              <mark>{w.w}</mark>
              {after}
            </p>
          )}
        </div>
        {front && (
          <div role="status" className={"echo " + (right ? "yes" : "")}>
            {active ? heard : feedback}
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <div
        className={
          "stack studyStack " +
          (target !== null ? "turning" : "") +
          (target !== null && target < at ? " reverse" : "")
        }
      >
        <div className="sheet back" />
        <div className="sheet middle" aria-hidden="true">
          {target !== null && content(words[target], false)}
        </div>
        <article
          className="sheet face"
          onPointerDown={(e) => {
            if (
              locked ||
              e.button !== 0 ||
              (e.target as Element).closest("button")
            )
              return;
            swipe.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => {
            swipe.current = null;
          }}
          onPointerUp={(e) => {
            const p = swipe.current;
            swipe.current = null;
            if (!p) return;
            const dx = p.x - e.clientX;
            if (
              Math.abs(dx) > 52 &&
              Math.abs(p.y - e.clientY) < Math.abs(dx) * 0.8
            )
              navigate(at + (dx > 0 ? 1 : -1));
          }}
        >
          <Glow active={active} />
          {content(word, true)}
        </article>
      </div>
      <div className="controls readControls">
        <button
          className="side"
          disabled={locked || (!at && !last)}
          onClick={() =>
            words.length === 1 ? say(word.w, true) : navigate(at - 1)
          }
        >
          {words.length === 1 ? <Volume2 /> : <SkipBack />}
          {words.length === 1 ? "慢读" : "上一个"}
        </button>
        <div className="micSlot">
          <Recorder
            candidates={words.map((item) => item.w)}
            targetWord={word.w}
            key={at}
            label="跟读单词"
            disabled={target !== null}
            value={heard}
            active={active}
            setActive={setActive}
            onPartial={(v) => {
              hear(v);
              inform("");
              correct(false);
            }}
            message={(s) => {
              inform(s);
              correct(false);
            }}
            onResult={(v) => {
              register();
              hear(v);
              const ok = matches(v, word);
              correct(ok);
              inform(ok ? "跟读正确 · " + v : "识别为 " + v + "，可以再试一次");
            }}
          />
        </div>
        <button
          className={"side " + (last ? "testNow" : "")}
          disabled={locked}
          onClick={() => navigate(at + 1)}
        >
          {last ? <ListChecks /> : <SkipForward />}
          {last ? (resuming ? "继续自测" : "开始自测") : "下一个"}
        </button>
      </div>
    </>
  );
}

import { useMemo, useState, useRef } from "react";
import {
  Check,
  ChevronRight,
  FileUp,
  Plus,
  Star,
  Volume2,
  X,
  Download,
} from "lucide-react";
import { parseWords, type Word, type Books, type Deck } from "./model";
import { uniqueId, type Profile } from "./planner";
import { PersonalRow, type useRemoval } from "./particles";
const short: Record<string, string> = {
  cet6: "CET6",
  cet4: "CET4",
  ielts: "IELTS",
  ky: "考研",
  toefl: "TOEFL",
  gre: "GRE",
};
export function Library({
  books,
  data,
  select,
  create,
  remove,
  erase,
}: {
  books: Books;
  data: Profile;
  select: (id: string) => void;
  create: () => void;
  remove: (id: string) => void;
  erase: ReturnType<typeof useRemoval>;
}) {
  return (
    <section className="section">
      <div className="head">
        <h1>词库</h1>
        <button className="yellow small" onClick={create}>
          <Plus size={19} />
          导入词库
        </button>
      </div>
      {data.custom.length > 0 && (
        <>
          <h2>我的词库</h2>
          <div className="grid">
            {data.custom.map((d) => (
              <div
                key={d.id}
                style={{
                  visibility: erase.removed === d.id ? "hidden" : "visible",
                }}
              >
                <PersonalRow
                  disabled={!!erase.removed}
                  deck={d}
                  pick={() => select(d.id)}
                  onDelete={(c) => erase.erase(d, c, () => remove(d.id))}
                />
              </div>
            ))}
          </div>
        </>
      )}
      <h2>考试词库</h2>
      <div className="grid">
        {books.decks.map((d, i) => (
          <button className="deck" key={d.id} onClick={() => select(d.id)}>
            <span className={"cover c" + i}>{short[d.id]}</span>
            <span className="details">
              <strong>{d.name}</strong>
              <small>{d.words.length.toLocaleString("en-US")} 词</small>
            </span>
            {data.current === d.id ? (
              <Check aria-label="已选择" size={21} />
            ) : (
              <ChevronRight size={19} />
            )}
          </button>
        ))}
      </div>
      <p className="credit">
        按{" "}
        <a
          href="https://github.com/skywind3000/ECDICT"
          target="_blank"
          rel="noreferrer"
        >
          ECDICT
        </a>{" "}
        考试标签整理，供备考练习。
        <a target="_blank" href="./ECDICT-LICENSE.txt" rel="noreferrer">
          词典许可
        </a>{" "}
        ·{" "}
        <a target="_blank" href="./package-LICENSE.txt" rel="noreferrer">
          数据包许可
        </a>
      </p>
    </section>
  );
}
export function Importer({
  books,
  save,
  close,
}: {
  books: Books;
  save: (d: Deck) => void;
  close: () => void;
}) {
  const [raw, setRaw] = useState("");
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { words, dup, bad, listen } = useMemo(
    () => parseWords(raw, books.dict),
    [raw, books],
  );
  async function load(file?: File) {
    if (!file) return;
    if (file.size > 1500000 || !/\.(csv|txt|tsv)$/i.test(file.name)) {
      setMsg("请选择 1.5 MB 以内的 TXT、CSV 或 TSV 文件。");
      return;
    }
    try {
      const b = await file.arrayBuffer();
      let txt = new TextDecoder().decode(b);
      if (txt.includes("�")) txt = new TextDecoder("gb18030").decode(b);
      setRaw(txt);
      setTitle((t) => t || file.name.replace(/\.[^.]+$/, "").slice(0, 30));
      setMsg("");
    } catch {
      setMsg("文件读取失败，请将单词粘贴到下方。");
    }
  }
  return (
    <section className="section narrow">
      <div className="head">
        <h1>导入词库</h1>
        <button className="icon" onClick={close} aria-label="返回词库">
          <X />
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || words.length > 5000 || !words.length) return;
          save({ name: title.trim(), id: "u-" + uniqueId(), words });
        }}
      >
        <label>
          词库名称
          <input
            required
            maxLength={30}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如，面试高频词"
          />
        </label>
        <div className="files">
          <button type="button" onClick={() => input.current?.click()}>
            <FileUp size={18} />
            选择文件
          </button>
          <a
            download="语粒词库模板.csv"
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent(
                "\uFEFF单词,释义\r\nembrace,拥抱\r\nexplore,探索",
              )
            }
          >
            <Download size={17} />
            下载模板
          </a>
          <input
            ref={input}
            type="file"
            accept=".txt,.tsv,.csv,text/plain,text/csv"
            hidden
            onChange={(e) => {
              void load(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <p className="helper">
          支持 TXT、CSV、TSV，也可粘贴 Excel
          的两列。每行一个英文单词或短语，释义选填。
        </p>
        <label>
          单词表
          <textarea
            spellCheck={false}
            maxLength={1000000}
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setMsg("");
            }}
            placeholder={"embrace, 拥抱\nexplore, 探索\nopportunity"}
          />
        </label>
        {msg && (
          <p className="error" role="alert">
            {msg}
          </p>
        )}
        {raw && (
          <div className="preview">
            <p>
              {words.length} 个有效词{dup > 0 && " · 已去重 " + dup + " 个"}
              {bad > 0 && " · 无效行 " + bad + " 条"}
            </p>
            {words.length > 5000 && (
              <p className="error">每个词库最多 5,000 个词，请拆分后导入。</p>
            )}
            {listen > 0 && (
              <p className="helper">
                {listen} 个词未匹配到释义，将以听音跟读方式练习。
              </p>
            )}
            {words.slice(0, 3).map((w) => (
              <div className="sample" key={w.w}>
                <strong>{w.w}</strong>
                <span>{w.m || "听音跟读"}</span>
              </div>
            ))}
          </div>
        )}
        <button
          className="yellow full"
          disabled={
            !words.length || words.length > 5000 || !title.trim() || !!msg
          }
        >
          导入并学习
        </button>
      </form>
    </section>
  );
}
export function List({
  words,
  say,
  star,
  highlight,
}: {
  words: Word[];
  say: (s: string) => void;
  star: (w: Word) => void;
  highlight: Word[];
}) {
  const [limit, more] = useState(50);
  return (
    <div className="list">
      {words.slice(0, limit).map((w) => (
        <div key={w.w} className="line">
          <button className="item" onClick={() => say(w.w)}>
            <Volume2 size={19} />
            <span className="details">
              <strong>{w.w}</strong>
              <small>{[w.p, w.m || w.ipa || "听音跟读"].join(" ")}</small>
            </span>
          </button>
          <button
            className="icon"
            onClick={() => star(w)}
            aria-label={"切换收藏 " + w.w}
          >
            <Star
              strokeWidth={1.8}
              fill={highlight.some((f) => f.w === w.w) ? "#ffce37" : "none"}
              size={21}
            />
          </button>
        </div>
      ))}
      {limit < words.length && (
        <button className="more" onClick={() => more(limit + 50)}>
          加载更多
        </button>
      )}
    </div>
  );
}

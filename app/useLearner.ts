import { useEffect, useRef, useState } from "react";
import { makeBooks, type Books, type Deck } from "./model";
import { daily, dateKey, fresh, storeRound, type Profile } from "./planner";
import {
  database,
  guest,
  login,
  create,
  save,
  backup,
  restore,
  type Session,
} from "./vault";
import type { Action } from "./account";

export function pick(
  p: Profile,
  books: Books,
  id: string,
  date: string,
  force = false,
) {
  const deck =
    [...books.decks, ...p.custom].find((b) => b.id === id) || books.decks[0];
  const last = p.rounds[deck.id];
  if (!force && last?.date === date && last.words.length)
    return { ...p, current: deck.id };
  return storeRound(p, deck.id, daily(p, deck, date, false, last?.words), true);
}
type DB = { db: IDBDatabase; account: Session };
export function useLearner() {
  const [date, today] = useState(dateKey),
    [data, set] = useState(fresh),
    [books, library] = useState<Books>();
  const [name, identify] = useState(""),
    [failure, error] = useState(""),
    [blocked, block] = useState(false),
    [saving, busy] = useState(false);
  const live = useRef(data),
    session = useRef<DB | null>(null),
    pending = useRef<Profile | null>(null),
    job = useRef<Promise<void> | null>(null);
  function persist() {
    if (!session.current || job.current) return;
    busy(true);
    job.current = (async () => {
      while (session.current && pending.current) {
        const next = pending.current;
        await save(session.current.db, session.current.account, next);
        if (pending.current === next) pending.current = null;
      }
      error("");
    })()
      .catch((e) => error(e.message || "保存失败，请重试。"))
      .finally(() => {
        job.current = null;
        busy(false);
      });
  }
  function change(f: (p: Profile) => Profile) {
    const next = f(live.current);
    if (next === live.current) return;
    live.current = next;
    set(next);
    pending.current = next;
    persist();
  }
  function switchTo(a: Session, p: Profile, b: Books, db: IDBDatabase) {
    session.current = { db, account: a };
    identify(a.id.slice(5));
    error("");
    pending.current = null;
    const next = pick(p, b, p.current, dateKey());
    live.current = next;
    set(next);
    if (
      !p.rounds[next.current] ||
      next.rounds[next.current] !== p.rounds[next.current]
    ) {
      pending.current = next;
      persist();
    }
  }
  useEffect(() => {
    let disposed = false;
    (async () => {
      let b: Books;
      try {
        const payload = document.getElementById("embedded")?.textContent;
        if (payload) b = makeBooks(JSON.parse(payload));
        else {
          const r = await fetch("./words.json");
          if (!r.ok) throw Error();
          b = makeBooks(await r.json());
        }
      } catch {
        block(true);
        return;
      }
      if (disposed) return;
      try {
        const db = await database(),
          g = await guest(db);
        if (disposed) {
          db.close();
          return;
        }
        switchTo(g.account, g.p, b, db);
      } catch {
        error("浏览器存储不可用，本次记录仅临时保留。");
        live.current = pick(fresh(), b, "cet6", dateKey());
        set(live.current);
      }
      library(b);
    })();
    const guard = (e: BeforeUnloadEvent) => {
      if (pending.current && session.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => {
      disposed = true;
      window.removeEventListener("beforeunload", guard);
    };
  }, []);
  useEffect(() => {
    if (!books) return;
    const tick = () => {
      const d = dateKey();
      if (d === date) return;
      today(d);
      change((p) => pick(p, books, p.current, d));
    };
    const timer = window.setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [date, books]);
  async function account(
    action: Action,
    alias: string,
    password: string,
    file?: File,
  ) {
    if (!session.current || !books) throw Error("此浏览器无法使用本地存储。");
    const { db, account: a } = session.current;
    if (action === "backup") {
      const b = await backup(a, live.current);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(b);
      link.download = "语粒-" + dateKey() + ".yuli";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      return;
    }
    await job.current;
    if (pending.current) throw Error("有未保存的记录，请先重试保存。");
    if (action === "login" || action === "logout") {
      const g =
        action === "login" ? await login(db, alias, password) : await guest(db);
      switchTo(g.account, g.p, books, db);
      return;
    }
    let value = live.current;
    if (action === "restore") {
      if (!file || file.size > 64 * 1024 * 1024)
        throw Error("请选择有效的 .yuli 文件。");
      value = await restore(await file.arrayBuffer(), password);
    }
    const created = await create(
      db,
      alias,
      password,
      value,
      action === "create" ? a : undefined,
    );
    switchTo(created, value, books, db);
  }
  return {
    data,
    books,
    date,
    name,
    saving,
    failure,
    blocked,
    account,
    change,
    persist,
  };
}

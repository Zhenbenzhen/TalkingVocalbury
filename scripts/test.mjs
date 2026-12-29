import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";
import "fake-indexeddb/auto";
import {
  fresh,
  key,
  stats,
  track,
  answer,
  seen,
  storeRound,
  daily,
} from "../app/planner.ts";
import { makeBooks, parseWords } from "../app/model.ts";
import {
  database,
  guest,
  login,
  create,
  backup,
  restore,
  save,
} from "../app/vault.ts";
const file = (n) => fs.readFileSync("docs/" + n, "utf8");
const bank = JSON.parse(file("words.json")),
  books = makeBooks(bank);
const cet = books.decks[0];
const day = "2026-11-20",
  tom = "2026-11-21";
console.log(
  "Catalog sizes",
  books.decks.map((d) => d.words.length),
);
const parsed = parseWords(
  "word,meaning\nhello,你好\nhello,重复\nexplore\nvoice,嗓音",
  books.dict,
);
assert.equal(parsed.dup, 1);
assert.equal(parsed.words[1].m, "探索；探究");
let p = fresh(),
  r = daily(p, cet, day);
assert.equal(r.words.length, 20);
assert.equal(new Set(r.words).size, 20);
assert.equal(Object.keys(p.records).length, 0);
for (let i = 0; i < 20; i++) p = seen(p, r, i, day);
const one = stats(p, day);
assert.equal(one.total, 20);
assert.equal(one.added, 20);
const r2 = daily(p, cet, tom);
assert.equal(r2.old.filter(Boolean).length, 6);
assert.equal(r2.words.filter((w) => !p.records[key(w)]).length, 14);
assert(
  !daily(p, cet, day, true, r.words).words.some((w) => r.words.includes(w)),
);
assert.equal(
  daily({ ...p, goal: 80, percent: 0 }, cet, tom).old.filter(Boolean).length,
  20,
);
assert.equal(daily({ ...p, goal: 1, percent: 100 }, cet, tom).words.length, 1);
assert.equal(
  daily({ ...p, goal: 100 }, { ...cet, words: cet.words.slice(0, 3) }, day)
    .words.length,
  3,
);
p = storeRound(p, cet.id, r2, true);
p = answer(p, r2, 0, 2, tom, false);
assert.equal(p.wrong.length, 1);
p = answer(p, p.rounds.cet6, 0, 1, tom, true);
assert.equal(p.rounds.cet6.scores[0], 2);
assert.equal(p.rounds.cet6.quizAt, 1);
const first = key(p.wrong[0]);
assert.equal(p.records[first].tests, 1);
p = answer(p, p.rounds.cet6, 1, 0, tom, true);
assert.equal(p.wrong.length, 2);
p = answer(p, p.rounds.cet6, 0, 1, tom, true);
assert.equal(p.rounds.cet6.quizAt, 2);
p = answer(p, p.rounds.cet6, 4, 1, tom, true);
assert.equal(p.rounds.cet6.scores[1], 0);
assert.equal(stats(p, tom).total, 3);
let cover = fresh();
cover.goal = 295;
cover.percent = 100;
const all = new Set();
for (let i = 0; i < Math.ceil(cet.words.length / 295); i++) {
  const batch = daily(cover, cet, day, true);
  for (const w of batch.words)
    if (!cover.records[key(w)]) {
      all.add(key(w));
      cover.records[key(w)] = { ...p.records[first], word: w, last: day };
    }
}
assert.equal(all.size, cet.words.length);
console.log(
  "PASS daily ratio, scarcity, retries, skip, arbitrary jumps, no reset and all CET6 words reachable",
);
const db = await database(),
  g = await guest(db);
await save(db, g.account, p);
const a = await create(db, "Test A", "local-test", p, g.account);
assert.equal((await guest(db)).p.wrong.length, 0);
const b = await create(db, "Test B", "second-test", fresh());
assert.equal((await login(db, "Test B", "second-test")).p.wrong.length, 0);
assert.deepEqual((await login(db, "Test A", "local-test")).p, p);
await assert.rejects(login(db, "Test A", "second-test"));
await assert.rejects(create(db, "Test A", "second-test", fresh()));
const snapshot = await (await backup(a, p)).arrayBuffer();
assert.deepEqual(await restore(snapshot, "local-test"), p);
await assert.rejects(restore(snapshot, "second-test"));
await save(db, b, fresh());
await assert.rejects(save(db, { ...b, rev: 1 }, p));
console.log(
  "PASS separate profiles, encrypted backup/restore, wrong password, duplicate and stale-write rejection",
);
const dom = new JSDOM(file("index.html"), {
  url: "https://zhenbenzhen.github.io/TalkingVocalbury/",
  runScripts: "outside-only",
});
const win = dom.window,
  d = win.document;
Object.assign(win, {
  indexedDB,
  structuredClone,
  Response,
  TextEncoder,
  TextDecoder,
  fetch: async (url) => {
    assert.equal(url, "./words.json");
    return Response.json(bank);
  },
  matchMedia: () => ({ matches: true }),
  scrollTo() {},
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  requestAnimationFrame: () => 0,
  cancelAnimationFrame() {},
});
win.HTMLCanvasElement.prototype.getContext = () => null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const find = (s) => d.querySelector(s);
const click = async (s) => {
  const el = find(s);
  assert(el, "missing " + s);
  assert(!el.disabled, "disabled " + s);
  el.click();
  await wait(72);
};
const type = (s, value) => {
  const el = find(s);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(
    el,
    value,
  );
  el.dispatchEvent(new win.Event("input", { bubbles: true }));
};
win.eval(file("app.js"));
await wait(520);
const original = find("h1").textContent;
await click(".readControls .side:last-child");
await click(".counter");
await click(".line .item");
assert.equal(find("h1").textContent, original);
await click(".studyActions button:last-child");
await click("nav button:last-child");
await click(".segments button:nth-child(3)");
assert.equal(find(".line strong").textContent, original);
await click(".line .plain");
assert(!find(".line"));
await click("nav button:nth-child(1)");
await click(".studyActions button:first-child");
type(".plan input[type=number]", "36");
await wait(40);
await click(".plan .full");
assert(find(".counter").textContent.includes("35"));
await click(".counter");
await click(".segments button:nth-child(2)");
type(".search input", "embrace");
await wait(70);
await click(".line .item");
assert.equal(find("h1").textContent, "embrace");
await click("nav button:nth-child(2)");
type(".field input", "nope");
await wait(60);
await click(".start");
assert(find(".field.miss"));
await click("nav button:last-child");
await click(".segments button:nth-child(3)");
assert(find(".line"));
await click("nav button:nth-child(2)");
await click(".studyActions button:nth-last-child(2)");
await click(".counter");
const prompts = [...d.querySelectorAll(".line .item")];
assert(prompts.length > 1);
const firstAnswer = prompts[0].querySelector("strong").textContent;
await click(".line:nth-child(2) .item");
assert(find(".counter b").textContent === "2");
await click(".counter");
assert(find(".line strong").textContent === firstAnswer);
await click(".line:first-child .item");
assert(find(".counter b").textContent === "1");
await click(".studyActions button:nth-last-child(2)");
await click(".counter");
await click(".segments button:nth-child(3)");
await click(".line.row");
assert(find(".counter b").textContent === "1");
console.log("PASS quiz: jump back and resume a saved round");
console.log(
  "PASS built app: study, return via list, add/remove wrong words, change daily goal, search full catalog, auto-add errors",
);
win.close();
db.close();
const offline = new JSDOM(
  fs.readFileSync("work/TalkingVocalbury.html", "utf8"),
  {
    url: "file:///TalkingVocalbury.html",
    runScripts: "dangerously",
    beforeParse(w) {
      Object.assign(w, {
        indexedDB,
        structuredClone,
        TextEncoder,
        TextDecoder,
        matchMedia: () => ({ matches: true }),
        scrollTo() {},
        ResizeObserver: class {
          observe() {}
          disconnect() {}
        },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame() {},
      });
      w.HTMLCanvasElement.prototype.getContext = () => null;
    },
  },
);
await wait(500);
const page = offline.window.document;
assert(page.querySelector("main h1")?.textContent);
assert.equal(
  page.querySelectorAll("script[src],link[rel=stylesheet]").length,
  0,
);
assert.equal(page.querySelector(".counter b").textContent, "1");
console.log(
  "PASS standalone HTML booted with embedded vocabulary and no fetch",
);
offline.window.close();

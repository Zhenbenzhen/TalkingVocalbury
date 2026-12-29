import { readFileSync as read } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
const dir = "docs/";
function load(name) {
  const pending = new Map();
  let id = 0;
  const api = {
    location: { href: "https://test.invalid/" + name },
    fetch: async (url) => {
      assert.match(url, /acoustic-v1\.wasm$/);
      return new Response(read(dir + "acoustic-v1.wasm"), {
        headers: { "Content-Type": "application/wasm" },
      });
    },
    importScripts() {
      throw Error("Unexpected network call");
    },
    console,
    performance,
    setTimeout,
    clearTimeout,
    atob,
    TextDecoder,
    TextEncoder,
    URL,
    crypto,
    postMessage(msg) {
      if (msg.failed) {
        console.log("worker died");
        process.exit(1);
      }
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    },
  };
  api.self = api;
  vm.runInNewContext(read(dir + name, "utf8"), api, { filename: name });
  return (data) =>
    new Promise((resolve, reject) => {
      id++;
      const timer = setTimeout(() => reject(Error("speech timed out")), 12000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        if (msg.error) reject(Error("decode error"));
        else resolve(msg);
      });
      api.onmessage({ data: { ...data, id } });
    });
}
const listen = load("listener-v1.js"),
  readWord = load("reader-v1.js");
const list =
  "ancient exhaust efficient opportunity accept reliable coincidence hello thank you rain dog cat embrace explore world amazing abstract star check bedroom there small flower book month fine go yes no left see water important hotel beautiful experience mountain father mother miss ship weird limit nature protect watch enough language discover change transport blue modern establish tomorrow school table telephone hand picture screen excuse difficult essential ability increase computer ambition pineapple orange mango vehicle newspaper".split(
    " ",
  );
const t = performance.now();
const { known } = await listen({ list });
assert(list.every((w) => known.includes(w)));
let correct = 0;
for (let word of list) {
  const { wav } = await readWord({ word });
  assert(wav.byteLength > 2600);
  const signal = new Int16Array(wav, 44);
  const { result } = await listen({ list, signal });
  if (result.includes(word)) correct++;
  else console.log("mismatch", word, result.join("/"));
}
console.log(
  "single words",
  correct,
  "/",
  list.length,
  Math.round(performance.now() - t),
  "ms",
);
assert(correct > list.length * 0.8);
const sample = read(
  "node_modules/pocketsphinx.js/pocketsphinx/test/data/goforward.raw",
);
const human = new Int16Array(
  sample.buffer,
  sample.byteOffset,
  sample.length / 2,
);
const verbal = await listen({
  list: [
    "go forward ten meters",
    "go backward ten meters",
    "go forward five meters",
    "go right",
    "turn left",
  ],
  signal: human,
});
assert.equal(verbal.result[0], "go forward ten meters");
console.log("PASS prerecorded speech fixture", verbal.result);
const empty = await listen({ list, signal: new Int16Array(16000) });
assert.deepEqual([...empty.result], []);
const { wav } = await readWord({ word: "apple" });
const wrong = await listen({
  list: ["exhaust"],
  signal: new Int16Array(wav, 44),
});
assert(!wrong.result.includes("exhaust"));
console.log("PASS rejects silence and unrelated sample");
import { JSDOM } from "jsdom";
import "fake-indexeddb/auto";
import { Utterance } from "../app/samples.ts";
const inline = read("docs/index.html", "utf8");
assert(
  inline.includes("<style>") &&
    !inline.split("</head>")[0].includes('rel="stylesheet"'),
);
assert(/--view-unit:\s*1vh/.test(inline) && !inline.includes(";inset:"));
assert(inline.includes("@supports not (height: clamp("));
let recorder,
  played,
  stopped = false,
  online = 0;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn) {
  for (let i = 0; i < 80; i++) {
    if (fn()) return;
    await pause(30);
  }
  throw Error("Timeout waiting for " + fn);
}
class Node {
  connect() {}
  disconnect() {}
}
class TestAudioContext {
  state = "running";
  async resume() {}
  async close() {}
  createBuffer(c, n, r) {
    let x = new Float32Array(n);
    return { pcm: x, getChannelData: () => x };
  }
  createBufferSource() {
    return {
      playbackRate: { value: 1 },
      connect() {},
      start() {
        if (this.buffer.pcm.length > 100) played = this.buffer.pcm;
      },
      stop() {},
    };
  }
  createAnalyser() {
    return new Node();
  }
  createGain() {
    return Object.assign(new Node(), { gain: { value: 1 } });
  }
  createMediaStreamSource() {
    return new Node();
  }
  createScriptProcessor() {
    recorder = new Node();
    return recorder;
  }
}
const page = new JSDOM(inline, {
  url: "https://zhenbenzhen.github.io/TalkingVocalbury/",
  runScripts: "dangerously",
  beforeParse(w) {
    Object.defineProperty(w.navigator, "userAgent", {
      value: "Android HuaweiBrowser MicroMessenger",
      configurable: true,
    });
    const track = {
      stop() {
        stopped = true;
      },
    };
    w.navigator.mediaDevices = {
      async getUserMedia() {
        return { getTracks: () => [track], getAudioTracks: () => [track] };
      },
    };
    Object.assign(w, {
      indexedDB,
      structuredClone,
      TextEncoder,
      TextDecoder,
      Response,
      scrollTo() {},
      matchMedia: () => ({ matches: true }),
      requestAnimationFrame: () => 0,
      cancelAnimationFrame() {},
      fetch: async (url) => {
        assert.equal(url, "./words.json");
        return Response.json(JSON.parse(read("docs/words.json")));
      },
      AudioContext: TestAudioContext,
      SpeechRecognition: class {
        start() {
          online++;
          this.onerror({ error: "network" });
        }
        abort() {}
      },
      Worker: class {
        constructor(url) {
          this.execute = url.href.includes("reader-") ? readWord : listen;
        }
        postMessage(data) {
          this.execute(data).then((r) =>
            this.onmessage({ data: { ...r, id: data.id } }),
          );
        }
        terminate() {}
      },
    });
    w.HTMLCanvasElement.prototype.getContext = () => null;
  },
});
const w = page.window,
  q = (s) => w.document.querySelector(s);
const click = async (s) => {
  let item = q(s);
  assert(item, s);
  assert(!item.disabled);
  item.click();
  await pause(45);
};
await waitFor(() => q(".counter"));
await click(".counter");
await click(".segments button:nth-child(2)");
const box = q(".search input");
Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value").set.call(
  box,
  "exhaust",
);
box.dispatchEvent(new w.Event("input", { bubbles: true }));
await pause(80);
await click(".line .item");
assert.equal(q("h1").textContent, "exhaust");
await click(".tools button");
await waitFor(() => played);
assert(played.length > 5000);
async function feed(pcm) {
  stopped = false;
  recorder = null;
  await click(".start");
  await waitFor(() => recorder?.onaudioprocess);
  let audio = new Float32Array((pcm.length + 22000) * 3);
  for (let i = 0; i < pcm.length; i++) {
    audio.fill(pcm[i] * 0.16, i * 3, i * 3 + 3);
  }
  for (let i = 0; i < audio.length && recorder.onaudioprocess; i += 2048)
    recorder.onaudioprocess({
      inputBuffer: {
        sampleRate: 48000,
        getChannelData: () => audio.subarray(i, i + 2048),
      },
    });
  await waitFor(() => stopped && !q(".island.record"));
}
await feed(played);
assert(q(".echo.yes"), q(".echo").textContent);
assert.equal(online, 0);
await click("nav button:nth-child(2)");
let apple = new Int16Array((await readWord({ word: "apple" })).wav, 44);
await feed(Float32Array.from(apple, (n) => n / 32768));
assert(!q(".field.correct"));
assert(!q(".field.miss"));
assert(q(".studyActions button:last-child").textContent.includes("加入错题"));
Object.defineProperty(w.navigator, "userAgent", { value: "Example Desktop" });
await feed(played);
assert(q(".field.correct"), q(".feedback").textContent);
assert.equal(online, 1);
const silence = new Utterance();
silence.push(new Float32Array(32000), 16000);
assert.equal(silence.extract(), null);
w.close();
console.log(
  "PASS integrated mobile simulation: embedded CSS, local playback, 48 kHz mic, quiet endpoint, no false mistake, network fallback",
);

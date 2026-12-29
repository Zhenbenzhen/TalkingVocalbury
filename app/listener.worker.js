// Single-word offline recognizer. All candidates are equal, the decoder does not
// know which card is currently being tested. Extra words prevent a one-word test
// from accepting everything as the only possible answer.
import { gunzipSync, strFromU8 } from "fflate";
const rows = strFromU8(
    gunzipSync(Uint8Array.from(atob(LEXICON), (c) => c.charCodeAt(0))),
  ).split("\n"),
  others = FILLERS;
function lookup(word) {
  let a = 0,
    b = rows.length;
  while (a < b) {
    const i = (a + b) >>> 1,
      line = rows[i],
      idx = line.indexOf(":"),
      w = line.slice(0, idx);
    if (w === word) return line.slice(idx + 1).split("|");
    if (w < word) a = i + 1;
    else b = i;
  }
}
let engine,
  names,
  key,
  ready = false;
const pending = [];
self.Module = {
  locateFile: (file, path) =>
    path + (file === "pocketsphinx.wasm" ? "acoustic-v1.wasm" : file),
  print: () => {},
  printErr: () => {},
  onRuntimeInitialized() {
    ready = true;
    pending.splice(0).forEach(handle);
  },
  onAbort() {
    self.postMessage({ failed: true });
  },
};
function check(code) {
  if (code !== self.Module.ReturnType.SUCCESS)
    throw Error("Speech decoder failed");
}
function setup(list) {
  const m = self.Module;
  const group = Array.from(new Set(list.concat(others))).sort(),
    next = group.join("|");
  if (key === next && engine) return;
  key = "";
  if (engine) {
    engine.delete();
    engine = null;
  }
  const config = new m.Config(),
    pronunciations = new m.VectorWords(),
    edges = new m.VectorTransitions(),
    ids = new m.Integers();
  try {
    config.push_back(["-remove_silence", "no"]);
    engine = new m.Recognizer(config);
    const byPhone = new Map();
    for (const name of group) {
      let forms = lookup(name);
      if (!forms && name.includes(" ")) {
        const parts = name.split(" ").map(lookup);
        if (parts.every(Boolean)) forms = [parts.map((x) => x[0]).join(" ")];
      }
      for (const form of forms || []) {
        const aliases = byPhone.get(form) || [];
        aliases.push(name);
        byPhone.set(form, aliases);
      }
    }
    names = [];
    for (const [form, aliases] of byPhone) {
      const word = "W" + names.length;
      names.push(aliases);
      pronunciations.push_back([word, form]);
      edges.push_back({ from: 0, to: 1, word, logp: 0 });
    }
    check(engine.addWords(pronunciations));
    check(
      engine.addGrammar(ids, {
        start: 0,
        end: 1,
        numStates: 2,
        transitions: edges,
      }),
    );
    key = next;
  } finally {
    config.delete();
    pronunciations.delete();
    edges.delete();
    ids.delete();
  }
}
function handle({ id, list, signal }) {
  try {
    setup(list);
    if (!signal) {
      self.postMessage({ id, known: names.flat() });
      return;
    }
    const m = self.Module,
      b = new m.AudioBuffer(),
      segments = new m.Segmentation();
    try {
      for (let i = 0; i < signal.length; i++) b.push_back(signal[i]);
      check(engine.start());
      check(engine.process(b));
      check(engine.stop());
      check(engine.getHypseg(segments));
      let result = [];
      for (let i = 0; i < segments.size(); i++) {
        const s = segments.get(i),
          frames = s.end - s.start + 1;
        if (!/^W\d+$/.test(s.word) || frames < 8 || s.ascr / frames < -302)
          continue;
        result = names[Number(s.word.slice(1))] || [];
      }
      self.postMessage({ id, result });
    } finally {
      b.delete();
      segments.delete();
    }
  } catch {
    key = "";
    self.postMessage({ id, error: true });
  }
}
self.onmessage = ({ data }) => {
  if (ready) handle(data);
  else pending.push(data);
};

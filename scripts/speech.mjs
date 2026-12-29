// Build the local speech workers from pinned upstream packages. No remote scripts at runtime.
import {
  readFileSync as read,
  writeFileSync as write,
  existsSync,
  mkdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import {
  WASI,
  File,
  OpenFile,
  PreopenDirectory,
  ConsoleStdout,
} from "@bjorn3/browser_wasi_shim";
const src = (n) => read("node_modules/" + n),
  txt = (n) => src(n).toString().replaceAll("\r", "");
const flite = src("@echogarden/flite-wasi/flite.wasm");
// Offsets are valid only for this exact upstream binary. Remove DWARF and unused
// kal, kal16, time, awb and rms voice tables. Keep code, SLT and the shared lexicon.
if (
  createHash("sha256").update(flite).digest("hex") !==
  "f975276f4f2a6de78613f197533aac2167d181b77020866d142d594bcc2a0e80"
)
  throw Error("Unexpected Flite release");
const slim = flite.subarray(0, 17284756);
slim.fill(0, 197895 + 172048 - 1024, 197895 + 13541120 - 1024);
const mod = new WebAssembly.Module(slim);
function phones(word) {
  let out = "";
  const files = [
    new OpenFile(new File([])),
    ConsoleStdout.lineBuffered((v) => (out += v)),
    ConsoleStdout.lineBuffered(() => {}),
    new PreopenDirectory(".", []),
  ];
  const wasi = new WASI(
    ["flite", "-voice", "slt", "-t", word, "-ps"],
    [],
    files,
    { debug: false },
  );
  wasi.start(
    new WebAssembly.Instance(mod, { wasi_snapshot_preview1: wasi.wasiImport }),
  );
  return out
    .toUpperCase()
    .split(/\s+/)
    .filter((v) => v && v !== "PAU")
    .join(" ");
}
const ps = "pocketsphinx.js/";
const js = ps + "webapp/js/";
const bank = JSON.parse(read("docs/words.json", "utf8")).words.map((w) => w.w);
const fixed =
  "yes no one two three four five six seven eight nine ten hello hi good nice bad please sure me who cat dog speak sorry stop start like people practice again english try about you the a an to work world word book correct wrong right rice read write friend voice morning water time thank and with apple banana day mother father home food car sun blue red green".split(
    " ",
  );
const wanted = new Set([...bank, ...fixed]);
const dict = Object.create(null);
for (const row of txt(ps + "pocketsphinx/model/en-us/cmudict-en-us.dict").split(
  "\n",
)) {
  let [name, ...phonemes] = row.trim().split(/\s+/);
  name = name.replace(/\(\d+\)$/, "");
  if (/^[a-z][a-z'.-]*$/.test(name) && phonemes.length)
    (dict[name] ??= []).push(phonemes.join(" "));
}
mkdirSync("work", { recursive: true });
const missing = [...wanted].filter((w) => !dict[w]);
const id = createHash("sha256")
  .update(JSON.stringify(missing))
  .digest("hex")
  .slice(0, 12);
const cache = "work/pronunciations-" + id + ".json";
if (!existsSync(cache))
  write(
    cache,
    JSON.stringify(Object.fromEntries(missing.map((w) => [w, [phones(w)]]))),
  );
Object.assign(dict, JSON.parse(read(cache, "utf8")));
const valid = new Set(
  "AA AE AH AO AW AX AXR AY B CH D DH DX EH ER EY F G HH IH IX IY JH K L M N NG OW OY P R S SH T TH TS UH UW V W Y Z ZH".split(
    " ",
  ),
);
for (const w of wanted) {
  dict[w] = [
    ...new Set(
      dict[w].map((p) =>
        p
          .replace(/\bEL\b/g, "AH L")
          .replace(/\bEM\b/g, "AH M")
          .replace(/\bEN\b/g, "AH N")
          .replace(/\bNX\b/g, "N"),
      ),
    ),
  ].filter((p) => p.split(" ").every((q) => valid.has(q)));
  if (!dict[w].length) throw Error("No phonemes for " + w);
}
// Keep common words available for imported lists too, without allocating 120k
// arrays on the phone. Only the current group is expanded by the worker.
const packed = Object.keys(dict)
  .sort()
  .map((w) => w + ":" + dict[w].join("|"))
  .join("\n");
const options = {
  bundle: true,
  write: false,
  minify: true,
  platform: "browser",
  target: "es2018",
  format: "iife",
};
const synth = await build({
  ...options,
  entryPoints: ["app/reader.worker.js"],
  define: {
    PACK: JSON.stringify(gzipSync(slim, { level: 9 }).toString("base64")),
  },
});
write("docs/reader-v1.js", synth.outputFiles[0].contents);
const offline = await build({
  ...options,
  entryPoints: ["app/listener.worker.js"],
  define: {
    LEXICON: JSON.stringify(
      gzipSync(Buffer.from(packed), { level: 9 }).toString("base64"),
    ),
    FILLERS: JSON.stringify(fixed),
  },
});
write(
  "docs/listener-v1.js",
  offline.outputFiles[0].text +
    "\n" +
    txt(js + "pocketsphinx.js").replace(
      'var Module=typeof Module!=="undefined"?Module:{};',
      "var Module=self.Module;",
    ),
);
write("docs/acoustic-v1.wasm", src(js + "pocketsphinx.wasm"));
const notices = [
  "Speech components · Local English recognition and speech synthesis",
  "Flite WASI 0.1.1 · Only the SLT voice is used. Other voice tables and debugging sections omitted.",
  txt("@echogarden/flite-wasi/COPYING"),
  "browser_wasi_shim 0.4.2",
  txt("@bjorn3/browser_wasi_shim/LICENSE-MIT"),
  "fflate",
  txt("fflate/LICENSE"),
  "PocketSphinx.js 1.0.0",
  txt(ps + "README.md")
    .split("# 9. License")
    .pop(),
  "PocketSphinx and included pronunciation dictionary",
  txt(ps + "pocketsphinx/LICENSE"),
  txt(ps + "sphinxbase/LICENSE"),
  txt(ps + "pocketsphinx/model/en-us/en-us/README"),
  read("scripts/cmudict-license.txt", "utf8"),
];
write(
  "docs/SPEECH-LICENSE.txt",
  notices
    .join("\n\n")
    .replace(/[ \t]+$/gm, "")
    .trim() + "\n",
);
console.log(
  "Local speech coverage",
  bank.length,
  "words,",
  missing.length,
  "extra pronunciations via Flite",
);

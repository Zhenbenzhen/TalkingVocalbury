import { build } from "esbuild";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
mkdirSync("work", { recursive: true });
await build({
  entryPoints: ["app/main.tsx"],
  bundle: true,
  minifyIdentifiers: true,
  minifyWhitespace: true,
  minifySyntax: false,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  outfile: "docs/app.js",
  target: "es2018",
  legalComments: "inline",
});
const notices = ["react", "react-dom", "scheduler", "lucide-react"]
  .map((pkg) => pkg + "\n" + read("node_modules/" + pkg + "/LICENSE", "utf8"))
  .join("\n\n");
write("docs/THIRD-PARTY.txt", notices);
const asset = (n) => read("docs/" + n, "utf8");
const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#faf9f5"><title>语粒 · 口语背单词</title><link rel="icon" href="./favicon.svg"><link rel="stylesheet" href="./app.css"></head><body><div id="app"></div><script defer src="./app.js"></script></body></html>';
const page = html
  .replace(
    '<link rel="stylesheet" href="./app.css">',
    () => "<style>" + asset("app.css") + "</style>",
  )
  .replace(
    '<script defer src="./app.js"></script>',
    () =>
      "<script>" +
      asset("app.js").replaceAll("</script", "<\\/script") +
      "</script>",
  );
write("docs/index.html", page);
write("docs/learn.html", page);
write("docs/.nojekyll", "");
const files = [
  "index.html",
  "learn.html",
  "words.json",
  "favicon.svg",
  "ECDICT-LICENSE.txt",
  "package-LICENSE.txt",
  "THIRD-PARTY.txt",
];
const speech = ["reader-v1.js", "listener-v1.js", "acoustic-v1.wasm"];
const tag = createHash("sha256")
  .update(Buffer.concat(speech.map((f) => read("docs/" + f))))
  .update(files.map(asset).join(""))
  .digest("hex")
  .slice(0, 16);
write(
  "docs/sw.js",
  `const prefix="talkvocal:"+self.registration.scope+":",cacheName=prefix+"${tag}";
const assets=${JSON.stringify(files)}, speech=${JSON.stringify(speech)};
self.addEventListener("install",e=>e.waitUntil((async()=>{let c=await caches.open(cacheName);await c.addAll(assets.map(f=>new Request(new URL(f,self.registration.scope),{cache:"reload"})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const c of await caches.keys())if(c.startsWith(prefix)&&c!==cacheName)await caches.delete(c);await self.clients.claim()})()));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET"||!e.request.url.startsWith(self.registration.scope))return;
const rel=e.request.url.slice(self.registration.scope.length).split("?")[0]||"index.html";if(!assets.includes(rel)&&!speech.includes(rel))return;
e.respondWith((async()=>{const c=await caches.open(cacheName);const key=new URL(rel,self.registration.scope).href;const existing=await c.match(key);if(existing)return existing;const r=await fetch(e.request);if(r.ok&&speech.includes(rel)){try{await c.put(key,r.clone())}catch{}}return r})())});`,
);
const uri = (n) =>
  "data:" +
  (n.endsWith("svg") ? "image/svg+xml" : "text/plain") +
  ";base64," +
  Buffer.from(asset(n)).toString("base64");
const js = asset("app.js")
  .replaceAll("./favicon.svg", uri("favicon.svg"))
  .replaceAll("./ECDICT-LICENSE.txt", uri("ECDICT-LICENSE.txt"))
  .replaceAll("./package-LICENSE.txt", uri("package-LICENSE.txt"));
const literal = asset("words.json").replaceAll("<", "\\u003c");
write(
  "work/TalkingVocalbury.html",
  html
    .replace("./favicon.svg", uri("favicon.svg"))
    .replace(
      '<link rel="stylesheet" href="./app.css">',
      () => "<style>" + asset("app.css") + "</style>",
    )
    .replace(
      '<script defer src="./app.js"></script>',
      () =>
        '<template id="licenses">' +
        [notices, asset("ECDICT-LICENSE.txt"), asset("package-LICENSE.txt")]
          .join("\n")
          .replaceAll("<", "&lt;") +
        '</template><script type="application/json" id="embedded">' +
        literal +
        "</script><script>" +
        js.replaceAll("</script", "<\\/script") +
        "</script>",
    ),
);
console.log("Built", tag);

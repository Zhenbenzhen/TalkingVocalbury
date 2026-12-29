// Speech resources live beside the page. Only short PCM samples are sent to
// the local worker. Never put a recording or a user's word list in a URL.
type Reply = {
  id: number;
  wav?: ArrayBuffer;
  known?: string[];
  result?: string[];
  error?: boolean;
  failed?: boolean;
};
type Request = { word?: string; signal?: Int16Array; list?: string[] };
const inWebView = () =>
  /MicroMessenger|WeChat|HuaweiBrowser|HUAWEI|HarmonyOS|HMSCore|\bwv\b/i.test(
    navigator.userAgent,
  );
export const canRunLocal = () =>
  typeof Worker !== "undefined" &&
  typeof WebAssembly === "object" &&
  location.protocol !== "file:";
let failedOnline = false;
export function rememberFailedService() {
  failedOnline = true;
}
export function useLocal() {
  return canRunLocal() && (failedOnline || inWebView());
}
class SpeechWorker {
  worker?: Worker;
  counter = 0;
  jobs = new Map<
    number,
    { resolve: (r: Reply) => void; reject: (e: Error) => void; timer: number }
  >();
  constructor(public file: string) {}
  clear() {
    this.worker?.terminate();
    this.worker = undefined;
    for (const j of this.jobs.values()) {
      clearTimeout(j.timer);
      j.reject(Error("语音包未加载，请检查网络后重试"));
    }
    this.jobs.clear();
  }
  send(data: Request): Promise<Reply> {
    return new Promise((resolve, reject) => {
      if (!canRunLocal()) throw Error("此浏览器无法运行本地语音包");
      if (!this.worker) {
        const worker = new Worker(new URL(this.file, document.baseURI));
        this.worker = worker;
        worker.onerror = () => {
          if (worker === this.worker) this.clear();
        };
        worker.onmessage = ({ data: r }: MessageEvent<Reply>) => {
          if (worker !== this.worker) return;
          if (r.failed) {
            this.clear();
            return;
          }
          const job = this.jobs.get(r.id);
          if (!job) return;
          clearTimeout(job.timer);
          this.jobs.delete(r.id);
          if (r.error) job.reject(Error("语音处理失败，请再试一次"));
          else job.resolve(r);
        };
      }
      const id = ++this.counter;
      this.jobs.set(id, {
        resolve,
        reject,
        timer: window.setTimeout(() => this.clear(), 42000),
      });
      this.worker.postMessage(
        { id, ...data },
        data.signal ? [data.signal.buffer] : [],
      );
    });
  }
}
const reader = new SpeechWorker("./reader-v1.js"),
  listener = new SpeechWorker("./listener-v1.js");
let serial = 0,
  playing: AudioBufferSourceNode | undefined,
  audioCtx: AudioContext | undefined,
  watch = 0;
let playingElement: HTMLAudioElement | undefined,
  clipUrl = "";
export function cancelVoice() {
  ++serial;
  clearTimeout(watch);
  try {
    playing?.stop();
  } catch {}
  playing = undefined;
  playingElement?.pause();
  playingElement = undefined;
  if (clipUrl) {
    URL.revokeObjectURL(clipUrl);
    clipUrl = "";
  }
  try {
    window.speechSynthesis?.cancel();
  } catch {}
}
export function pronounce(
  word: string,
  slow: boolean,
  notify: (s: string) => void,
) {
  cancelVoice();
  const token = serial;
  const native = window.speechSynthesis;
  const AudioAPI =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  try {
    if (AudioAPI) {
      if (!audioCtx || audioCtx.state === "closed") audioCtx = new AudioAPI();
      if (audioCtx.state !== "running") void audioCtx.resume().catch(() => {});
      // Unlock the same output in the original tap, before fetching the first voice.
      const s = audioCtx.createBufferSource();
      s.buffer = audioCtx.createBuffer(1, 1, 16000);
      s.connect(audioCtx.destination);
      s.start();
    }
  } catch {}
  let triedNative = false,
    triedLocal = false;
  function failed() {
    if (token === serial) notify("发音加载失败，请检查网络和媒体音量");
  }
  async function synth() {
    if (token !== serial) return;
    if (!canRunLocal() || triedLocal) {
      if (!triedNative) system();
      else failed();
      return;
    }
    triedLocal = true;
    clearTimeout(watch);
    try {
      native?.cancel();
    } catch {}
    const loading = window.setTimeout(() => {
      if (token === serial) notify("正在加载本地英语发音包…");
    }, 650);
    try {
      const { wav } = await reader.send({ word });
      if (token !== serial || !wav) return;
      notify("");
      const ctx = audioCtx;
      if (ctx && ctx.state === "running") {
        const pcm = new Int16Array(wav, 44),
          buf = ctx.createBuffer(1, pcm.length, 16000),
          out = buf.getChannelData(0);
        let peak = 1;
        for (let i = 0; i < pcm.length; i++)
          peak = Math.max(peak, Math.abs(pcm[i]));
        for (let i = 0; i < pcm.length; i++) out[i] = (pcm[i] * 0.91) / peak;
        const source = ctx.createBufferSource();
        source.buffer = buf;
        source.playbackRate.value = slow ? 0.76 : 1;
        source.connect(ctx.destination);
        playing = source;
        source.start();
      } else {
        clipUrl = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
        playingElement = new Audio(clipUrl);
        playingElement.playbackRate = slow ? 0.76 : 1;
        await playingElement.play();
      }
    } catch {
      if (token === serial) {
        if (!triedNative) system();
        else failed();
      }
    } finally {
      clearTimeout(loading);
    }
  }
  function system() {
    if (token !== serial || triedNative) return;
    triedNative = true;
    try {
      if (!native || !window.SpeechSynthesisUtterance) throw Error();
      const item = new SpeechSynthesisUtterance(word);
      item.lang = "en-US";
      item.rate = slow ? 0.62 : 0.92;
      const voices = native.getVoices(),
        en =
          voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
          voices.find((v) => /^en/i.test(v.lang));
      if (en) item.voice = en;
      item.onstart = item.onend = () => {
        if (token === serial) clearTimeout(watch);
      };
      item.onerror = (e) => {
        if (
          token === serial &&
          e.error !== "canceled" &&
          e.error !== "interrupted"
        ) {
          if (!triedLocal) void synth();
          else failed();
        }
      };
      watch = window.setTimeout(() => {
        if (!triedLocal) void synth();
        else failed();
      }, 1900);
      native.speak(item);
    } catch {
      if (!triedLocal) void synth();
      else failed();
    }
  }
  if (inWebView() || !native) void synth();
  else system();
}
export const speechKey = (w: string) =>
  w.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
export function prepareGroup(list: string[]) {
  return listener
    .send({ list })
    .then((r) => r.known || [])
    .catch(() => null);
}
export async function decode(list: string[], signal: Int16Array) {
  const r = await listener.send({ list, signal });
  return r.result || [];
}
window.addEventListener("pagehide", cancelVoice);

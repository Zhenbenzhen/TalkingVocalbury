import {
  cancelVoice,
  prepareGroup,
  decode,
  useLocal,
  canRunLocal,
  rememberFailedService,
  speechKey,
} from "./speech";
import { Utterance } from "./samples";
import { normalize } from "./model";
import { useEffect, useRef, useState } from "react";
import { Mic, Minus, Square, Check, ChevronsUp } from "lucide-react";

export function Glow({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !active) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    let frame = 0,
      w = 0,
      h = 0,
      perimeter = 0;
    if (
      typeof SVGPathElement === "undefined" ||
      !SVGPathElement.prototype.getTotalLength
    )
      return;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    let pts: DOMPoint[] = [];
    const size = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = w * d;
      c.height = h * d;
      ctx.scale(d, d);
      const r = Math.max(
        1,
        parseFloat(getComputedStyle(c.parentElement!).borderTopLeftRadius) - 2,
      );
      path.setAttribute(
        "d",
        [
          "M",
          r + 2,
          2,
          "H",
          w - r - 2,
          "a",
          r,
          r,
          0,
          0,
          1,
          r,
          r,
          "V",
          h - 2 - r,
          "a",
          r,
          r,
          0,
          0,
          1,
          -r,
          r,
          "H",
          r + 2,
          "a",
          r,
          r,
          0,
          0,
          1,
          -r,
          -r,
          "V",
          2 + r,
          "a",
          r,
          r,
          0,
          0,
          1,
          r,
          -r,
          "Z",
        ].join(" "),
      );
      perimeter = path.getTotalLength();
      const n = Math.ceil(perimeter / 4) * 2;
      pts = Array.from({ length: n }, (_, i) =>
        path.getPointAtLength((i * perimeter) / n),
      );
    };
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(size) : null;
    ro?.observe(c);
    size();
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      const n = pts.length,
        len = Math.floor(n * 0.29);
      for (const k of [0, 1]) {
        const head = (Math.floor((t / 2370) * n) + (k * n) / 2) % n;
        for (let i = 0; i < len; i++) {
          const q = i / len,
            j = (head - len + i + n) % n,
            a = pts[j],
            b = pts[(j + 1) % n];
          ctx.strokeStyle =
            "hsla(" +
            (k ? 259 + q * 66 : 234 - q * 49) +
            ",100%," +
            (61 + q ** 10 * 13) +
            "%," +
            q * q +
            ")";
          ctx.lineWidth = 2.5 + q;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      frame = requestAnimationFrame(draw);
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      frame = requestAnimationFrame(draw);
    else {
      draw(120);
      cancelAnimationFrame(frame);
    }
    return () => {
      ro?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [active]);
  return (
    <canvas
      ref={ref}
      className={"glow " + (active ? "lit" : "")}
      aria-hidden="true"
    />
  );
}
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: (e: {
    resultIndex: number;
    results: ArrayLike<
      ArrayLike<{ transcript: string }> & { isFinal: boolean }
    >;
  }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  onstart: () => void;
  start: (track?: MediaStreamTrack) => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
  webkitAudioContext?: typeof AudioContext;
};
const errors: Record<string, string> = {
  "not-allowed": "未获得麦克风权限。请允许访问或使用键盘输入。",
  "service-not-allowed": "浏览器未启用语音识别，可用键盘听写。",
  "audio-capture": "麦克风不可用，请检查设备权限。",
  "no-speech": "没有听清，请再试一次。",
  network: "语音识别服务连接失败，可使用键盘听写。",
  "language-not-supported": "此设备暂不支持英语识别，可使用键盘听写。",
};
const time = (s: number) =>
  [Math.floor(s / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
// The audio graph lives for one recording, independent of speech recognition or panel size.
export function meter(samples: Uint8Array) {
  let sum = 0,
    peak = 0;
  for (const n of samples) {
    const a = (n - 128) / 128;
    sum += a * a;
    peak = Math.max(peak, Math.abs(a));
  }
  const amplitude = 0.76 * Math.sqrt(sum / samples.length) + 0.24 * peak;
  // Map roughly -58...-10 dBFS to the available height, preserving quiet consonants.
  return Math.max(
    0,
    Math.min(1, (20 * Math.log10(Math.max(1e-5, amplitude)) + 58) / 48),
  );
}
function wave(
  canvas: HTMLCanvasElement,
  history: number[],
  level: number,
  compact: boolean,
  t = 0,
) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  const count = compact ? 15 : 43;
  const step = w / count;
  const gradient = g.createLinearGradient(0, 0, w, 0);
  for (const [at, color] of [
    [0, "#387bff"],
    [0.21, "#36ebff"],
    [0.39, "#74d6ff"],
    [0.59, "#987bff"],
    [0.79, "#e47bff"],
    [1, "#ff72b4"],
  ] as const)
    gradient.addColorStop(at, color);
  const historyAt = (u: number) => {
    const i = u * (history.length - 1);
    const a = Math.floor(i);
    const f = i - a;
    return history[a] * (1 - f) + (history[a + 1] ?? 0) * f;
  };
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = gradient;
  // The bars retain the last second of audio. The ribbons react to the current
  // envelope and are phase-continuous through both panel transitions.
  g.globalCompositeOperation = "lighter";
  for (let j = 0; j < 3; j++) {
    g.beginPath();
    g.globalAlpha = j === 0 ? 0.85 : 0.5;
    g.lineWidth = (compact ? 6 : 2.5) + (j === 0 ? 1.5 : 0);
    g.shadowColor = j === 0 ? "#38ccff" : "#d069ff";
    g.shadowBlur = 10;
    for (let x = 0; x <= w; x += 3) {
      const u = x / w;
      const energy = 0.68 * level + 0.32 * historyAt(u);
      const envelope = Math.sin(u * Math.PI) ** 0.85;
      const phase = t * 0.0042 + 2.12 * j;
      const vibration =
        0.72 * Math.sin(u * 13 + phase) + 0.28 * Math.sin(u * 21 - phase * 0.6);
      const y = h / 2 + envelope * (3 + energy * 53) * vibration;
      if (!x) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalCompositeOperation = "source-over";
  g.shadowBlur = 0;
  g.globalAlpha = 0.96;
  g.lineWidth = step * (compact ? 0.52 : 0.55);
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const amp = Math.min(1, historyAt(u) * 0.91 + level * 0.18);
    const y = 1 + amp * (h - g.lineWidth - 5) * 0.49;
    const x = (i + 0.5) * step;
    g.beginPath();
    g.moveTo(x, h / 2 - y);
    g.lineTo(x, h / 2 + y);
    g.stroke();
  }
  g.restore();
}
type Props = {
  candidates: string[];
  targetWord: string;
  value: string;
  active: boolean;
  setActive: (v: boolean) => void;
  onPartial: (s: string) => void;
  onResult: (s: string) => void;
  message: (s: string) => void;
  disabled: boolean;
  submit?: boolean;
  label?: string;
};
export function Recorder({
  candidates,
  targetWord,
  value,
  active,
  setActive,
  onPartial,
  onResult,
  message,
  disabled,
  submit = false,
  label = "点击说话",
}: Props) {
  const [wide, expand] = useState(false);
  const [state, status] = useState("正在连接麦克风");
  const [seconds, showTime] = useState(0);
  const [hint, setHint] = useState("");
  const [analyzing, analyze] = useState(false);
  const [clip, setClip] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const bars = useRef<HTMLCanvasElement>(null);
  const stop = useRef<null | ((discard: boolean) => void)>(null);
  const recent = useRef({ setActive, onResult, onPartial, message });
  recent.current = { setActive, onResult, onPartial, message };
  const sequence = useRef(0);
  useEffect(() => {
    return () => {
      if (clip) URL.revokeObjectURL(clip);
    };
  }, [clip]);
  useEffect(() => {
    function close() {
      stop.current?.(false);
    }
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      sequence.current++;
      stop.current?.(true);
    };
  }, []);
  function begin() {
    if (disabled || stop.current) return;
    const win = window as SpeechWindow;
    const Engine = win.SpeechRecognition || win.webkitSpeechRecognition;
    const Audio = window.AudioContext || win.webkitAudioContext;
    cancelVoice();
    audio.current?.pause();
    setClip("");
    const ticket = ++sequence.current;
    const devices = navigator.mediaDevices;
    if (!devices?.getUserMedia && !Engine) {
      message("此浏览器不支持麦克风，请使用系统键盘听写。");
      return;
    }
    let ctx: AudioContext | undefined,
      mic: MediaStream | undefined,
      analyser: AnalyserNode | undefined;
    let rec: Recognition | undefined, recorder: MediaRecorder | undefined;
    let done = false,
      stopping = false,
      canRecognize = false,
      started = false;
    let raf = 0,
      timeout = 0,
      cutoff = 0,
      confirm = 0,
      t0 = 0,
      prev = 0,
      sec = -1;
    let last = "",
      error = "";
    const samples = new Uint8Array(1024),
      history = Array<number>(43).fill(0);
    const chunks: Blob[] = [];
    const list = candidates.map(speechKey),
      expected = speechKey(targetWord),
      buffer = new Utterance();
    let processor: ScriptProcessorNode | undefined,
      localMode = useLocal() || !Engine,
      prepared: ReturnType<typeof prepareGroup> | undefined,
      classifying = false;
    function prepare() {
      if (!prepared) prepared = prepareGroup(list);
      return prepared;
    }
    function switchToLocal() {
      localMode = true;
      if (processor && canRunLocal()) {
        status("本地识别");
        setHint("请读一个英文单词");
        void prepare().then((v) => {
          if (!done && !v) {
            setHint("识别包加载失败，可结束后回听");
            error = "本地识别包未加载，请联网重试。";
          }
        });
      } else {
        status("跟读录音");
        setHint("暂时无法转写，结束后可回听");
      }
    }

    let level = 0,
      maximum = 0;
    function paint(now: number) {
      if (done) return;
      const elapsed = Math.max(0, Math.floor((now - t0) / 1000));
      if (elapsed !== sec) {
        showTime(elapsed);
        sec = elapsed;
      }
      if (analyser) {
        analyser.getByteTimeDomainData(samples);
        const strength = meter(samples);
        maximum = Math.max(maximum, strength);
        level += (strength - level) * (strength > level ? 0.8 : 0.24);
      }
      if (now - prev >= 24) {
        history.shift();
        history.push(maximum);
        maximum = 0;
        prev = now;
      }
      const c = bars.current;
      if (c) wave(c, history, level, c.clientWidth < 100, now - t0);
      raf = requestAnimationFrame(paint);
    }
    function clock() {
      if (started || done) return;
      started = true;
      t0 = performance.now();
      status("正在聆听");
      raf = requestAnimationFrame(paint);
      cutoff = window.setTimeout(() => end(), 60000);
    }
    function finish(discard = false) {
      if (done) return;
      if (discard) last = "";
      const signal =
        !discard &&
        processor &&
        canRunLocal() &&
        normalize(last) !== normalize(targetWord)
          ? buffer.extract()
          : null;
      if (processor) {
        processor.onaudioprocess = null;
        try {
          processor.disconnect();
        } catch {}
      }

      done = true;
      clearTimeout(timeout);
      clearTimeout(cutoff);
      clearTimeout(confirm);
      cancelAnimationFrame(raf);
      if (recorder && recorder.state !== "inactive") {
        if (discard || last) recorder.onstop = null;
        try {
          recorder.stop();
        } catch {}
      }
      try {
        rec?.abort();
      } catch {}
      mic?.getTracks().forEach((track) => track.stop());
      if (ctx) void ctx.close().catch(() => {});

      stop.current = null;
      if (discard) return;
      const deliver = () => {
        if (sequence.current !== ticket) return;
        classifying = false;
        stop.current = null;
        expand(false);
        recent.current.setActive(false);
        if (last) recent.current.onResult(last);
        else {
          recent.current.onPartial("");
          recent.current.message(error || errors["no-speech"]);
        }
      };
      if (!signal) {
        if (localMode && processor && !last && !error)
          error = errors["no-speech"];
        deliver();
        return;
      }
      classifying = true;
      analyze(true);
      status("正在识别");
      setHint("本地分析中…");
      stop.current = (discard) => {
        if (!classifying) return;
        classifying = false;
        stop.current = null;
        sequence.current++;
        if (!discard) {
          expand(false);
          recent.current.setActive(false);
          recent.current.onPartial("");
          recent.current.message("已取消识别");
        }
      };
      const waiting = window.setTimeout(() => {
        if (sequence.current === ticket && classifying)
          setHint("首次加载英语识别包，请稍候…");
      }, 900);
      void (async () => {
        try {
          const known = await prepare();
          if (sequence.current !== ticket || !classifying) return;
          if (!known) throw Error();
          if (!known.includes(expected)) {
            error = "本地词典没有这个读音，请用键盘输入。";
            return;
          }
          const names = await decode(list, signal);
          if (names.includes(expected)) last = targetWord;
          else if (!last)
            last = names.find((s) => list.includes(s)) || names[0] || "";
          if (!last) error = errors["no-speech"];
        } catch {
          if (!last) error = "识别包未加载，请联网重试。";
        } finally {
          clearTimeout(waiting);
          deliver();
        }
      })();
    }
    function end(discard = false) {
      if (discard) {
        finish(true);
        return;
      }
      if (stopping || done) return;
      stopping = true;
      if (!canRecognize || !rec || !started) {
        finish();
        return;
      }
      status("正在识别");
      timeout = window.setTimeout(() => finish(), 1550);
      try {
        rec.stop();
      } catch {
        finish();
      }
    }
    function unavailable(reason: string) {
      if (done) return;
      canRecognize = false;
      error = reason;
      if (!mic || last || stopping) {
        finish();
        return;
      }
      // A speech service can be absent or offline while the microphone still works.
      switchToLocal();
      if (!recorder && !processor) finish();
    }
    function recognize(track?: MediaStreamTrack) {
      if (done) return;
      if (!Engine) {
        unavailable("不支持语音转写，可使用系统键盘听写。");
        return;
      }
      let engine: Recognition;
      try {
        engine = new Engine();
      } catch {
        unavailable("语音识别服务不可用，可使用系统键盘听写。");
        return;
      }
      rec = engine;
      engine.lang = "en-US";
      engine.interimResults = true;
      engine.continuous = false;
      engine.maxAlternatives = 5;
      engine.onstart = clock;
      engine.onresult = (e) => {
        if (done || !e.results.length) return;
        const res = e.results[e.results.length - 1];
        if (!res[0]) return;
        const choices = Array.from(res)
          .map((item) => item.transcript.trim())
          .filter(Boolean);
        last =
          choices.find((s) => normalize(s) === normalize(targetWord)) ||
          choices[0] ||
          "";
        recent.current.onPartial(last);
        if (res.isFinal && last) {
          canRecognize = false;
          clearTimeout(confirm);
          confirm = window.setTimeout(() => finish(), stopping ? 0 : 450);
        }
      };
      engine.onend = () => {
        if (done || !canRecognize) return;
        canRecognize = false;
        if (stopping || last) finish();
        else unavailable(errors["no-speech"]);
      };
      engine.onerror = (e) => {
        if (done || !canRecognize) return;
        if (
          ["network", "service-not-allowed", "language-not-supported"].includes(
            e.error,
          )
        )
          rememberFailedService();
        unavailable(errors[e.error] || "无法转写，请用键盘听写。");
      };
      canRecognize = true;
      try {
        if (track) engine.start(track);
        else engine.start();
      } catch {
        try {
          engine.start();
        } catch {
          unavailable("无法启动语音识别，请检查浏览器设置。");
        }
      }
    }
    stop.current = end;
    analyze(false);
    showTime(0);
    setHint("");
    status("正在连接麦克风");
    onPartial("");
    message("");
    setActive(true);
    expand(true);
    if (bars.current) wave(bars.current, history, 0, false);
    if (!devices?.getUserMedia) {
      recognize();
      return;
    }
    // Invoke resume in the tap event, before waiting on the permission prompt (mobile Safari).
    try {
      if (Audio) {
        ctx = new Audio();
        void ctx.resume().catch(() => {});
      }
    } catch {}
    devices
      .getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      .then((stream) => {
        if (done) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        mic = stream;
        const track = stream.getAudioTracks()[0];
        if (!track) {
          error = errors["audio-capture"];
          finish();
          return;
        }
        track.onended = () => {
          error = "麦克风已断开，请重新录音。";
          finish();
        };
        if (ctx)
          try {
            const source = ctx.createMediaStreamSource(stream);
            analyser = ctx.createAnalyser();
            analyser.fftSize = samples.length;
            source.connect(analyser);
            const silent = ctx.createGain();
            silent.gain.value = 0;
            analyser.connect(silent);
            silent.connect(ctx.destination);
            if (ctx.createScriptProcessor && canRunLocal()) {
              processor = ctx.createScriptProcessor(2048, 1, 1);
              processor.onaudioprocess = (e) => {
                if (done || stopping) return;
                const finished = buffer.push(
                  e.inputBuffer.getChannelData(0),
                  e.inputBuffer.sampleRate,
                );
                if (finished && (localMode || buffer.size >= 16000 * 16)) end();
              };
              source.connect(processor);
              processor.connect(silent);
            }
            if (ctx.state !== "running") void ctx.resume().catch(() => {});
          } catch {
            analyser = undefined;
          }
        clock();
        if (typeof MediaRecorder !== "undefined")
          try {
            recorder = new MediaRecorder(stream);
            recorder.ondataavailable = (e) => {
              if (e.data.size > 0) chunks.push(e.data);
            };
            recorder.onstop = () => {
              if (sequence.current === ticket && chunks.length)
                setClip(
                  URL.createObjectURL(
                    new Blob(chunks, { type: chunks[0].type }),
                  ),
                );
            };
            recorder.start();
          } catch {
            recorder = undefined;
          }
        if (localMode && processor && canRunLocal()) {
          switchToLocal();
        } else recognize(track);
      })
      .catch((e) => {
        error =
          e?.name === "NotAllowedError"
            ? errors["not-allowed"]
            : errors["audio-capture"];
        finish();
      });
  }
  return (
    <>
      <div
        className={"island " + (active ? "record " : "") + (wide ? "wide" : "")}
      >
        <button
          type="button"
          className="start"
          title={submit ? "提交答案" : "浏览器识别英语，本站不保存录音"}
          onClick={submit ? () => onResult(value) : begin}
          disabled={disabled || active}
          aria-hidden={active}
        >
          {submit ? <Check size={23} /> : <Mic size={23} strokeWidth={2.45} />}
          {submit ? "提交答案" : label}
        </button>
        <div className="recordBody" aria-hidden={!active}>
          <span className="recTitle">{state}</span>
          <button
            className="minimize"
            aria-label="收起录音面板"
            disabled={!active || !wide}
            onClick={() => expand(false)}
          >
            <Minus />
          </button>
          <button
            className="osc"
            disabled={!active}
            aria-label={wide ? "收起录音面板" : "展开录音面板"}
            onClick={() => expand(!wide)}
          >
            <canvas
              ref={bars}
              width={528}
              height={124}
              className="bars"
              aria-label="实时麦克风波形"
            />
            <span className="time">{time(seconds)}</span>
            {!wide && <ChevronsUp size={14} />}
          </button>
          <span className="interim">{hint || value || "说出英文单词"}</span>
          <button
            className="stop"
            aria-label={analyzing ? "取消识别" : "停止录音并识别"}
            onClick={() => stop.current?.(false)}
            disabled={!active}
          >
            <Square fill="currentColor" strokeWidth={3} size={14} />
            <span>{analyzing ? "取消识别" : "结束录音"}</span>
          </button>
        </div>
      </div>
      {clip && !active && (
        <>
          <audio ref={audio} src={clip} />
          <button
            className="playback"
            onClick={() => {
              const el = audio.current;
              if (el) {
                el.currentTime = 0;
                void el.play().catch(() => message("无法播放这段录音。"));
              }
            }}
          >
            回听录音
          </button>
        </>
      )}
    </>
  );
}

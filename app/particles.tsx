import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import type { Deck } from "./model";

// Draw the row into its own bitmap so the disappearing pixels exactly match it.
function paint(c: HTMLCanvasElement, d: Deck, width: number) {
  const pix = Math.min(2, devicePixelRatio || 1);
  const h = 84;
  c.width = width * pix;
  c.height = h * pix;
  const g = c.getContext("2d")!;
  g.scale(pix, pix);
  g.fillStyle = "white";
  g.strokeStyle = "#e7e5de";
  g.beginPath();
  g.roundRect(0.5, 0.5, width - 1, h - 1, 18);
  g.fill();
  g.stroke();
  g.fillStyle = "#fff2bf";
  g.beginPath();
  g.roundRect(16, 20, 42, 44, 11);
  g.fill();
  g.strokeStyle = "#403929";
  g.lineJoin = "round";
  g.lineWidth = 2;
  g.lineCap = "round";
  g.stroke(
    new Path2D(
      "M44 51H31Q29 51 29 48V35Q29 32 32 32H44V46H32Q29 46 29 49M43 46V51M34 37H39",
    ),
  );
  const font = ' "PingFang SC","Microsoft YaHei",sans-serif';
  g.font = "600 16px" + font;
  g.fillStyle = "#252520";
  let label = d.name;
  while (label.length > 1 && g.measureText(label).width > width - 150)
    label = label.slice(0, -1);
  g.fillText(label + (label === d.name ? "" : "…"), 72, 38);
  g.font = "14px" + font;
  g.fillStyle = "#706e66";
  g.fillText(d.words.length + " 词", 72, 60);
}
export function PersonalRow({
  deck,
  pick,
  onDelete,
  disabled,
}: {
  deck: Deck;
  pick: () => void;
  onDelete: (c: HTMLCanvasElement) => void;
  disabled: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const draw = () => paint(c, deck, c.clientWidth);
    draw();
    const o = new ResizeObserver(draw);
    o.observe(c);
    return () => o.disconnect();
  }, [deck]);
  return (
    <div className="ownRow">
      <button
        onClick={pick}
        disabled={disabled}
        aria-label={"练习" + deck.name + "，" + deck.words.length + " 词"}
      >
        <canvas ref={ref} />
      </button>
      <button
        disabled={disabled}
        className="remove"
        aria-label={"删除" + deck.name}
        onClick={() => onDelete(ref.current!)}
      >
        <Trash2 size={20} />
      </button>
    </div>
  );
}
function dissolve(c: HTMLCanvasElement) {
  const box = c.getBoundingClientRect();
  const layer = document.createElement("canvas");
  const w = c.clientWidth,
    h = c.clientHeight;
  const tiny = document.createElement("canvas");
  tiny.width = w;
  tiny.height = h;
  const source = tiny.getContext("2d")!;
  source.drawImage(c, 0, 0, w, h);
  const buf = source.getImageData(0, 0, w, h).data;
  const dots: {
    x: number;
    y: number;
    dx: number;
    dy: number;
    delay: number;
    alpha: number;
    color: string;
  }[] = [];
  for (let x = 0; x < w; x += 2)
    for (let y = 0; y < h; y += 2) {
      const k = (y * w + x) * 4;
      if (!buf[k + 3]) continue;
      dots.push({
        x,
        y,
        dx: 26 + Math.random() * 135,
        dy: 26 + Math.random() * 117,
        delay: (x / w) * 0.52,
        alpha: buf[k + 3] / 255,
        color: "rgb(" + buf[k] + "," + buf[k + 1] + "," + buf[k + 2] + ")",
      });
    }
  layer.width = w + 178;
  layer.height = h + 154;
  Object.assign(layer.style, {
    position: "fixed",
    zIndex: "22",
    pointerEvents: "none",
    left: box.left + "px",
    top: box.top - 154 + "px",
  });
  document.body.appendChild(layer);
  const g = layer.getContext("2d")!;
  let frame = 0,
    at = 0,
    dir = 1,
    then = performance.now(),
    complete: (() => void) | undefined;
  function draw(now: number) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      at = dir === 1 ? 1 : 0;
    else at = Math.max(0, Math.min(1, at + (dir * (now - then)) / 1060));
    then = now;
    g.clearRect(0, 0, layer.width, layer.height);
    for (const d of dots) {
      const f = Math.max(0, (at - d.delay) / 0.48);
      if (f >= 1) continue;
      g.globalAlpha = (1 - f) * d.alpha;
      g.fillStyle = d.color;
      g.fillRect(d.x + d.dx * f * f, d.y + 154 - d.dy * f, 2, 2);
    }
    if (dir < 0 && at === 0) {
      layer.remove();
      complete?.();
    } else if (at < 1) frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return {
    undo(fn: () => void) {
      complete = fn;
      dir = -1.28;
      then = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    },
    dispose() {
      cancelAnimationFrame(frame);
      layer.remove();
    },
  };
}
export function useRemoval() {
  const [removed, setRemoved] = useState("");
  const task = useRef<{
    timer: number;
    animation: ReturnType<typeof dissolve>;
    commit: () => void;
  } | null>(null);
  function erase(d: Deck, c: HTMLCanvasElement, commit: () => void) {
    if (task.current) return;
    setRemoved(d.id);
    const animation = dissolve(c);
    const timer = window.setTimeout(() => {
      animation.dispose();
      setRemoved("");
      task.current = null;
      commit();
    }, 5600);
    task.current = { timer, animation, commit };
  }
  function undo() {
    const t = task.current;
    if (!t) return;
    clearTimeout(t.timer);
    t.animation.undo(() => {
      task.current = null;
      setRemoved("");
    });
  }
  useEffect(
    () => () => {
      const t = task.current;
      if (t) {
        clearTimeout(t.timer);
        t.animation.dispose();
        task.current = null;
      }
    },
    [],
  );
  return { erase, removed, undo };
}

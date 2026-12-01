import { useEffect, useRef, useState } from "react";

const KATAKANA = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ";
const LATIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const KATAKANA_SHARE = 0.6;
const FONT =
  'ui-monospace, "Noto Sans Mono CJK JP", "MS Gothic", "Osaka-Mono", monospace';

const hash = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const glyph = (k: number, j: number, tick: number) => {
  const h = hash(k * 13 + j, tick + j);
  return h < KATAKANA_SHARE
    ? KATAKANA[Math.floor((h / KATAKANA_SHARE) * KATAKANA.length)]
    : LATIN[
        Math.floor(((h - KATAKANA_SHARE) / (1 - KATAKANA_SHARE)) * LATIN.length)
      ];
};

interface CodeRainBackgroundProps {
  background?: string;
  head?: string;
  accent?: string;
  dim?: string;
  /** 0–1. Lower = calmer, keeps overlaid text readable. */
  opacity?: number;
  /** Characters per falling trail. */
  trail?: number;
  /** Pixel width of each column. */
  columnWidth?: number;
  /** Base fall speed in px/second. */
  speed?: number;
  pauseLabel?: string;
  playLabel?: string;
  className?: string;
  controlsClassName?: string;
}

export default function CodeRainBackground({
  background = "#000000",
  head   = "#FFF1E0",
  accent = "#FF8A2B",
  dim    = "#A85419",
  opacity = 0.25,
  trail = 16,
  columnWidth = 22,
  speed = 120,
  pauseLabel = "Pause animation",
  playLabel = "Play animation",
  className = "",
  controlsClassName = "",
}: CodeRainBackgroundProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(false);
  const kickRef = useRef<() => void>(() => {});
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);

    const fs = Math.min(columnWidth * 1.1, 22);
    const lh = fs * 1.1;
    const tail = trail * lh;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let t = 20; // start mid-stream so a static frame already shows rain
    let visible = true;
    let cols: { v: number; off: number; gap: number }[] = [];

    const build = () => {
      const n = Math.max(1, Math.round(W / columnWidth));
      cols = Array.from({ length: n }, (_, k) => ({
        v: speed * (0.6 + 0.8 * hash(k, 3.1)),
        off: hash(k, 7.7) * 5000,
        gap: hash(k, 9.3) * H * 0.6,
      }));
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (background !== "transparent") {
        ctx.globalAlpha = 1;
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.font = `500 ${fs}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const cw = W / cols.length;
      const tick = Math.floor(t * 10);
      cols.forEach((c, k) => {
        const span = H + tail + c.gap;
        const headY = (t * c.v + c.off) % span;
        const x = (k + 0.5) * cw;
        for (let j = 0; j < trail; j++) {
          const y = headY - j * lh;
          if (y < -fs || y > H + fs) continue;
ctx.globalAlpha =
  Math.pow(1 - j / trail, 0.6) * (j === 0 ? 1 : 0.85) * opacity;
ctx.fillStyle = j === 0 ? head : j < trail * 0.25 ? accent : dim;
          ctx.fillText(glyph(k, j, tick), x, y);
        }
      });
      ctx.globalAlpha = 1;
    };

    const canRun = () =>
      !pausedRef.current && !mq.matches && visible && !document.hidden;

    const frame = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      draw();
      if (canRun()) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const start = () => {
      if (!raf && canRun()) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      build();
      draw();
      start();
    };

    const onMotion = () => {
      setReduced(mq.matches);
      draw();
      start();
    };
    const onVisibility = () => {
      if (!document.hidden) start();
    };

    kickRef.current = start;

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    io.observe(wrap);
    document.addEventListener("visibilitychange", onVisibility);
    mq.addEventListener("change", onMotion);
    resize();

    return () => {
      cancelAnimationFrame(raf);
      raf = 0;
      kickRef.current = () => {};
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      mq.removeEventListener("change", onMotion);
    };
  }, [background, head, accent, dim, opacity, trail, columnWidth, speed]);

  const toggle = () => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    kickRef.current();
  };

  return (
    <>
      <div
        ref={wrapRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-0 overflow-hidden ${className}`}
        style={
          background === "transparent"
            ? undefined
            : { backgroundColor: background }
        }
      >
        <canvas ref={canvasRef} className="relative z-10 block h-full w-full" />
      </div>
      {!reduced && (
        <div className="pointer-events-none absolute inset-x-0 bottom-5 sm:bottom-6 z-20 px-6 lg:px-10">
          <div className={`flex justify-end ${controlsClassName}`}>
            <button
              type="button"
              onClick={toggle}
              className="pointer-events-auto rounded border border-white/40 bg-black/70 px-3 py-1.5 text-xs text-white/90 hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {paused ? playLabel : pauseLabel}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

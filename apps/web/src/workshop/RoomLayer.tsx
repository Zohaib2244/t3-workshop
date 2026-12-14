import { applyPalette, paletteFromImage } from "./palette";
import { createCabinFx } from "./cabinFx";
import { createEffects } from "./fx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useTheme } from "../hooks/useTheme";
import { allRooms, PHASES, phaseArt, type Phase } from "./rooms";
import { useWorkshop, type RoomFraming } from "./store";
import { useAttention } from "./useAttention";
import { useNow } from "./useHour";
import "./workshop.css";

const KEYFRAMES: ReadonlyArray<readonly [number, Phase]> = [
  [0, "night"],
  [5, "night"],
  [7, "morning"],
  [9.5, "morning"],
  [11.5, "noon"],
  [16, "noon"],
  [17.8, "evening"],
  [19, "evening"],
  [20.5, "night"],
  [24, "night"],
];

const TINTS: Record<Phase, readonly [number, number, number, number]> = {
  morning: [255, 205, 215, 0.3],
  noon: [255, 255, 255, 0],
  evening: [255, 165, 105, 0.35],
  night: [70, 85, 150, 0.6],
};

function blend(hour: number) {
  let index = 0;
  while (index < KEYFRAMES.length - 2 && hour >= KEYFRAMES[index + 1]![0]) index += 1;
  const [from, a] = KEYFRAMES[index]!;
  const [to, b] = KEYFRAMES[index + 1]!;
  return { a, b, mix: Math.min(1, Math.max(0, (hour - from) / (to - from))) };
}

interface Ghost {
  id: string;
  src: string;
  fill: boolean;
  box: { width: number; height: number; left: number; top: number };
  image: React.CSSProperties;
}

/** The painting behind the whole app, and the few movements that report on the agents. */
export function RoomLayer() {
  const state = useWorkshop();
  const now = useNow();
  const attention = useAttention();
  const { setAppearanceMode, appearanceMode } = useTheme();
  const room =
    allRooms(state.own).find((candidate) => candidate.id === state.room) ?? allRooms([])[0]!;
  const framing: RoomFraming = { ...room.framing, ...state.framing[room.id] };

  const realHour = now.getHours() + now.getMinutes() / 60;
  const hour =
    state.hourOverride ??
    (state.light === "day" ? 13 : state.light === "night" || state.light === "late" ? 22 : realHour);
  const dark = hour < 7 || hour >= 18;
  // The workshop is a dark room at every hour; the hour changes the painting, not the panels.
  const wantedMode = state.light === "off" ? null : "dark";

  useEffect(() => {
    if (wantedMode !== null && wantedMode !== appearanceMode) setAppearanceMode(wantedMode);
  }, [wantedMode, appearanceMode, setAppearanceMode]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.ws = "";
    root.dataset.wsPanels = state.light === "late" ? "solid" : state.panels;
    return () => {
      delete root.dataset.ws;
      delete root.dataset.wsPanels;
    };
  }, [state.panels, state.light]);

  // The app wears the colours of whatever wallpaper is up.
  useEffect(() => {
    let current = true;
    const source = room.src ?? phaseArt("night");
    void paletteFromImage(source).then((palette) => {
      if (current) applyPalette(palette);
    });
    return () => {
      current = false;
    };
  }, [room.src]);
  useEffect(() => () => applyPalette(null), []);

  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useLayoutEffect(() => {
    const read = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  const [natural, setNatural] = useState({ w: 941, h: 1672 });
  const cover = Math.max(viewport.w / natural.w, viewport.h / natural.h);
  const scale =
    (framing.fitHeight ? Math.min(cover, viewport.h / natural.h) : cover) * framing.zoom;
  const width = natural.w * scale;
  const height = natural.h * scale;

  const { a, b, mix } = blend(hour);
  const opacity = (phase: Phase) => {
    if (a === b) return phase === a ? 1 : 0;
    const ia = PHASES.indexOf(a);
    const ib = PHASES.indexOf(b);
    const index = PHASES.indexOf(phase);
    // The lower painting of the pair stays opaque, so the cross-fade never dips.
    if (index === Math.min(ia, ib)) return 1;
    if (index === Math.max(ia, ib)) return ib > ia ? mix : 1 - mix;
    return 0;
  };
  const tint = TINTS[a].map((value, index) => value + (TINTS[b][index]! - value) * mix);
  const imageStyle = {
    transform: framing.flip ? "scaleX(-1)" : undefined,
    filter: `brightness(${(1 - framing.dim) * (state.light === "late" ? 0.45 : 1)}) blur(${framing.blur}px)`,
  };
  const at = (point: readonly [number, number]) => ({
    x: framing.flip ? 1 - point[0] : point[0],
    y: point[1],
  });

  // Changing wallpaper melts from the old picture to the new one instead of cutting.
  const snapshot = useRef<Ghost | null>(null);
  const lastRoom = useRef(room.id);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  useLayoutEffect(() => {
    if (lastRoom.current === room.id) return;
    lastRoom.current = room.id;
    if (!snapshot.current) return;
    setGhost(snapshot.current);
    const timer = window.setTimeout(() => setGhost(null), 1100);
    return () => window.clearTimeout(timer);
  }, [room.id]);
  useEffect(() => {
    snapshot.current = {
      id: room.id,
      src: room.src ?? phaseArt(opacity("night") > 0.5 ? "night" : "noon"),
      fill: Boolean(framing.fitHeight && room.src),
      box: { width, height, left: (viewport.w - width) * framing.x, top: (viewport.h - height) * framing.y },
      image: imageStyle,
    };
  });

  const par = useRef<HTMLDivElement>(null);
  const fxCanvas = useRef<HTMLCanvasElement>(null);
  const liveFx = useRef({ active: state.effects[room.id] ?? [], amount: state.fxAmount });
  useEffect(() => {
    liveFx.current = { active: state.effects[room.id] ?? [], amount: state.fxAmount };
  });

  // The picture drifts a little against the pointer, and the effects drift further: depth.
  useEffect(() => {
    if (state.parallax === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (par.current) par.current.style.transform = "";
      if (fxCanvas.current) fxCanvas.current.style.transform = "";
      return;
    }
    const reach = state.parallax === 2 ? 34 : 14;
    const goal = { x: 0, y: 0 };
    const now = { x: 0, y: 0 };
    const move = (event: PointerEvent) => {
      goal.x = (event.clientX / window.innerWidth - 0.5) * 2;
      goal.y = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    let raf = 0;
    const tick = () => {
      now.x += (goal.x - now.x) * 0.06;
      now.y += (goal.y - now.y) * 0.06;
      if (par.current)
        par.current.style.transform = `translate3d(${-now.x * reach}px, ${-now.y * reach * 0.7}px, 0) scale(${1 + reach / 500})`;
      if (fxCanvas.current)
        fxCanvas.current.style.transform = `translate3d(${now.x * reach * 0.8}px, ${now.y * reach * 0.5}px, 0)`;
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move);
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, [state.parallax]);

  useEffect(() => {
    const context = fxCanvas.current?.getContext("2d");
    if (!context || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const draw = createEffects();
    let frame = 0;
    let had = false;
    const timer = window.setInterval(() => {
      const { active, amount } = liveFx.current;
      if (active.length === 0) {
        if (had) context.clearRect(0, 0, context.canvas.width, context.canvas.height);
        had = false;
        return;
      }
      if (document.hidden) return;
      had = true;
      frame += 1;
      const accent =
        getComputedStyle(document.documentElement).getPropertyValue("--ws-accent").trim() || "#ffd9a0";
      draw(context, frame, active, amount, accent);
    }, 40);
    return () => window.clearInterval(timer);
  }, []);

  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({
    framing,
    fx: room.fx,
    busy: attention.busy,
    late: state.light === "late",
  });
  useEffect(() => {
    live.current = { framing, fx: room.fx, busy: attention.busy, late: state.light === "late" };
  });
  const canvasHeight = Math.round((470 * natural.h) / natural.w);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const cabin = createCabinFx();
    // Steam means an agent is working; the sleeping cat's "z" means none is.
    const timer = window.setInterval(() => {
      const { framing: room, fx, busy, late } = live.current;
      const { width: cw, height: ch } = context.canvas;
      context.clearRect(0, 0, cw, ch);
      if (document.hidden || late) return;
      frame += 1;
      const spot = (point: readonly [number, number]) => ({
        x: (room.flip ? 1 - point[0] : point[0]) * cw,
        y: point[1] * ch,
      });
      if (busy > 0 && room.mug) {
        const mug = spot(room.mug);
        context.strokeStyle = "#fff";
        context.lineWidth = 3;
        context.lineCap = "round";
        for (let k = 0; k < 3; k += 1) {
          const t = (frame / 70 + k / 3) % 1;
          const y = mug.y - t * 55;
          context.globalAlpha = 0.45 * (1 - t);
          context.beginPath();
          context.moveTo(mug.x - k * 5, y);
          context.quadraticCurveTo(
            mug.x + 6 + Math.sin(frame / 15 + k) * 8,
            y - 13,
            mug.x - 2 - k * 4,
            y - 26,
          );
          context.stroke();
        }
      } else if (busy === 0 && room.cat) {
        const cat = spot(room.cat);
        const direction = room.flip ? -1 : 1;
        context.fillStyle = "#fff";
        for (let k = 0; k < 3; k += 1) {
          const t = (frame / 160 + k / 3) % 1;
          context.globalAlpha = Math.sin(t * Math.PI) * 0.8;
          context.font = `800 ${9 + t * 9}px system-ui`;
          context.fillText("z", cat.x + t * 26 * direction, cat.y - t * 46);
        }
      }
      context.globalAlpha = 1;
      if (fx === "cabin") cabin(context, frame, busy, spot);
    }, 50);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="ws-room" aria-hidden>
      <div className="ws-par" ref={par}>
      {framing.fitHeight && room.src ? (
        <img className="ws-room-fill" src={room.src} alt="" />
      ) : null}
      <div
        className="ws-scene"
        data-fit={framing.fitHeight ? "" : undefined}
        style={{
          width,
          height,
          left: (viewport.w - width) * framing.x,
          top: (viewport.h - height) * framing.y,
        }}
      >
        {room.src === null ? (
          PHASES.map((phase) => (
            <img
              key={phase}
              src={phaseArt(phase)}
              alt=""
              style={{ ...imageStyle, opacity: opacity(phase) }}
            />
          ))
        ) : (
          <img
            key={room.src}
            src={room.src}
            alt=""
            style={imageStyle}
            onLoad={(event) =>
              setNatural({
                w: event.currentTarget.naturalWidth,
                h: event.currentTarget.naturalHeight,
              })
            }
          />
        )}
        {room.src !== null && room.night ? (
          <img src={room.night} alt="" style={{ ...imageStyle, opacity: opacity("night") }} />
        ) : null}
        {room.src !== null && framing.tint && !room.night ? (
          <div
            className="ws-tint"
            style={{ background: `rgb(${tint[0]},${tint[1]},${tint[2]})`, opacity: tint[3] }}
          />
        ) : null}
        {framing.lamp ? (
          <div
            className={attention.needs.length > 0 ? "ws-glow ws-glow-ask" : "ws-glow"}
            style={{
              left: `${at(framing.lamp).x * 100}%`,
              top: `${at(framing.lamp).y * 100}%`,
              opacity: attention.needs.length > 0 ? undefined : dark ? 0.9 : 0.2,
            }}
          />
        ) : null}
        <canvas ref={canvas} width={470} height={canvasHeight} />
      </div>
      </div>
      {ghost ? (
        <div className="ws-ghost" key={ghost.id}>
          {ghost.fill ? <img className="ws-room-fill" src={ghost.src} alt="" /> : null}
          <div className="ws-scene" data-fit={ghost.fill ? "" : undefined} style={ghost.box}>
            <img src={ghost.src} alt="" style={ghost.image} />
          </div>
        </div>
      ) : null}
      <canvas ref={fxCanvas} className="ws-fx" width={viewport.w} height={viewport.h} />
    </div>
  );
}

import { applyPalette, paletteFromImage } from "./palette";
import { createEffects } from "./fx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useTheme } from "../hooks/useTheme";
import { allRooms, BUILT_IN_ROOMS } from "./rooms";
import { useWorkshop, type RoomFraming } from "./store";
import { useAttention } from "./useAttention";
import { useNow } from "./useHour";
import "./workshop.css";

interface Ghost {
  id: string;
  src: string;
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
    allRooms(state.own).find((candidate) => candidate.id === state.room) ?? BUILT_IN_ROOMS[0]!;
  const framing: RoomFraming = { ...room.framing, ...state.framing[room.id] };
  const dark = now.getHours() < 7 || now.getHours() >= 18;

  // The workshop is a dark room at every hour.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the app's theme, which lives outside React
  useEffect(() => {
    if (appearanceMode !== "dark") setAppearanceMode("dark");
  }, [appearanceMode, setAppearanceMode]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- data attributes on <html> that the stylesheet reads
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.ws = "";
    root.dataset.wsPanels = state.panels;
    return () => {
      delete root.dataset.ws;
      delete root.dataset.wsPanels;
    };
  }, [state.panels]);

  // The app wears the colours of whatever wallpaper is up.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- colour variables on <html>, read from the picture once it has loaded
  useEffect(() => {
    let current = true;
    void paletteFromImage(room.src).then((palette) => {
      if (current) applyPalette(palette);
    });
    return () => {
      current = false;
    };
  }, [room.src]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- removes those colour variables on unmount
  useEffect(() => () => applyPalette(null), []);

  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the window's resize listener
  useLayoutEffect(() => {
    const read = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  const [natural, setNatural] = useState({ w: 941, h: 1672 });
  const scale = Math.max(viewport.w / natural.w, viewport.h / natural.h) * framing.zoom;
  const width = natural.w * scale;
  const height = natural.h * scale;
  const box = {
    width,
    height,
    left: (viewport.w - width) * framing.x,
    top: (viewport.h - height) * framing.y,
  };

  const imageStyle = {
    transform: framing.flip ? "scaleX(-1)" : undefined,
    filter: `brightness(${1 - framing.dim})`,
  };
  const at = (point: readonly [number, number]) => ({
    x: framing.flip ? 1 - point[0] : point[0],
    y: point[1],
  });

  // Changing wallpaper melts from the old picture to the new one instead of cutting.
  const snapshot = useRef<Ghost | null>(null);
  const lastRoom = useRef(room.id);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer that ends the cross-fade to the new picture
  useLayoutEffect(() => {
    if (lastRoom.current === room.id) return;
    lastRoom.current = room.id;
    if (!snapshot.current) return;
    setGhost(snapshot.current);
    const timer = window.setTimeout(() => setGhost(null), 1100);
    return () => window.clearTimeout(timer);
  }, [room.id]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- remembers what is on screen, to fade out of it
  useEffect(() => {
    snapshot.current = { id: room.id, src: room.src, box, image: imageStyle };
  });

  const par = useRef<HTMLDivElement>(null);
  const fxCanvas = useRef<HTMLCanvasElement>(null);
  const liveFx = useRef({ active: state.effects[room.id] ?? [], amount: state.fxAmount });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the latest choices to the effects timer
  useEffect(() => {
    liveFx.current = { active: state.effects[room.id] ?? [], amount: state.fxAmount };
  });

  // The picture drifts a little against the pointer, and the effects drift further: depth.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pointer listener and animation frames moving DOM nodes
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

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer drawing on the effects canvas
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
        getComputedStyle(document.documentElement).getPropertyValue("--ws-accent").trim() ||
        "#ffd9a0";
      draw(context, frame, active, amount, accent);
    }, 40);
    return () => window.clearInterval(timer);
  }, []);

  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ framing, busy: attention.busy });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the latest choices to the drawing timer
  useEffect(() => {
    live.current = { framing, busy: attention.busy };
  });
  const canvasHeight = Math.round((470 * natural.h) / natural.w);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer drawing on the picture's canvas
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    // Steam means an agent is working; the sleeping cat's "z" means none is.
    const timer = window.setInterval(() => {
      const { framing: room, busy } = live.current;
      const { width: cw, height: ch } = context.canvas;
      context.clearRect(0, 0, cw, ch);
      if (document.hidden) return;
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
    }, 50);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="ws-room" aria-hidden>
      <div className="ws-par" ref={par}>
        <div className="ws-scene" style={box}>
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
          <div className="ws-scene" style={ghost.box}>
            <img src={ghost.src} alt="" style={ghost.image} />
          </div>
        </div>
      ) : null}
      <canvas ref={fxCanvas} className="ws-fx" width={viewport.w} height={viewport.h} />
    </div>
  );
}

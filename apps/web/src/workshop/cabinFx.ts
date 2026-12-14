/** Live details for the cabin painting. Everything is placed as a fraction of the picture. */

type Spot = (point: readonly [number, number]) => { x: number; y: number };

const FIRE = [0.883, 0.745] as const;
const MONITOR = { x0: 0.178, x1: 0.36, y0: 0.578, y1: 0.645 };
/** The four panes of the window, so snow never lands on the frame. */
const PANES = [
  [0.583, 0.314, 0.757, 0.429],
  [0.772, 0.314, 0.953, 0.429],
  [0.583, 0.439, 0.757, 0.556],
  [0.772, 0.439, 0.953, 0.556],
] as const;
const SKY = { x0: 0.585, x1: 0.95, y0: 0.318, y1: 0.43 };

interface Flake {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
}
interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function createCabinFx() {
  const flakes: Flake[] = Array.from({ length: 52 }, () => ({
    x: rand(PANES[0][0], PANES[1][2]),
    y: rand(PANES[0][1], PANES[2][3]),
    speed: rand(0.0009, 0.0022),
    size: rand(0.9, 1.8),
    phase: rand(0, 6.3),
  }));
  const stars = Array.from({ length: 18 }, (_, index) => ({
    x: rand(SKY.x0, SKY.x1),
    y: rand(SKY.y0, SKY.y1),
    rate: 18 + (index % 5) * 7,
    phase: rand(0, 6.3),
  }));
  const embers: Ember[] = Array.from({ length: 16 }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 1,
    age: 1,
  }));

  return function draw(
    context: CanvasRenderingContext2D,
    frame: number,
    busy: number,
    spot: Spot,
  ) {
    const { width: cw, height: ch } = context.canvas;
    const X = (value: number) => value * cw;
    const Y = (value: number) => value * ch;

    // Snow falling past the window, only inside the panes.
    context.save();
    context.beginPath();
    for (const [x0, y0, x1, y1] of PANES) context.rect(X(x0), Y(y0), X(x1 - x0), Y(y1 - y0));
    context.clip();
    context.fillStyle = "#dbe8ff";
    for (const flake of flakes) {
      flake.y += flake.speed;
      if (flake.y > PANES[2][3]) {
        flake.y = PANES[0][1];
        flake.x = rand(PANES[0][0], PANES[1][2]);
      }
      const sway = Math.sin(frame / 38 + flake.phase) * 0.004;
      context.globalAlpha = 0.75;
      context.fillRect(X(flake.x + sway), Y(flake.y), flake.size, flake.size);
    }
    // Stars blink in the sky above the trees.
    context.fillStyle = "#fff";
    for (const star of stars) {
      context.globalAlpha = 0.15 + 0.7 * (0.5 + 0.5 * Math.sin(frame / star.rate + star.phase));
      context.fillRect(X(star.x), Y(star.y), 1.3, 1.3);
    }
    context.restore();

    // The fire: a warm pool that wavers, and a wash that reaches the desk and the rug.
    const flicker =
      0.7 + 0.18 * Math.sin(frame / 3.1) + 0.1 * Math.sin(frame / 1.7 + 2) + Math.random() * 0.06;
    const fire = spot(FIRE);
    context.globalCompositeOperation = "lighter";
    let glow = context.createRadialGradient(fire.x, fire.y, 0, fire.x, fire.y, X(0.3));
    glow.addColorStop(0, `rgba(255,140,40,${0.3 * flicker})`);
    glow.addColorStop(1, "rgba(255,140,40,0)");
    context.fillStyle = glow;
    context.globalAlpha = 1;
    context.fillRect(0, 0, cw, ch);
    glow = context.createRadialGradient(fire.x, fire.y, 0, fire.x, fire.y, X(1.0));
    glow.addColorStop(0, `rgba(255,110,30,${0.09 * flicker})`);
    glow.addColorStop(1, "rgba(255,110,30,0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, cw, ch);

    // Sparks lifting off the logs.
    for (const ember of embers) {
      ember.age += 1;
      if (ember.age >= ember.life) {
        ember.x = FIRE[0] + rand(-0.025, 0.025);
        ember.y = FIRE[1] - 0.012;
        ember.vx = rand(-0.0004, 0.0004);
        ember.vy = -rand(0.0006, 0.0016);
        ember.life = rand(50, 120);
        ember.age = 0;
      }
      ember.x += ember.vx + Math.sin((frame + ember.life) / 9) * 0.0002;
      ember.y += ember.vy;
      const point = spot([ember.x, ember.y]);
      context.globalAlpha = 1 - ember.age / ember.life;
      context.fillStyle = ember.age % 7 < 3 ? "#ffd27a" : "#ff8a2a";
      context.fillRect(point.x, point.y, 1.5, 1.5);
    }
    context.globalAlpha = 1;

    // The screen only comes alive while an agent is working.
    if (busy > 0) {
      const screen = spot([MONITOR.x0, MONITOR.y0]);
      const w = X(MONITOR.x1 - MONITOR.x0);
      const h = Y(MONITOR.y1 - MONITOR.y0);
      context.fillStyle = "rgba(90,230,160,0.10)";
      context.fillRect(screen.x, screen.y, w, h);
      context.fillStyle = "rgba(140,255,190,0.55)";
      const rows = 6;
      for (let row = 0; row < rows; row += 1) {
        const seed = Math.floor(frame / 14) + row * 7;
        const length = 0.25 + 0.6 * Math.abs(Math.sin(seed * 12.9898));
        context.fillRect(
          screen.x + w * 0.08,
          screen.y + h * (0.12 + (row / rows) * 0.76),
          w * 0.84 * length,
          Math.max(1, h * 0.05),
        );
      }
      const screenGlow = context.createRadialGradient(
        screen.x + w / 2,
        screen.y + h / 2,
        0,
        screen.x + w / 2,
        screen.y + h / 2,
        X(0.2),
      );
      screenGlow.addColorStop(0, "rgba(90,230,160,0.10)");
      screenGlow.addColorStop(1, "rgba(90,230,160,0)");
      context.fillStyle = screenGlow;
      context.fillRect(0, 0, cw, ch);
    }
    context.globalCompositeOperation = "source-over";
  };
}

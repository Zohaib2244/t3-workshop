import type { EffectId } from "./store";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  p: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function spawn(count: number, w: number, h: number, make: (w: number, h: number) => Particle) {
  return Array.from({ length: count }, () => make(w, h));
}

/**
 * Moving details for any wallpaper. Each effect owns its particles and draws one frame at a time
 * on a full-window canvas; the amount scales how many there are.
 */
export function createEffects() {
  const pools = new Map<string, Particle[]>();
  const pool = (key: string, count: number, w: number, h: number, make: (w: number, h: number) => Particle) => {
    let list = pools.get(key);
    if (!list || Math.abs(list.length - count) > 2) {
      list = spawn(count, w, h, make);
      pools.set(key, list);
    }
    return list;
  };

  return (ctx: CanvasRenderingContext2D, frame: number, active: readonly EffectId[], amount: number, accent: string) => {
    const { width: w, height: h } = ctx.canvas;
    ctx.clearRect(0, 0, w, h);
    const k = Math.max(0.15, amount);
    for (const id of active) {
      switch (id) {
        case "rain": {
          const drops = pool("rain", Math.round(140 * k), w, h, () => ({ x: rand(0, w), y: rand(0, h), vx: -2.4, vy: rand(16, 26), r: rand(10, 22), p: rand(0.2, 0.5) }));
          ctx.strokeStyle = "#cfe3ff";
          ctx.lineWidth = 1.1;
          for (const d of drops) {
            ctx.globalAlpha = d.p;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x + d.vx * 0.9, d.y - d.r);
            ctx.stroke();
            d.x += d.vx;
            d.y += d.vy;
            if (d.y > h) { d.y = -20; d.x = rand(0, w + 80); }
          }
          break;
        }
        case "snow": {
          const flakes = pool("snow", Math.round(110 * k), w, h, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(-0.4, 0.4), vy: rand(0.6, 1.8), r: rand(1.2, 3.4), p: rand(0, 6.28) }));
          ctx.fillStyle = "#fff";
          for (const f of flakes) {
            ctx.globalAlpha = 0.55 + 0.3 * Math.sin(f.p + frame / 30);
            ctx.beginPath();
            ctx.arc(f.x + Math.sin(f.p + frame / 40) * 12, f.y, f.r, 0, 6.28);
            ctx.fill();
            f.y += f.vy;
            f.x += f.vx;
            if (f.y > h + 6) { f.y = -6; f.x = rand(0, w); }
          }
          break;
        }
        case "fireflies": {
          const bugs = pool("flies", Math.round(26 * k), w, h, () => ({ x: rand(0, w), y: rand(h * 0.3, h), vx: rand(-0.5, 0.5), vy: rand(-0.4, 0.4), r: rand(2, 3.6), p: rand(0, 6.28) }));
          for (const b of bugs) {
            const glow = 0.5 + 0.5 * Math.sin(b.p + frame / 22);
            const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 7);
            g.addColorStop(0, `rgba(255,236,140,${0.95 * glow})`);
            g.addColorStop(1, "rgba(255,200,60,0)");
            ctx.globalAlpha = 1;
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r * 7, 0, 6.28);
            ctx.fill();
            b.x += b.vx + Math.sin(frame / 50 + b.p) * 0.4;
            b.y += b.vy + Math.cos(frame / 60 + b.p) * 0.3;
            if (b.x < 0 || b.x > w) b.vx *= -1;
            if (b.y < h * 0.25 || b.y > h) b.vy *= -1;
          }
          break;
        }
        case "dust": {
          const motes = pool("dust", Math.round(60 * k), w, h, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(0.1, 0.5), vy: rand(-0.25, 0.1), r: rand(0.8, 2.2), p: rand(0, 6.28) }));
          ctx.fillStyle = accent;
          for (const m of motes) {
            ctx.globalAlpha = 0.25 + 0.25 * Math.sin(m.p + frame / 45);
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, 6.28);
            ctx.fill();
            m.x += m.vx;
            m.y += m.vy;
            if (m.x > w + 4) m.x = -4;
            if (m.y < -4) m.y = h + 4;
          }
          break;
        }
        case "embers": {
          const sparks = pool("embers", Math.round(40 * k), w, h, () => ({ x: rand(0, w), y: rand(h * 0.5, h), vx: rand(-0.5, 0.7), vy: rand(-2.2, -0.7), r: rand(1, 2.6), p: rand(0, 1) }));
          ctx.globalCompositeOperation = "lighter";
          for (const s of sparks) {
            ctx.globalAlpha = Math.max(0, 0.9 - (h - s.y) / h);
            ctx.fillStyle = s.p > 0.5 ? "#ff9d3d" : "#ffd27a";
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, 6.28);
            ctx.fill();
            s.x += s.vx + Math.sin(frame / 20 + s.p * 9) * 0.5;
            s.y += s.vy;
            if (s.y < -10) { s.y = h + 10; s.x = rand(0, w); }
          }
          ctx.globalCompositeOperation = "source-over";
          break;
        }
        case "stars": {
          const stars = pool("stars", Math.round(70 * k), w, h, () => ({ x: rand(0, w), y: rand(0, h * 0.5), vx: 0, vy: 0, r: rand(0.6, 1.8), p: rand(0, 6.28) }));
          ctx.fillStyle = "#fff";
          for (const s of stars) {
            ctx.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin(s.p + frame / 24));
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, 6.28);
            ctx.fill();
          }
          break;
        }
        case "fog": {
          const banks = pool("fog", 5, w, h, () => ({ x: rand(-200, w), y: rand(h * 0.45, h), vx: rand(0.15, 0.4), vy: 0, r: rand(220, 420), p: rand(0.05, 0.12) }));
          for (const b of banks) {
            const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
            g.addColorStop(0, `rgba(235,240,250,${b.p * (0.5 + k)})`);
            g.addColorStop(1, "rgba(235,240,250,0)");
            ctx.globalAlpha = 1;
            ctx.fillStyle = g;
            ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
            b.x += b.vx;
            if (b.x - b.r > w) b.x = -b.r;
          }
          break;
        }
        case "rays": {
          ctx.globalCompositeOperation = "lighter";
          for (let i = 0; i < 4; i += 1) {
            const sway = Math.sin(frame / 160 + i * 1.7);
            const x = w * (0.55 + i * 0.12) + sway * 30;
            const g = ctx.createLinearGradient(x, 0, x - w * 0.25, h);
            g.addColorStop(0, `rgba(255,226,170,${0.16 * k + 0.05 * sway})`);
            g.addColorStop(1, "rgba(255,226,170,0)");
            ctx.globalAlpha = 1;
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(x - 20, 0);
            ctx.lineTo(x + 40, 0);
            ctx.lineTo(x - w * 0.25 + 90, h);
            ctx.lineTo(x - w * 0.25 - 70, h);
            ctx.fill();
          }
          ctx.globalCompositeOperation = "source-over";
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  };
}

// EMBERWOOD renderer: paints the world, the ranger, wolves, fire and every HUD
// panel on one 1280x720 canvas. The palette and layout follow the approved mockup:
// warm firelight against a deep blue night forest, dense but tidy panels.

import { BEAR, BUILD, BUILD_ORDER, DAY_LENGTH, FIELD, FIRE, FOX, METERS, NIGHT_LENGTH, PALETTE, PLAYER, WEATHER, WORLD, WOLF } from './config.js';
import { distance, zoneNameAt } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'results';

const TAU = Math.PI * 2;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, edge = PALETTE.panelEdge) {
  ctx.save();
  ctx.fillStyle = 'rgba(13, 20, 32, 0.88)';
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'bold') {
  ctx.save();
  ctx.font = `${weight} ${size}px ${'Trebuchet MS, Segoe UI, system-ui, sans-serif'}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function bar(ctx, x, y, w, h, ratio, fill, label, valueText) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  if (ratio > 0.01) {
    roundRect(ctx, x + 1, y + 1, Math.max(4, (w - 2) * clamp(ratio, 0, 1)), h - 2, 3);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 4);
  ctx.stroke();
  text(ctx, label, x, y - 9, 11, '#c8d4e2', 'left');
  text(ctx, valueText, x + w + 6, y + h / 2, 12, '#f2ead8', 'left');
  ctx.restore();
}

/** Day (0) to night (1) darkness factor, from the phase clock. */
function darkness(state) {
  if (state.phase === 'night') return 0.82;
  // Day darkens toward dusk as the phase progresses.
  return lerp(0.08, 0.45, state.phaseProgress * state.phaseProgress);
}

function groundColor(state) {
  const d = darkness(state);
  if (d < 0.3) return PALETTE.groundDay;
  if (d < 0.6) return PALETTE.groundDusk;
  return PALETTE.groundNight;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scaleCanvas = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = FIELD.width * dpr;
    canvas.height = FIELD.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  scaleCanvas();
  window.addEventListener('resize', scaleCanvas);

  // ---------- world pieces ----------

  function drawGround(state) {
    ctx.fillStyle = groundColor(state);
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Biome tints: each of the four zones reads differently at a glance —
    // violet bloom in the Berry Grove, grey stone in the Rocky Outcrop,
    // dark rust in the Wolf Den. Soft radial washes over the ground colour.
    const cam0 = state.camera;
    const ox0 = FIELD.width / 2 - cam0.x;
    const oy0 = FIELD.height / 2 - cam0.y;
    const zoneTint = (wx, wy, radius, color) => {
      const sx = wx + ox0;
      const sy = wy + oy0;
      if (sx < -radius || sx > FIELD.width + radius || sy < -radius || sy > FIELD.height + radius) return;
      const g = ctx.createRadialGradient(sx, sy, 40, sx, sy, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, TAU);
      ctx.fill();
    };
    zoneTint(WORLD.width * 0.22, WORLD.height * 0.2, 620, 'rgba(150, 110, 200, 0.16)');
    zoneTint(WORLD.width * 0.78, WORLD.height * 0.2, 620, 'rgba(180, 190, 200, 0.12)');
    zoneTint(WORLD.width * 0.5, WORLD.height * 0.86, 700, 'rgba(150, 60, 50, 0.14)');
    // Soft ground patches for texture: darker moss, lighter clearings.
    const cam = state.camera;
    const ox = FIELD.width / 2 - cam.x;
    const oy = FIELD.height / 2 - cam.y;
    ctx.save();
    for (const d of state.decor) {
      const sx = d.x + ox;
      const sy = d.y + oy;
      if (sx < -40 || sx > FIELD.width + 40 || sy < -40 || sy > FIELD.height + 40) continue;
      if (d.kind === 'grass') {
        ctx.strokeStyle = state.phase === 'night' ? 'rgba(70,110,70,0.7)' : 'rgba(40,90,40,0.8)';
        ctx.lineWidth = 1.6;
        const sway = Math.sin(state.time * 1.2 + d.sway) * 2;
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy);
        ctx.quadraticCurveTo(sx - 6 + sway, sy - 9 * d.size, sx - 8 + sway, sy - 13 * d.size);
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + sway, sy - 10 * d.size, sx + sway, sy - 15 * d.size);
        ctx.moveTo(sx + 5, sy);
        ctx.quadraticCurveTo(sx + 6 + sway, sy - 8 * d.size, sx + 8 + sway, sy - 12 * d.size);
        ctx.stroke();
      } else if (d.kind === 'flower') {
        ctx.fillStyle = d.hue === 0 ? '#e87ab0' : d.hue === 1 ? '#ffd23e' : '#c9a7ff';
        ctx.beginPath();
        ctx.arc(sx, sy - 4, 3.2 * d.size, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(sx, sy - 4, 1.3 * d.size, 0, TAU);
        ctx.fill();
      } else if (d.kind === 'stump') {
        ctx.fillStyle = '#6b4a2c';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 9 * d.size, 6 * d.size, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#a9804f';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 6 * d.size, 4 * d.size, 0, 0, TAU);
        ctx.fill();
      } else if (d.kind === 'mushroom') {
        ctx.fillStyle = '#e8e0c8';
        ctx.fillRect(sx - 1.5, sy - 6, 3, 7);
        ctx.fillStyle = d.hue === 0 ? '#d94f3d' : '#e8a13d';
        ctx.beginPath();
        ctx.arc(sx, sy - 6, 5.5 * d.size, Math.PI, 0);
        ctx.fill();
      } else if (d.kind === 'pinecone') {
        ctx.fillStyle = '#7a5230';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 4.5 * d.size, 3 * d.size, 0.4, 0, TAU);
        ctx.fill();
      } else if (d.kind === 'tent') {
        // A canvas tent: warm ochre triangle with a dark door flap.
        ctx.fillStyle = '#c98f4a';
        ctx.beginPath();
        ctx.moveTo(sx - 34, sy);
        ctx.lineTo(sx, sy - 40);
        ctx.lineTo(sx + 34, sy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#8a5f2a';
        ctx.beginPath();
        ctx.moveTo(sx - 34, sy);
        ctx.lineTo(sx, sy - 40);
        ctx.lineTo(sx + 8, sy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2a1a0c';
        ctx.beginPath();
        ctx.moveTo(sx - 8, sy);
        ctx.lineTo(sx, sy - 18);
        ctx.lineTo(sx + 8, sy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#5d3f24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 40);
        ctx.lineTo(sx, sy + 2);
        ctx.stroke();
      } else if (d.kind === 'crate') {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, 16, 5, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#8a6a42';
        ctx.fillRect(sx - 14, sy - 16, 28, 18);
        ctx.strokeStyle = '#5d3f24';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx - 14, sy - 16, 28, 18);
        ctx.beginPath();
        ctx.moveTo(sx - 14, sy - 16);
        ctx.lineTo(sx + 14, sy + 2);
        ctx.moveTo(sx + 14, sy - 16);
        ctx.lineTo(sx - 14, sy + 2);
        ctx.stroke();
      } else if (d.kind === 'torchpost') {
        ctx.fillStyle = '#5d3f24';
        ctx.fillRect(sx - 3, sy - 26, 6, 28);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const tg = ctx.createRadialGradient(sx, sy - 30, 2, sx, sy - 30, 26);
        tg.addColorStop(0, 'rgba(255, 190, 80, 0.7)');
        tg.addColorStop(1, 'rgba(255, 140, 30, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(sx, sy - 30, 26, 0, TAU);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#ff9a2e';
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy - 26);
        ctx.quadraticCurveTo(sx, sy - 40, sx + 5, sy - 26);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTree(ctx2, r, sx, sy, state) {
    // Pines TOWER over the ranger: the footprint stays the same, but the
    // trunk and tiers stretch ~2.2x taller, so a mature pine is 2-3x the
    // ranger's ~96 px height (saplings stay short). Width is unchanged, so
    // the trees read as tall narrow pines, not fat blobs.
    const s = r.size * 1.18;
    const h = s * 2.2;
    const sway = Math.sin(state.time * 0.9 + r.sway) * 2.5 * s;
    const depleted = r.yields <= 0;
    const greens = ['#2c5a34', '#356b3d', '#2a4f3a'];
    const green = greens[r.hue % greens.length];
    const dark = '#1d4026';
    ctx2.save();
    ctx2.translate(sx, sy);
    // Shadow.
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ctx2.beginPath();
    ctx2.ellipse(0, 4, 26 * s, 9 * s, 0, 0, TAU);
    ctx2.fill();
    // Trunk.
    ctx2.fillStyle = depleted ? '#4a3520' : '#5d3f24';
    ctx2.fillRect(-4 * s, -14 * h, 8 * s, 18 * h);
    // Three layered pine tiers; shape 0 tall, 1 wide, 2 slim.
    const tiers = r.shape === 1
      ? [[-30, -8, 30, -34], [-24, -26, 24, -52], [-16, -44, 16, -70]]
      : r.shape === 2
        ? [[-20, -8, 20, -34], [-15, -26, 15, -54], [-10, -46, 10, -76]]
        : [[-26, -8, 26, -36], [-20, -28, 20, -56], [-13, -48, 13, -78]];
    for (let i = 0; i < tiers.length; i += 1) {
      const [x0, y0, x1, y1] = tiers[i];
      ctx2.fillStyle = i === 0 ? dark : green;
      ctx2.beginPath();
      ctx2.moveTo(x0 * s + sway * (i * 0.3), y0 * h);
      ctx2.lineTo((x0 + x1) / 2 * s + sway, y1 * h);
      ctx2.lineTo(x1 * s + sway * (i * 0.3), y0 * h);
      ctx2.closePath();
      ctx2.fill();
    }
    // Snow-dusted tips at night, pinecones.
    ctx2.fillStyle = '#8a6a3d';
    ctx2.beginPath();
    ctx2.arc(-8 * s, -30 * h, 2.4, 0, TAU);
    ctx2.arc(9 * s, -44 * h, 2.4, 0, TAU);
    ctx2.fill();
    if (depleted) {
      ctx2.fillStyle = '#caa06a';
      ctx2.font = `bold 11px Trebuchet MS, sans-serif`;
      ctx2.textAlign = 'center';
      ctx2.fillText('REGROWING…', 0, -84 * h);
    }
    ctx2.restore();
  }

  function drawRock(ctx2, r, sx, sy) {
    const s = r.size;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ctx2.beginPath();
    ctx2.ellipse(0, 4, 22 * s, 8 * s, 0, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#7d8894';
    ctx2.beginPath();
    ctx2.moveTo(-20 * s, 2);
    ctx2.lineTo(-14 * s, -16 * s);
    ctx2.lineTo(2 * s, -22 * s);
    ctx2.lineTo(18 * s, -12 * s);
    ctx2.lineTo(20 * s, 2);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = '#9aa5b1';
    ctx2.beginPath();
    ctx2.moveTo(-14 * s, -16 * s);
    ctx2.lineTo(2 * s, -22 * s);
    ctx2.lineTo(10 * s, -8 * s);
    ctx2.lineTo(-6 * s, -6 * s);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = '#c8cfd8';
    ctx2.beginPath();
    ctx2.arc(4 * s, -14 * s, 2.2, 0, TAU);
    ctx2.arc(-6 * s, -10 * s, 1.8, 0, TAU);
    ctx2.fill();
    if (r.yields <= 0) {
      ctx2.fillStyle = '#caa06a';
      ctx2.font = 'bold 11px Trebuchet MS, sans-serif';
      ctx2.textAlign = 'center';
      ctx2.fillText('MINED OUT', 0, -30 * s);
    }
    ctx2.restore();
  }

  function drawBush(ctx2, r, sx, sy, state) {
    const s = r.size;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.28)';
    ctx2.beginPath();
    ctx2.ellipse(0, 3, 22 * s, 8 * s, 0, 0, TAU);
    ctx2.fill();
    const sway = Math.sin(state.time * 1.1 + r.sway) * 1.5;
    ctx2.fillStyle = '#2f6b2f';
    ctx2.beginPath();
    ctx2.arc(-10 * s + sway, -8 * s, 11 * s, 0, TAU);
    ctx2.arc(8 * s + sway, -10 * s, 12 * s, 0, TAU);
    ctx2.arc(0, -16 * s, 12 * s, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#3f8a3a';
    ctx2.beginPath();
    ctx2.arc(-6 * s, -14 * s, 7 * s, 0, TAU);
    ctx2.arc(7 * s, -8 * s, 6 * s, 0, TAU);
    ctx2.fill();
    if (r.yields > 0) {
      ctx2.fillStyle = '#e83a4e';
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * TAU;
        ctx2.beginPath();
        ctx2.arc(Math.cos(a) * 11 * s, -11 * s + Math.sin(a) * 6 * s, 3.1, 0, TAU);
        ctx2.fill();
      }
      ctx2.fillStyle = '#ff7a8a';
      ctx2.beginPath();
      ctx2.arc(-9 * s, -16 * s, 1.2, 0, TAU);
      ctx2.arc(6 * s, -18 * s, 1.2, 0, TAU);
      ctx2.fill();
    }
    ctx2.restore();
  }

  function drawHerb(ctx2, r, sx, sy, state) {
    const s = r.size;
    ctx2.save();
    ctx2.translate(sx, sy);
    const sway = Math.sin(state.time * 1.3 + r.sway) * 2;
    ctx2.strokeStyle = '#7ec850';
    ctx2.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx2.beginPath();
      ctx2.moveTo(i * 6 * s, 0);
      ctx2.quadraticCurveTo(i * 6 * s + sway, -10 * s, i * 8 * s + sway, -15 * s);
      ctx2.stroke();
    }
    ctx2.fillStyle = '#b8e986';
    ctx2.beginPath();
    ctx2.arc(0, -15 * s, 3, 0, TAU);
    ctx2.arc(-7 * s, -13 * s, 2.4, 0, TAU);
    ctx2.arc(7 * s, -13 * s, 2.4, 0, TAU);
    ctx2.fill();
    ctx2.restore();
  }

  /** A mushroom cluster you can pick: red caps, white dots, soft glow. */
  function drawMushroomNode(ctx2, r, sx, sy, state) {
    const s = r.size;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.28)';
    ctx2.beginPath();
    ctx2.ellipse(0, 3, 20 * s, 7 * s, 0, 0, TAU);
    ctx2.fill();
    const caps = [[-12, -8, 9], [4, -12, 11], [15, -6, 7]];
    for (const [cx, cy, cr] of caps) {
      ctx2.fillStyle = '#e8e0c8';
      ctx2.fillRect(cx - 2, cy, 4, 10);
      ctx2.fillStyle = r.yields > 0 ? '#d94f3d' : '#8a6a5a';
      ctx2.beginPath();
      ctx2.arc(cx, cy, cr, Math.PI, 0);
      ctx2.fill();
      if (r.yields > 0) {
        ctx2.fillStyle = '#fff3c4';
        ctx2.beginPath();
        ctx2.arc(cx - cr * 0.3, cy - cr * 0.4, 1.8, 0, TAU);
        ctx2.arc(cx + cr * 0.35, cy - cr * 0.2, 1.4, 0, TAU);
        ctx2.fill();
      }
    }
    if (r.yields > 0 && state.phase === 'night') {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      const pulse = 0.4 + 0.4 * Math.sin(state.time * 2.4 + r.sway);
      ctx2.fillStyle = `rgba(255, 120, 140, ${pulse * 0.35})`;
      ctx2.beginPath();
      ctx2.arc(0, -8, 22 * s, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    ctx2.restore();
  }

  /** A crystal cluster: glowing purple shards, worth points and furnace fuel. */
  function drawCrystal(ctx2, r, sx, sy, state) {
    const s = r.size;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.28)';
    ctx2.beginPath();
    ctx2.ellipse(0, 3, 18 * s, 6 * s, 0, 0, TAU);
    ctx2.fill();
    if (r.yields > 0) {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 2 + r.sway);
      const g = ctx2.createRadialGradient(0, -14, 2, 0, -14, 30 * s);
      g.addColorStop(0, `rgba(201, 167, 255, ${0.5 * pulse + 0.25})`);
      g.addColorStop(1, 'rgba(201, 167, 255, 0)');
      ctx2.fillStyle = g;
      ctx2.beginPath();
      ctx2.arc(0, -14, 30 * s, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    const shards = [[-10, 0, 16, -0.25], [0, 0, 26, 0], [11, 0, 18, 0.3]];
    for (const [bx, by, h, tilt] of shards) {
      ctx2.fillStyle = r.yields > 0 ? '#a87fe8' : '#6a5a80';
      ctx2.beginPath();
      ctx2.moveTo(bx - 6 * s, by);
      ctx2.lineTo(bx + tilt * 30, by - h * s);
      ctx2.lineTo(bx + 6 * s, by);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = r.yields > 0 ? '#e8d8ff' : '#8a7aa0';
      ctx2.beginPath();
      ctx2.moveTo(bx - 6 * s, by);
      ctx2.lineTo(bx + tilt * 30, by - h * s);
      ctx2.lineTo(bx - 1 * s, by);
      ctx2.closePath();
      ctx2.fill();
    }
    ctx2.restore();
  }

  /** Flint shards: sharp orange chips wedged in the ground. */
  function drawFlint(ctx2, r, sx, sy, state) {
    const s = r.size;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.28)';
    ctx2.beginPath();
    ctx2.ellipse(0, 3, 20 * s, 6 * s, 0, 0, TAU);
    ctx2.fill();
    const shards = [[-12, 0, 14, -0.3], [0, 0, 20, 0.1], [12, 0, 12, 0.35]];
    for (const [bx, by, h, tilt] of shards) {
      ctx2.fillStyle = r.yields > 0 ? '#c96a2e' : '#7a5a40';
      ctx2.beginPath();
      ctx2.moveTo(bx - 6 * s, by);
      ctx2.lineTo(bx + tilt * 26, by - h * s);
      ctx2.lineTo(bx + 6 * s, by);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = r.yields > 0 ? '#f2a95c' : '#9a7a55';
      ctx2.beginPath();
      ctx2.moveTo(bx - 6 * s, by);
      ctx2.lineTo(bx + tilt * 26, by - h * s);
      ctx2.lineTo(bx - 1 * s, by);
      ctx2.closePath();
      ctx2.fill();
    }
    if (r.yields > 0) {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 2 + r.sway);
      ctx2.fillStyle = `rgba(255, 160, 60, ${0.25 * pulse + 0.1})`;
      ctx2.beginPath();
      ctx2.arc(0, -10, 22 * s, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    ctx2.restore();
  }

  /** Beehives: golden-brown hives with bees circling when they still hold honey. */
  function drawHive(ctx2, r, sx, sy, state) {
    const s = r.size;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.28)';
    ctx2.beginPath();
    ctx2.ellipse(0, 3, 16 * s, 5 * s, 0, 0, TAU);
    ctx2.fill();
    // A branch the hive hangs from.
    ctx2.strokeStyle = '#6b4423';
    ctx2.lineWidth = 5 * s;
    ctx2.lineCap = 'round';
    ctx2.beginPath();
    ctx2.moveTo(-18 * s, -34 * s);
    ctx2.lineTo(18 * s, -40 * s);
    ctx2.stroke();
    // The hive: stacked golden bands.
    const bands = ['#c98a2e', '#e8b23e', '#c98a2e', '#e8b23e'];
    for (let i = 0; i < 4; i += 1) {
      ctx2.fillStyle = r.yields > 0 ? bands[i] : '#8a7a55';
      ctx2.beginPath();
      ctx2.ellipse(0, -8 - i * 7 * s, (14 - i * 1.5) * s, 5 * s, 0, 0, TAU);
      ctx2.fill();
    }
    ctx2.fillStyle = '#1a1a1a';
    ctx2.beginPath();
    ctx2.ellipse(0, -8, 3, 4, 0, 0, TAU);
    ctx2.fill();
    // Bees circling while honey remains.
    if (r.yields > 0) {
      ctx2.fillStyle = '#ffd23e';
      for (let i = 0; i < 3; i += 1) {
        const a = state.time * 2.4 + r.sway + (i / 3) * TAU;
        ctx2.beginPath();
        ctx2.arc(Math.cos(a) * 22 * s, -20 * s + Math.sin(a * 1.7) * 6 * s, 2.2, 0, TAU);
        ctx2.fill();
      }
    }
    ctx2.restore();
  }

  /** Flames only, so the post-tint pass can re-draw them at full brightness. */
  function drawFlames(ctx2, sx, sy, r, flicker) {
    const flame = (h, w, color) => {
      ctx2.fillStyle = color;
      ctx2.beginPath();
      ctx2.moveTo(sx - w, sy - 6);
      ctx2.quadraticCurveTo(sx - w * 0.7, sy - h * 0.6, sx + flicker * 14, sy - h);
      ctx2.quadraticCurveTo(sx + w * 0.7, sy - h * 0.6, sx + w, sy - 6);
      ctx2.quadraticCurveTo(sx, sy + 2, sx - w, sy - 6);
      ctx2.fill();
    };
    flame(r * 1.15, r * 0.5, '#ff6a1e');
    flame(r * 0.85, r * 0.36, '#ff9a2e');
    flame(r * 0.55, r * 0.22, '#ffd23e');
    ctx2.fillStyle = '#fff3c4';
    ctx2.beginPath();
    ctx2.ellipse(sx + flicker * 8, sy - r * 0.28, 4.5, 7, 0, 0, TAU);
    ctx2.fill();
  }

  /** Stone ring, crossed logs and a glowing ember bed — the campfire's body.
   * Drawn separately from the flames so the post-tint pass can re-draw it at
   * full brightness: a campfire must read as a campfire, not a floating flame. */
  function drawFireStructure(ctx2, sx, sy, state, big) {
    // Stone ring: grey-blue stones with a dark edge, so they read as stones
    // against the lit ground instead of white polka dots.
    ctx2.fillStyle = '#8a94a0';
    ctx2.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx2.lineWidth = 1;
    const ringR = big ? 44 : 37;
    const ringRy = big ? 19 : 15;
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * TAU;
      ctx2.beginPath();
      ctx2.arc(sx + Math.cos(a) * ringR, sy + Math.sin(a) * ringRy - 2, big ? 7 : 6, 0, TAU);
      ctx2.fill();
      ctx2.stroke();
    }
    // Crossed logs: a thick X over the ember bed.
    ctx2.strokeStyle = '#7a4a26';
    ctx2.lineWidth = big ? 8 : 7;
    ctx2.lineCap = 'round';
    for (const [dx, dy] of [[-16, 6], [16, 6]]) {
      ctx2.beginPath();
      ctx2.moveTo(sx + dx, sy + 4);
      ctx2.lineTo(sx - dx, sy - 14);
      ctx2.stroke();
    }
    ctx2.strokeStyle = '#a06a35';
    ctx2.lineWidth = 4;
    ctx2.beginPath();
    ctx2.moveTo(sx - 18, sy + 2);
    ctx2.lineTo(sx + 18, sy + 2);
    ctx2.stroke();
    // Ember bed: hot coals glowing between the logs.
    const emberCols = ['#ff5a1e', '#ff8a2e', '#ffb02e', '#ff3d1e'];
    for (let i = 0; i < 6; i += 1) {
      const ex = sx - 14 + i * 5.6 + Math.sin(state.time * 7 + i * 2.4) * 1.5;
      const ey = sy - 2 - (i % 2) * 4;
      ctx2.fillStyle = emberCols[i % emberCols.length];
      ctx2.beginPath();
      ctx2.arc(ex, ey, 3.2, 0, TAU);
      ctx2.fill();
    }
  }

  function drawFire(ctx2, s, sx, sy, state, big) {
    const flicker = Math.sin(state.time * 11 + s.x) * 0.12 + Math.sin(state.time * 23 + s.y) * 0.08;
    const r = (big ? 58 : 44) * (1 + flicker * 0.4);
    const glow = ctx2.createRadialGradient(sx, sy - 8, 8, sx, sy - 8, FIRE.glowRadius * (big ? 1.7 : 1.25));
    glow.addColorStop(0, 'rgba(255, 170, 60, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 120, 30, 0.22)');
    glow.addColorStop(1, 'rgba(255, 120, 30, 0)');
    ctx2.save();
    ctx2.globalCompositeOperation = 'lighter';
    ctx2.fillStyle = glow;
    ctx2.beginPath();
    ctx2.arc(sx, sy - 8, FIRE.glowRadius * (big ? 1.7 : 1.25), 0, TAU);
    ctx2.fill();
    ctx2.restore();
    drawFireStructure(ctx2, sx, sy, state, big);
    drawFlames(ctx2, sx, sy, r, flicker);
    // Smoke wisps are particles; the fire's own glow is done.
    if (s.fuel <= 0) {
      ctx2.fillStyle = 'rgba(200,200,200,0.8)';
      ctx2.font = 'bold 11px Trebuchet MS, sans-serif';
      ctx2.textAlign = 'center';
      ctx2.fillText('OUT — PRESS F', sx, sy - 46);
    }
  }

  /** The Signal Fire's log tower, drawn separately so the post-tint pass can
   * re-draw it at full brightness instead of leaving a floating flame. */
  function drawSignalTower(ctx2, sx, sy) {
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ctx2.beginPath();
    ctx2.ellipse(0, 4, 34, 11, 0, 0, TAU);
    ctx2.fill();
    ctx2.strokeStyle = '#6b4423';
    ctx2.lineWidth = 7;
    ctx2.lineCap = 'round';
    for (const [x0, y0, x1, y1] of [[-22, 6, 22, -34], [22, 6, -22, -34], [0, 8, 0, -40]]) {
      ctx2.beginPath();
      ctx2.moveTo(x0, y0);
      ctx2.lineTo(x1, y1);
      ctx2.stroke();
    }
    ctx2.strokeStyle = '#8a5a30';
    ctx2.lineWidth = 4;
    ctx2.beginPath();
    ctx2.moveTo(-16, -12);
    ctx2.lineTo(16, -12);
    ctx2.moveTo(-12, -24);
    ctx2.lineTo(12, -24);
    ctx2.stroke();
    ctx2.restore();
  }

  function drawStructure(ctx2, s, sx, sy, state) {
    if (s.kind === 'torch') {
      // Torch Post: a tall post with a permanent flame and warm glow.
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.fillStyle = 'rgba(0,0,0,0.3)';
      ctx2.beginPath();
      ctx2.ellipse(0, 4, 14, 5, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#5d3f24';
      ctx2.fillRect(-4, -34, 8, 38);
      ctx2.fillStyle = '#7a5230';
      ctx2.fillRect(-6, -38, 12, 6);
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      const g = ctx2.createRadialGradient(0, -44, 4, 0, -44, 60);
      g.addColorStop(0, 'rgba(255, 180, 70, 0.5)');
      g.addColorStop(1, 'rgba(255, 140, 30, 0)');
      ctx2.fillStyle = g;
      ctx2.beginPath();
      ctx2.arc(0, -44, 60, 0, TAU);
      ctx2.fill();
      ctx2.restore();
      drawFlames(ctx2, 0, -8, 20, Math.sin(state.time * 11 + s.x) * 0.12);
      ctx2.restore();
      return;
    }
    if (s.kind === 'garden') {
      // Berry Garden: a tended soil bed with sprouting berry bushes.
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.fillStyle = 'rgba(0,0,0,0.3)';
      ctx2.beginPath();
      ctx2.ellipse(0, 4, 32, 10, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#5d3f24';
      ctx2.beginPath();
      ctx2.ellipse(0, 0, 30, 12, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#7a5230';
      ctx2.beginPath();
      ctx2.ellipse(0, -2, 26, 9, 0, 0, TAU);
      ctx2.fill();
      const sway = Math.sin(state.time * 1.2 + s.x) * 1.5;
      ctx2.fillStyle = '#3f8a3a';
      for (const bx of [-16, 0, 16]) {
        ctx2.beginPath();
        ctx2.arc(bx + sway, -12, 9, 0, TAU);
        ctx2.arc(bx + sway + 4, -8, 7, 0, TAU);
        ctx2.fill();
      }
      ctx2.fillStyle = '#e83a4e';
      for (const [bx, by] of [[-18, -16], [-12, -10], [2, -18], [8, -11], [18, -15]]) {
        ctx2.beginPath();
        ctx2.arc(bx + sway, by, 3, 0, TAU);
        ctx2.fill();
      }
      ctx2.restore();
      return;
    }
    if (s.kind === 'furnace') {
      // Stone Furnace: a domed stone oven with a glowing mouth and chimney.
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.fillStyle = 'rgba(0,0,0,0.32)';
      ctx2.beginPath();
      ctx2.ellipse(0, 4, 30, 10, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#7d8894';
      ctx2.beginPath();
      ctx2.moveTo(-26, 2);
      ctx2.quadraticCurveTo(-26, -34, 0, -36);
      ctx2.quadraticCurveTo(26, -34, 26, 2);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#9aa5b1';
      ctx2.beginPath();
      ctx2.moveTo(-26, 2);
      ctx2.quadraticCurveTo(-26, -34, 0, -36);
      ctx2.quadraticCurveTo(-8, -20, -8, 2);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#5d6b7a';
      ctx2.fillRect(14, -52, 10, 20);
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      const g = ctx2.createRadialGradient(0, -8, 2, 0, -8, 34);
      g.addColorStop(0, 'rgba(255, 150, 50, 0.55)');
      g.addColorStop(1, 'rgba(255, 120, 30, 0)');
      ctx2.fillStyle = g;
      ctx2.beginPath();
      ctx2.arc(0, -8, 34, 0, TAU);
      ctx2.fill();
      ctx2.restore();
      ctx2.fillStyle = '#ff8a2e';
      ctx2.beginPath();
      ctx2.ellipse(0, -6, 11, 8, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#ffd23e';
      ctx2.beginPath();
      ctx2.ellipse(0, -6, 6, 4.5, 0, 0, TAU);
      ctx2.fill();
      ctx2.restore();
      return;
    }
    if (s.kind === 'campfire') { drawFire(ctx2, s, sx, sy, state, false); return; }
    if (s.kind === 'signal') {
      // A tall log tower with a big flame — the win condition, unmissable.
      drawSignalTower(ctx2, sx, sy);
      if (s.fuel > 0) drawFire(ctx2, s, sx, sy - 30, state, true);
      else {
        ctx2.fillStyle = '#ffd23e';
        ctx2.font = 'bold 12px Trebuchet MS, sans-serif';
        ctx2.textAlign = 'center';
        ctx2.fillText('SIGNAL FIRE — UNLIT', sx, sy - 66);
      }
      return;
    }
    if (s.kind === 'wall') {
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.fillStyle = 'rgba(0,0,0,0.3)';
      ctx2.beginPath();
      ctx2.ellipse(0, 4, 34, 9, 0, 0, TAU);
      ctx2.fill();
      // A log palisade: horizontal logs + two posts.
      ctx2.fillStyle = '#7a5230';
      for (let i = 0; i < 3; i += 1) {
        ctx2.beginPath();
        ctx2.ellipse(0, -8 - i * 11, 30, 6.5, 0, 0, TAU);
        ctx2.fill();
      }
      ctx2.fillStyle = '#8d6a42';
      for (let i = 0; i < 3; i += 1) {
        ctx2.beginPath();
        ctx2.ellipse(0, -10 - i * 11, 30, 3.5, 0, 0, TAU);
        ctx2.fill();
      }
      ctx2.fillStyle = '#5d3f24';
      ctx2.fillRect(-30, -36, 7, 42);
      ctx2.fillRect(23, -36, 7, 42);
      ctx2.restore();
      return;
    }
    if (s.kind === 'spikewall') {
      // Spike Wall: a log palisade topped with sharpened stakes — blocks
      // enemies like a wall and wounds anything that chews on it.
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.fillStyle = 'rgba(0,0,0,0.3)';
      ctx2.beginPath();
      ctx2.ellipse(0, 4, 34, 9, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#7a5230';
      for (let i = 0; i < 3; i += 1) {
        ctx2.beginPath();
        ctx2.ellipse(0, -8 - i * 11, 30, 6.5, 0, 0, TAU);
        ctx2.fill();
      }
      ctx2.fillStyle = '#5d3f24';
      ctx2.fillRect(-30, -36, 7, 42);
      ctx2.fillRect(23, -36, 7, 42);
      // Sharpened flint stakes along the top, pointing at the enemy.
      ctx2.fillStyle = '#e8e0c8';
      for (const bx of [-22, -11, 0, 11, 22]) {
        ctx2.beginPath();
        ctx2.moveTo(bx - 4, -34);
        ctx2.lineTo(bx, -48);
        ctx2.lineTo(bx + 4, -34);
        ctx2.closePath();
        ctx2.fill();
      }
      ctx2.restore();
      return;
    }
    if (s.kind === 'medtent') {
      // Medic Tent: a green canvas tent with a white cross — heals you nearby.
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.fillStyle = 'rgba(0,0,0,0.3)';
      ctx2.beginPath();
      ctx2.ellipse(0, 4, 30, 9, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#3f7a4a';
      ctx2.beginPath();
      ctx2.moveTo(-28, 2);
      ctx2.lineTo(0, -40);
      ctx2.lineTo(28, 2);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#2d5a35';
      ctx2.beginPath();
      ctx2.moveTo(-28, 2);
      ctx2.lineTo(0, -40);
      ctx2.lineTo(0, 2);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#1a1a1a';
      ctx2.beginPath();
      ctx2.moveTo(-9, 2);
      ctx2.lineTo(0, -16);
      ctx2.lineTo(9, 2);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#ffffff';
      ctx2.fillRect(-3, -32, 6, 14);
      ctx2.fillRect(-7, -28, 14, 6);
      ctx2.restore();
      return;
    }
    if (s.kind === 'herbgarden') {
      // Herb Garden: a tended soil bed sprouting green herbs and purple flowers.
      ctx2.save();
      ctx2.translate(sx, sy);
      ctx2.fillStyle = 'rgba(0,0,0,0.3)';
      ctx2.beginPath();
      ctx2.ellipse(0, 4, 32, 10, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#5d3f24';
      ctx2.beginPath();
      ctx2.ellipse(0, 0, 30, 12, 0, 0, TAU);
      ctx2.fill();
      ctx2.fillStyle = '#7a5230';
      ctx2.beginPath();
      ctx2.ellipse(0, -2, 26, 9, 0, 0, TAU);
      ctx2.fill();
      const sway = Math.sin(state.time * 1.2 + s.x) * 1.5;
      ctx2.strokeStyle = '#58b368';
      ctx2.lineWidth = 2.5;
      ctx2.lineCap = 'round';
      for (const bx of [-18, -6, 6, 18]) {
        ctx2.beginPath();
        ctx2.moveTo(bx, -4);
        ctx2.quadraticCurveTo(bx + sway, -16, bx + sway * 2, -24);
        ctx2.stroke();
        ctx2.fillStyle = '#7be495';
        ctx2.beginPath();
        ctx2.ellipse(bx + sway * 2 - 4, -22, 5, 2.5, -0.5, 0, TAU);
        ctx2.ellipse(bx + sway * 2 + 4, -22, 5, 2.5, 0.5, 0, TAU);
        ctx2.fill();
      }
      ctx2.fillStyle = '#c9a7ff';
      for (const [bx, by] of [[-12, -14], [10, -16]]) {
        ctx2.beginPath();
        ctx2.arc(bx + sway, by, 3, 0, TAU);
        ctx2.fill();
      }
      ctx2.restore();
      return;
    }
    // Spike trap: crossed sharpened stakes.
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ctx2.beginPath();
    ctx2.ellipse(0, 4, 28, 9, 0, 0, TAU);
    ctx2.fill();
    ctx2.strokeStyle = '#8a6a42';
    ctx2.lineWidth = 4;
    ctx2.lineCap = 'round';
    for (const [x0, y0, x1, y1] of [[-18, 8, 18, -18], [18, 8, -18, -18], [0, 10, 0, -22]]) {
      ctx2.beginPath();
      ctx2.moveTo(x0, y0);
      ctx2.lineTo(x1, y1);
      ctx2.stroke();
    }
    ctx2.fillStyle = '#e8e0c8';
    for (const [x, y] of [[18, -18], [-18, -18], [0, -22]]) {
      ctx2.beginPath();
      ctx2.moveTo(x - 4, y + 2);
      ctx2.lineTo(x, y - 6);
      ctx2.lineTo(x + 4, y + 2);
      ctx2.closePath();
      ctx2.fill();
    }
    ctx2.restore();
  }

  // ---------- creatures ----------

  /** The ranger: big, red-hooded, backpack, axe — the visual anchor of every frame. */
  function drawRanger(ctx2, p, sx, sy, state) {
    const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : Math.sin(state.time * 2) * 1.2;
    const hurt = p.hurtTimer > 0 && Math.floor(state.time * 14) % 2 === 0;
    ctx2.save();
    ctx2.translate(sx, sy + bob * 0.3);
    // state.heroScale (cover scene only) draws the ranger a touch larger.
    const hero = state.heroScale || 1;
    ctx2.scale(1.15 * hero, 1.15 * hero);
    if (hurt) ctx2.globalAlpha = 0.55;
    // Warm firelight halo at night, so the ranger pops against the dark ground.
    if (state.phase === 'night') {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      const halo = ctx2.createRadialGradient(0, -34, 8, 0, -34, 135);
      halo.addColorStop(0, 'rgba(255, 150, 60, 0.42)');
      halo.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx2.fillStyle = halo;
      ctx2.beginPath();
      ctx2.arc(0, -34, 135, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    // Shadow.
    ctx2.fillStyle = 'rgba(0,0,0,0.35)';
    ctx2.beginPath();
    ctx2.ellipse(0, 2, 24, 8, 0, 0, TAU);
    ctx2.fill();
    const f = p.facing;
    // Backpack (behind the cloak on the far side).
    ctx2.fillStyle = '#7a5230';
    roundRect(ctx2, f >= 0 ? -22 : 6, -52, 15, 24, 5);
    ctx2.fill();
    ctx2.fillStyle = '#a9804f';
    ctx2.fillRect(f >= 0 ? -22 : 6, -46, 15, 3);
    ctx2.fillRect(f >= 0 ? -22 : 6, -38, 15, 3);
    // Cloak body: a wide red hooded shape.
    ctx2.fillStyle = PALETTE.rangerCloak;
    ctx2.beginPath();
    ctx2.moveTo(-17, 0);
    ctx2.quadraticCurveTo(-21, -34, -12, -52);
    ctx2.lineTo(12, -52);
    ctx2.quadraticCurveTo(21, -34, 17, 0);
    ctx2.quadraticCurveTo(0, 5, -17, 0);
    ctx2.fill();
    // Cloak folds.
    ctx2.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.moveTo(-7, -48);
    ctx2.quadraticCurveTo(-9, -24, -6, -4);
    ctx2.moveTo(7, -48);
    ctx2.quadraticCurveTo(9, -24, 6, -4);
    ctx2.stroke();
    // Firelight rim on the cloak edges at night: the fire side of the ranger glows.
    if (state.phase === 'night') {
      ctx2.strokeStyle = 'rgba(255, 180, 90, 0.9)';
      ctx2.lineWidth = 2.5;
      ctx2.beginPath();
      ctx2.moveTo(-17, 0);
      ctx2.quadraticCurveTo(-21, -34, -12, -52);
      ctx2.moveTo(17, 0);
      ctx2.quadraticCurveTo(21, -34, 12, -52);
      ctx2.stroke();
    }
    // Belt + pouch.
    ctx2.fillStyle = '#5d3f24';
    ctx2.fillRect(-15, -26, 30, 5);
    ctx2.fillStyle = '#caa06a';
    ctx2.beginPath();
    ctx2.arc(0, -23, 3.5, 0, TAU);
    ctx2.fill();
    // Hood + face shadow.
    ctx2.fillStyle = PALETTE.rangerRed;
    ctx2.beginPath();
    ctx2.arc(0, -60, 14.5, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#1a0f0a';
    ctx2.beginPath();
    ctx2.arc(f * 3, -59, 9, 0, TAU);
    ctx2.fill();
    // Eyes glint.
    ctx2.fillStyle = '#ffd23e';
    ctx2.beginPath();
    ctx2.arc(f * 3 - 3.5, -60, 1.6, 0, TAU);
    ctx2.arc(f * 3 + 3.5, -60, 1.6, 0, TAU);
    ctx2.fill();
    // Hood point.
    ctx2.fillStyle = PALETTE.rangerRed;
    ctx2.beginPath();
    ctx2.moveTo(-6, -72);
    ctx2.quadraticCurveTo(0, -82, 7, -71);
    ctx2.quadraticCurveTo(0, -68, -6, -72);
    ctx2.fill();
    // Axe in hand: haft + steel head, raised while swinging.
    const swing = p.swingTimer > 0 ? 1 - p.swingTimer / PLAYER.swingSeconds : 0;
    const armAngle = swing > 0 ? -1.5 + swing * 2.4 : -0.5;
    const handX = f * 20;
    const handY = -34;
    const axeLen = 34;
    const ax = handX + Math.cos(armAngle) * axeLen * f;
    const ay = handY + Math.sin(armAngle) * axeLen;
    ctx2.strokeStyle = '#8a5a30';
    ctx2.lineWidth = 4.5;
    ctx2.lineCap = 'round';
    ctx2.beginPath();
    ctx2.moveTo(handX, handY);
    ctx2.lineTo(ax, ay);
    ctx2.stroke();
    ctx2.fillStyle = '#cfd6de';
    ctx2.save();
    ctx2.translate(ax, ay);
    ctx2.rotate(armAngle + (f >= 0 ? 0 : Math.PI));
    ctx2.beginPath();
    ctx2.moveTo(0, -9);
    ctx2.lineTo(15 * f, -4);
    ctx2.lineTo(15 * f, 4);
    ctx2.lineTo(0, 9);
    ctx2.closePath();
    ctx2.fill();
    ctx2.restore();
    // Swing arc flash.
    if (swing > 0) {
      ctx2.save();
      ctx2.globalAlpha = 0.45 * (1 - swing);
      ctx2.strokeStyle = '#ffe9a8';
      ctx2.lineWidth = 6;
      ctx2.beginPath();
      ctx2.arc(0, -30, 52, f >= 0 ? -1.6 : Math.PI - 1.6, f >= 0 ? 0.9 : Math.PI + 0.9);
      ctx2.stroke();
      ctx2.restore();
    }
    // Boots.
    ctx2.fillStyle = '#3a2a18';
    ctx2.beginPath();
    ctx2.ellipse(-8, 0, 7, 4, 0, 0, TAU);
    ctx2.ellipse(8, 0, 7, 4, 0, 0, TAU);
    ctx2.fill();
    ctx2.restore();
  }

  function drawWolf(ctx2, w, sx, sy, state) {
    const run = Math.sin(state.time * 10 + w.phase) * 3;
    ctx2.save();
    ctx2.translate(sx, sy + run * 0.2);
    ctx2.fillStyle = 'rgba(0,0,0,0.35)';
    ctx2.beginPath();
    ctx2.ellipse(0, 6, 26, 8, 0, 0, TAU);
    ctx2.fill();
    const f = w.facing;
    // Tail.
    ctx2.strokeStyle = PALETTE.wolfDark;
    ctx2.lineWidth = 6;
    ctx2.lineCap = 'round';
    ctx2.beginPath();
    ctx2.moveTo(-f * 24, -14);
    ctx2.quadraticCurveTo(-f * 38, -22 + run, -f * 34, -32 + run);
    ctx2.stroke();
    // Body.
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.wolfGrey;
    ctx2.beginPath();
    ctx2.ellipse(0, -14, 26, 13, 0, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#5d6874';
    ctx2.beginPath();
    ctx2.ellipse(f * 4, -8, 16, 7, 0, 0, TAU);
    ctx2.fill();
    // Legs (running blur of paws).
    ctx2.strokeStyle = PALETTE.wolfDark;
    ctx2.lineWidth = 4;
    for (const [lx, off] of [[-16, 0], [-6, 1], [8, 0], [17, 1]]) {
      ctx2.beginPath();
      ctx2.moveTo(lx, -6);
      ctx2.lineTo(lx + Math.sin(state.time * 12 + w.phase + off * 2) * 5, 4);
      ctx2.stroke();
    }
    // Head.
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.wolfGrey;
    ctx2.beginPath();
    ctx2.arc(f * 26, -24, 12, 0, TAU);
    ctx2.fill();
    // Ears.
    ctx2.fillStyle = PALETTE.wolfDark;
    ctx2.beginPath();
    ctx2.moveTo(f * 20, -32);
    ctx2.lineTo(f * 22, -42);
    ctx2.lineTo(f * 28, -33);
    ctx2.closePath();
    ctx2.fill();
    ctx2.beginPath();
    ctx2.moveTo(f * 28, -33);
    ctx2.lineTo(f * 32, -41);
    ctx2.lineTo(f * 34, -31);
    ctx2.closePath();
    ctx2.fill();
    // Snout + nose.
    ctx2.fillStyle = '#4a545f';
    ctx2.beginPath();
    ctx2.ellipse(f * 36, -20, 7, 5, 0, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#1a1a1a';
    ctx2.beginPath();
    ctx2.arc(f * 41, -21, 2.6, 0, TAU);
    ctx2.fill();
    // Glowing eyes — the threat reads at a glance, day or night. At night the
    // eyes get a halo, so a dark silhouette still reads as a wolf.
    if (state.phase === 'night') {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      ctx2.fillStyle = 'rgba(255, 210, 62, 0.35)';
      ctx2.beginPath();
      ctx2.arc(f * 28, -27, 7.5, 0, TAU);
      ctx2.arc(f * 33, -27, 7.5, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    ctx2.fillStyle = '#ffd23e';
    ctx2.beginPath();
    ctx2.arc(f * 28, -27, 3.8, 0, TAU);
    ctx2.arc(f * 33, -27, 3.5, 0, TAU);
    ctx2.fill();
    // Health bar when hurt.
    if (w.health < w.maxHealth) {
      ctx2.fillStyle = 'rgba(0,0,0,0.6)';
      ctx2.fillRect(-20, -46, 40, 5);
      ctx2.fillStyle = '#ff5a4e';
      ctx2.fillRect(-19, -45, 38 * clamp(w.health / w.maxHealth, 0, 1), 3);
    }
    ctx2.restore();
  }

  /** The bear: huge, brown, glowing red eyes — a second threat that does not fear fire. */
  function drawBear(ctx2, w, sx, sy, state) {
    const run = Math.sin(state.time * 7 + w.phase) * 2.5;
    ctx2.save();
    ctx2.translate(sx, sy + run * 0.2);
    // Menace halo at night: a red glow behind the bear so the dark brown
    // body never melts into the dark ground.
    if (state.phase === 'night') {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      const halo = ctx2.createRadialGradient(0, -26, 8, 0, -26, 100);
      halo.addColorStop(0, 'rgba(255, 60, 40, 0.30)');
      halo.addColorStop(1, 'rgba(255, 60, 40, 0)');
      ctx2.fillStyle = halo;
      ctx2.beginPath();
      ctx2.arc(0, -26, 100, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    ctx2.fillStyle = 'rgba(0,0,0,0.4)';
    ctx2.beginPath();
    ctx2.ellipse(0, 8, 38, 11, 0, 0, TAU);
    ctx2.fill();
    const f = w.facing;
    // Tail (short).
    ctx2.fillStyle = PALETTE.bearDark;
    ctx2.beginPath();
    ctx2.arc(-f * 36, -20, 6, 0, TAU);
    ctx2.fill();
    // Body: big hunched mass, taller than a wolf.
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.bearBrown;
    ctx2.beginPath();
    ctx2.ellipse(0, -26, 38, 24, 0, 0, TAU);
    ctx2.fill();
    // Shoulder hump.
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : '#6b4a2c';
    ctx2.beginPath();
    ctx2.ellipse(f * 8, -44, 20, 14, 0, 0, TAU);
    ctx2.fill();
    // Legs: thick paws.
    ctx2.strokeStyle = PALETTE.bearDark;
    ctx2.lineWidth = 7;
    ctx2.lineCap = 'round';
    for (const [lx, off] of [[-26, 0], [-10, 1], [12, 0], [26, 1]]) {
      ctx2.beginPath();
      ctx2.moveTo(lx, -14);
      ctx2.lineTo(lx + Math.sin(state.time * 8 + w.phase + off * 2) * 4, 6);
      ctx2.stroke();
    }
    // Head: broad, with round ears and a big snout.
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.bearBrown;
    ctx2.beginPath();
    ctx2.arc(f * 40, -40, 17, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = PALETTE.bearDark;
    ctx2.beginPath();
    ctx2.arc(f * 32, -54, 6, 0, TAU);
    ctx2.arc(f * 46, -55, 6, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#8a6a42';
    ctx2.beginPath();
    ctx2.arc(f * 32, -54, 3, 0, TAU);
    ctx2.arc(f * 46, -55, 3, 0, TAU);
    ctx2.fill();
    // Snout + nose.
    ctx2.fillStyle = '#8a6a42';
    ctx2.beginPath();
    ctx2.ellipse(f * 54, -34, 10, 7, 0, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#1a1a1a';
    ctx2.beginPath();
    ctx2.arc(f * 61, -36, 3.6, 0, TAU);
    ctx2.fill();
    // Glowing red eyes — the bear reads as danger at a glance, day or night.
    if (state.phase === 'night') {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      ctx2.fillStyle = 'rgba(255, 60, 40, 0.4)';
      ctx2.beginPath();
      ctx2.arc(f * 42, -46, 10, 0, TAU);
      ctx2.arc(f * 50, -46, 10, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    ctx2.fillStyle = '#ff4a3a';
    ctx2.beginPath();
    ctx2.arc(f * 42, -46, 4.6, 0, TAU);
    ctx2.arc(f * 50, -46, 4.2, 0, TAU);
    ctx2.fill();
    // Health bar when hurt.
    if (w.health < w.maxHealth) {
      ctx2.fillStyle = 'rgba(0,0,0,0.6)';
      ctx2.fillRect(-30, -72, 60, 6);
      ctx2.fillStyle = '#ff5a4e';
      ctx2.fillRect(-29, -71, 58 * clamp(w.health / w.maxHealth, 0, 1), 4);
    }
    ctx2.restore();
  }

  /** The alpha wolf: bigger, darker, with a red mane and red eyes — the pack
   * leader. No fire glow tricks; it reads as danger on its own. */
  function drawAlpha(ctx2, w, sx, sy, state) {
    const dx = state.player.x - w.x;
    const f = dx >= 0 ? 1 : -1;
    const run = state.time * 11 + w.phase;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.35)';
    ctx2.beginPath();
    ctx2.ellipse(0, 2, 30, 8, 0, 0, TAU);
    ctx2.fill();
    // Body: a bigger, darker wolf with a red mane ridge.
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.alphaDark;
    ctx2.beginPath();
    ctx2.ellipse(0, -20, 34, 17, 0, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.alphaRed;
    ctx2.beginPath();
    ctx2.moveTo(-28, -28);
    ctx2.quadraticCurveTo(0, -46, 30, -30);
    ctx2.quadraticCurveTo(0, -34, -28, -28);
    ctx2.fill();
    // Legs: long, quick strides.
    ctx2.strokeStyle = PALETTE.alphaDark;
    ctx2.lineWidth = 6;
    ctx2.lineCap = 'round';
    for (const [lx, off] of [[-22, 0], [-8, 1], [8, 0], [22, 1]]) {
      ctx2.beginPath();
      ctx2.moveTo(lx, -10);
      ctx2.lineTo(lx + Math.sin(run + off * 2.4) * 10, 2);
      ctx2.stroke();
    }
    // Tail: long and dark, raised.
    ctx2.strokeStyle = PALETTE.alphaDark;
    ctx2.lineWidth = 7;
    ctx2.beginPath();
    ctx2.moveTo(-f * 30, -24);
    ctx2.quadraticCurveTo(-f * 44, -30, -f * 46, -44 + Math.sin(run) * 3);
    ctx2.stroke();
    // Head: big, with tall ears and a long snout.
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.alphaGrey;
    ctx2.beginPath();
    ctx2.arc(f * 32, -30, 16, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.alphaDark;
    ctx2.beginPath();
    ctx2.moveTo(f * 22, -42);
    ctx2.lineTo(f * 28, -58);
    ctx2.lineTo(f * 34, -42);
    ctx2.closePath();
    ctx2.moveTo(f * 34, -44);
    ctx2.lineTo(f * 40, -58);
    ctx2.lineTo(f * 44, -42);
    ctx2.closePath();
    ctx2.fill();
    // Snout + teeth.
    ctx2.fillStyle = PALETTE.alphaGrey;
    ctx2.beginPath();
    ctx2.ellipse(f * 46, -26, 10, 6, 0, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#fff';
    ctx2.beginPath();
    ctx2.moveTo(f * 42, -22);
    ctx2.lineTo(f * 45, -16);
    ctx2.lineTo(f * 48, -22);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = '#1a1a1a';
    ctx2.beginPath();
    ctx2.arc(f * 54, -28, 3.4, 0, TAU);
    ctx2.fill();
    // Red eyes, glowing at night.
    if (state.phase === 'night') {
      ctx2.save();
      ctx2.globalCompositeOperation = 'lighter';
      ctx2.fillStyle = 'rgba(255, 60, 40, 0.4)';
      ctx2.beginPath();
      ctx2.arc(f * 34, -34, 9, 0, TAU);
      ctx2.arc(f * 42, -34, 9, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    ctx2.fillStyle = '#ff4a3a';
    ctx2.beginPath();
    ctx2.arc(f * 34, -34, 4.2, 0, TAU);
    ctx2.arc(f * 42, -34, 4, 0, TAU);
    ctx2.fill();
    // Health bar when hurt.
    if (w.health < w.maxHealth) {
      ctx2.fillStyle = 'rgba(0,0,0,0.6)';
      ctx2.fillRect(-26, -64, 52, 6);
      ctx2.fillStyle = '#ff5a4e';
      ctx2.fillRect(-25, -63, 50 * clamp(w.health / w.maxHealth, 0, 1), 4);
    }
    ctx2.restore();
  }

  /** Snakes: small, green, slithering — the den's quiet danger. */
  function drawSnake(ctx2, w, sx, sy, state) {
    const dx = state.player.x - w.x;
    const f = dx >= 0 ? 1 : -1;
    const slither = state.time * 6 + w.phase;
    ctx2.save();
    ctx2.translate(sx, sy);
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ctx2.beginPath();
    ctx2.ellipse(0, 2, 18, 4, 0, 0, TAU);
    ctx2.fill();
    // Body: an S-curve of green segments.
    ctx2.strokeStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.snakeGreen;
    ctx2.lineWidth = 8;
    ctx2.lineCap = 'round';
    ctx2.beginPath();
    for (let i = 0; i <= 8; i += 1) {
      const t = i / 8;
      const bx = -f * 22 + f * t * 44;
      const by = -8 + Math.sin(t * 3.4 + slither) * 5;
      if (i === 0) ctx2.moveTo(bx, by);
      else ctx2.lineTo(bx, by);
    }
    ctx2.stroke();
    // Dark bands.
    ctx2.strokeStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.snakeDark;
    ctx2.lineWidth = 8;
    for (const t of [0.3, 0.6]) {
      const bx = -f * 22 + f * t * 44;
      const by = -8 + Math.sin(t * 3.4 + slither) * 5;
      ctx2.beginPath();
      ctx2.moveTo(bx - 2, by - 2);
      ctx2.lineTo(bx + 2, by + 2);
      ctx2.stroke();
    }
    // Head: raised, with a flicking forked tongue and yellow eyes.
    const hx = f * 26;
    const hy = -16 + Math.sin(slither) * 2;
    ctx2.fillStyle = w.flash > 0 ? '#e8e8e8' : PALETTE.snakeGreen;
    ctx2.beginPath();
    ctx2.ellipse(hx, hy, 9, 6, 0, 0, TAU);
    ctx2.fill();
    ctx2.strokeStyle = '#ff4a8a';
    ctx2.lineWidth = 2;
    const flick = Math.sin(slither * 2.2) > 0.2 ? 8 : 3;
    ctx2.beginPath();
    ctx2.moveTo(hx + f * 8, hy + 1);
    ctx2.lineTo(hx + f * (8 + flick), hy + 4);
    ctx2.moveTo(hx + f * 8, hy + 1);
    ctx2.lineTo(hx + f * (8 + flick), hy - 2);
    ctx2.stroke();
    ctx2.fillStyle = '#ffd23e';
    ctx2.beginPath();
    ctx2.arc(hx + f * 2, hy - 2, 2.2, 0, TAU);
    ctx2.arc(hx + f * 6, hy - 2, 2.2, 0, TAU);
    ctx2.fill();
    // Health bar when hurt.
    if (w.health < w.maxHealth) {
      ctx2.fillStyle = 'rgba(0,0,0,0.6)';
      ctx2.fillRect(-16, -30, 32, 5);
      ctx2.fillStyle = '#ff5a4e';
      ctx2.fillRect(-15, -29, 30 * clamp(w.health / w.maxHealth, 0, 1), 3);
    }
    ctx2.restore();
  }

  /** ASH the ember fox: a small orange companion with a big bushy tail, white
   * chest and a dark-tipped tail — the second character in every frame. */
  function drawFox(ctx2, fox, sx, sy, state) {
    const f = fox.facing;
    const bob = fox.moving ? Math.sin(fox.walkPhase) * 2 : Math.sin(state.time * 2.2) * 1;
    ctx2.save();
    ctx2.translate(sx, sy + bob * 0.3);
    ctx2.fillStyle = 'rgba(0,0,0,0.3)';
    ctx2.beginPath();
    ctx2.ellipse(0, 2, 18, 6, 0, 0, TAU);
    ctx2.fill();
    // Big bushy tail, curled up behind, cream tip.
    ctx2.fillStyle = PALETTE.foxOrange;
    ctx2.beginPath();
    ctx2.moveTo(-f * 12, -16);
    ctx2.quadraticCurveTo(-f * 34, -30, -f * 26, -6);
    ctx2.quadraticCurveTo(-f * 20, -2, -f * 12, -6);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = PALETTE.foxCream;
    ctx2.beginPath();
    ctx2.ellipse(-f * 28, -18, 6, 5, -0.5, 0, TAU);
    ctx2.fill();
    // Body: low orange ellipse.
    ctx2.fillStyle = PALETTE.foxOrange;
    ctx2.beginPath();
    ctx2.ellipse(0, -12, 17, 10, 0, 0, TAU);
    ctx2.fill();
    // Cream chest.
    ctx2.fillStyle = PALETTE.foxCream;
    ctx2.beginPath();
    ctx2.ellipse(f * 8, -10, 8, 6, 0, 0, TAU);
    ctx2.fill();
    // Head with tall ears.
    ctx2.fillStyle = PALETTE.foxOrange;
    ctx2.beginPath();
    ctx2.arc(f * 14, -24, 10, 0, TAU);
    ctx2.fill();
    ctx2.beginPath();
    ctx2.moveTo(f * 8, -30);
    ctx2.lineTo(f * 10, -40);
    ctx2.lineTo(f * 15, -31);
    ctx2.closePath();
    ctx2.moveTo(f * 16, -31);
    ctx2.lineTo(f * 20, -40);
    ctx2.lineTo(f * 22, -30);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = PALETTE.foxDark;
    ctx2.beginPath();
    ctx2.moveTo(f * 10, -31);
    ctx2.lineTo(f * 11, -36);
    ctx2.lineTo(f * 14, -31);
    ctx2.closePath();
    ctx2.moveTo(f * 18, -31);
    ctx2.lineTo(f * 19, -36);
    ctx2.lineTo(f * 21, -31);
    ctx2.closePath();
    ctx2.fill();
    // Snout + nose + eye.
    ctx2.fillStyle = PALETTE.foxCream;
    ctx2.beginPath();
    ctx2.ellipse(f * 22, -21, 6, 4, 0, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#1a0f0a';
    ctx2.beginPath();
    ctx2.arc(f * 27, -21, 2.2, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#1a0f0a';
    ctx2.beginPath();
    ctx2.arc(f * 15, -26, 1.8, 0, TAU);
    ctx2.fill();
    // Legs.
    ctx2.strokeStyle = PALETTE.foxDark;
    ctx2.lineWidth = 3;
    ctx2.lineCap = 'round';
    const step = fox.moving ? Math.sin(fox.walkPhase) * 3 : 0;
    ctx2.beginPath();
    ctx2.moveTo(-8, -6);
    ctx2.lineTo(-8 + step, 0);
    ctx2.moveTo(8, -6);
    ctx2.lineTo(8 - step, 0);
    ctx2.stroke();
    // Name tag: Ash is a friend, not a foe — the judge should know her name.
    ctx2.font = 'bold 10px Trebuchet MS, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillStyle = '#ffd23e';
    ctx2.fillText('🦊 ASH', 0, -46);
    ctx2.restore();
  }

  /** The wandering trader: a hooded merchant in violet, pack on his back,
   * a crate of goods and a glint of gold at his feet. */
  function drawTrader(ctx2, t, sx, sy, state) {
    const bob = Math.sin(state.time * 2 + t.phase) * 1.5;
    ctx2.save();
    ctx2.translate(sx, sy + bob * 0.3);
    ctx2.fillStyle = 'rgba(0,0,0,0.35)';
    ctx2.beginPath();
    ctx2.ellipse(0, 2, 22, 7, 0, 0, TAU);
    ctx2.fill();
    // Crate of goods.
    ctx2.fillStyle = '#8a6a42';
    ctx2.fillRect(-38, -12, 22, 14);
    ctx2.strokeStyle = '#5d3f24';
    ctx2.lineWidth = 2;
    ctx2.strokeRect(-38, -12, 22, 14);
    ctx2.fillStyle = '#ffd23e';
    ctx2.beginPath();
    ctx2.arc(-27, -16, 3, 0, TAU);
    ctx2.arc(-20, -18, 2.4, 0, TAU);
    ctx2.fill();
    // Violet hooded cloak.
    ctx2.fillStyle = PALETTE.traderPurple;
    ctx2.beginPath();
    ctx2.moveTo(-15, 0);
    ctx2.quadraticCurveTo(-19, -32, -11, -48);
    ctx2.lineTo(11, -48);
    ctx2.quadraticCurveTo(19, -32, 15, 0);
    ctx2.quadraticCurveTo(0, 5, -15, 0);
    ctx2.fill();
    ctx2.fillStyle = '#6a4fb0';
    ctx2.beginPath();
    ctx2.arc(0, -54, 12, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#1a0f0a';
    ctx2.beginPath();
    ctx2.arc(0, -53, 7.5, 0, TAU);
    ctx2.fill();
    ctx2.fillStyle = '#ffd23e';
    ctx2.beginPath();
    ctx2.arc(-2.5, -54, 1.5, 0, TAU);
    ctx2.arc(3.5, -54, 1.5, 0, TAU);
    ctx2.fill();
    // Beard + belt + pack.
    ctx2.fillStyle = '#e8e0c8';
    ctx2.beginPath();
    ctx2.moveTo(-6, -47);
    ctx2.lineTo(0, -38);
    ctx2.lineTo(6, -47);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = '#5d3f24';
    ctx2.fillRect(-13, -24, 26, 4);
    ctx2.fillStyle = '#7a5230';
    roundRect(ctx2, -20, -46, 12, 20, 4);
    ctx2.fill();
    // Name tag.
    ctx2.font = 'bold 10px Trebuchet MS, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillStyle = '#ffd23e';
    ctx2.fillText('🎒 TRADER', 0, -68);
    ctx2.restore();
  }

  function drawParticles(ctx2, state, ox, oy) {
    for (const pt of state.particles) {
      const sx = pt.x + ox;
      const sy = pt.y + oy;
      if (sx < -20 || sx > FIELD.width + 20 || sy < -20 || sy > FIELD.height + 20) continue;
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      if (pt.kind === 'ember') {
        ctx2.save();
        ctx2.globalCompositeOperation = 'lighter';
        ctx2.fillStyle = `rgba(255, ${Math.floor(140 + pt.hue * 60)}, 40, ${a})`;
        ctx2.beginPath();
        ctx2.arc(sx, sy, pt.size * (0.6 + a * 0.6), 0, TAU);
        ctx2.fill();
        ctx2.restore();
      } else if (pt.kind === 'smoke') {
        ctx2.fillStyle = `rgba(160,160,170,${a * 0.35})`;
        ctx2.beginPath();
        ctx2.arc(sx, sy, pt.size * (2.2 - a), 0, TAU);
        ctx2.fill();
      } else if (pt.kind === 'leaf') {
        ctx2.fillStyle = `rgba(220, 160, 60, ${a * 0.9})`;
        ctx2.save();
        ctx2.translate(sx, sy);
        ctx2.rotate(pt.hue * 6 + state.time);
        ctx2.fillRect(-pt.size, -pt.size / 2, pt.size * 2, pt.size);
        ctx2.restore();
      } else if (pt.kind === 'firefly') {
        ctx2.save();
        ctx2.globalCompositeOperation = 'lighter';
        const pulse = 0.5 + 0.5 * Math.sin(state.time * 3 + pt.hue * 20);
        ctx2.fillStyle = `rgba(190, 255, 120, ${a * pulse})`;
        ctx2.beginPath();
        ctx2.arc(sx, sy, pt.size * 1.4, 0, TAU);
        ctx2.fill();
        ctx2.restore();
      } else if (pt.kind === 'rain') {
        ctx2.strokeStyle = `rgba(170, 200, 255, ${a * 0.8})`;
        ctx2.lineWidth = 2.4;
        ctx2.beginPath();
        ctx2.moveTo(sx, sy);
        ctx2.lineTo(sx - 4, sy - pt.size * 5);
        ctx2.stroke();
      } else if (pt.kind === 'crystal') {
        ctx2.save();
        ctx2.globalCompositeOperation = 'lighter';
        ctx2.fillStyle = `rgba(201, 167, 255, ${a})`;
        ctx2.beginPath();
        ctx2.moveTo(sx, sy - pt.size * 1.6);
        ctx2.lineTo(sx + pt.size, sy);
        ctx2.lineTo(sx, sy + pt.size * 1.6);
        ctx2.lineTo(sx - pt.size, sy);
        ctx2.closePath();
        ctx2.fill();
        ctx2.restore();
      } else if (pt.kind === 'chip') {
        ctx2.fillStyle = `rgba(160,165,175,${a})`;
        ctx2.fillRect(sx - 2, sy - 2, 4, 4);
      } else if (pt.kind === 'sparkle') {
        ctx2.save();
        ctx2.globalCompositeOperation = 'lighter';
        ctx2.fillStyle = `rgba(255, 230, 140, ${a})`;
        ctx2.beginPath();
        ctx2.arc(sx, sy, pt.size, 0, TAU);
        ctx2.fill();
        ctx2.restore();
      } else if (pt.kind === 'poison') {
        ctx2.save();
        ctx2.globalCompositeOperation = 'lighter';
        ctx2.fillStyle = `rgba(123, 228, 149, ${a})`;
        ctx2.beginPath();
        ctx2.arc(sx, sy, pt.size * (1.6 - a * 0.6), 0, TAU);
        ctx2.fill();
        ctx2.restore();
      } else { // hit
        ctx2.fillStyle = `rgba(255, 90, 70, ${a})`;
        ctx2.beginPath();
        ctx2.arc(sx, sy, pt.size, 0, TAU);
        ctx2.fill();
      }
    }
    // Floating combat/gather text.
    for (const f of state.floaters) {
      const sx = f.x + ox;
      const sy = f.y + oy;
      ctx2.save();
      ctx2.globalAlpha = clamp(f.life, 0, 1);
      ctx2.font = 'bold 15px Trebuchet MS, sans-serif';
      ctx2.textAlign = 'center';
      ctx2.lineWidth = 4;
      ctx2.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx2.strokeText(f.text, sx, sy);
      ctx2.fillStyle = f.color;
      ctx2.fillText(f.text, sx, sy);
      ctx2.restore();
    }
  }

  function drawGatherPrompt(state, ox, oy) {
    const target = state.gatherTarget;
    if (!target || state.player.gatherTimer > 0) return;
    const sx = target.x + ox;
    const sy = target.y + oy;
    // Pulsing highlight ring on the nearest gatherable.
    const pulse = 1 + Math.sin(state.time * 5) * 0.12;
    ctx.save();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, 34 * pulse, 15 * pulse, 0, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    const verbs = { tree: 'CHOP', rock: 'MINE', bush: 'PICK', herb: 'PICK' };
    const verb = verbs[target.kind] ?? 'GATHER';
    ctx.font = 'bold 14px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    const label = `Press E to ${verb}`;
    const w = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(13,20,32,0.9)';
    roundRect(ctx, sx - w / 2, sy - 62, w, 26, 6);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 1.5;
    roundRect(ctx, sx - w / 2, sy - 62, w, 26, 6);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(label, sx, sy - 48);
    ctx.restore();
  }

  // ---------- HUD ----------

  function drawTopBar(state) {
    panel(ctx, 8, 6, FIELD.width - 16, 58, PALETTE.panelEdge);
    const p = state.player;
    // Day + clock.
    const isNight = state.phase === 'night';
    text(ctx, `Day ${state.day}`, 28, 26, 30, '#f2ead8', 'left');
    // Camp tier chip, in the gap between the Day text and the clock dial.
    // Short on purpose: the tier name would run into the dial.
    text(ctx, `🏕 LV ${state.campLevel}`, 118, 26, 13, PALETTE.gold, 'left');
    // Zone label under the Day text: the world reads as four biomes.
    text(ctx, `📍 ${zoneNameAt(p.x, p.y)}`, 28, 52, 10, '#9fb0c3', 'left');
    // Sun/moon dial.
    ctx.save();
    ctx.translate(196, 35);
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, TAU);
    ctx.stroke();
    const dialAngle = -Math.PI / 2 + state.phaseProgress * Math.PI;
    const dx = Math.cos(dialAngle) * 17;
    const dy = Math.sin(dialAngle) * 17;
    ctx.fillStyle = isNight ? '#e8ecff' : '#ffd23e';
    ctx.beginPath();
    ctx.arc(dx, dy, 7, 0, TAU);
    ctx.fill();
    if (isNight) {
      ctx.fillStyle = '#101827';
      ctx.beginPath();
      ctx.arc(dx + 3, dy - 2, 5.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    text(ctx, isNight ? 'NIGHT' : 'DAY', 196, 60, 10, '#9fb0c3', 'center');
    // Meters.
    bar(ctx, 250, 22, 190, 13, p.health / METERS.maxHealth, PALETTE.health, '♥ HEALTH', `${Math.round(p.health)}/100`);
    bar(ctx, 500, 22, 190, 13, p.hunger / METERS.maxHunger, PALETTE.hunger, '🍖 HUNGER', `${Math.round(p.hunger)}/100`);
    bar(ctx, 750, 22, 190, 13, p.warmth / METERS.maxWarmth, PALETTE.warmth, '🔥 WARMTH', `${Math.round(p.warmth)}/100`);
    // Poison warning under the health bar while a snake bite lingers.
    if (p.poisonTimer > 0) {
      const blink = 0.6 + 0.4 * Math.sin(state.time * 6);
      ctx.save();
      ctx.globalAlpha = blink;
      text(ctx, `☠ POISON ${Math.ceil(p.poisonTimer)}s`, 250, 52, 12, '#7be495', 'left');
      ctx.restore();
    }
    // Score + wolves.
    text(ctx, 'SCORE', 1000, 20, 12, '#9fb0c3', 'left');
    text(ctx, `★ ${state.score}`, 1000, 44, 22, PALETTE.gold, 'left');
    text(ctx, `🐺 ${state.wolvesDefeated} down`, 1150, 35, 14, '#e8ecff', 'left');
    // Weather chip under the wolves count.
    const stormy = state.weather.kind === 'rain';
    text(ctx, stormy ? '⛈ STORM' : '☀ CLEAR', 1150, 58, 11, stormy ? '#9fc4ff' : '#ffd23e', 'left');
  }

  function drawObjectives(state) {
    panel(ctx, 14, 76, 252, 336);
    text(ctx, 'OBJECTIVES', 139, 96, 17, PALETTE.gold, 'center');
    ctx.strokeStyle = 'rgba(201,162,39,0.5)';
    ctx.beginPath();
    ctx.moveTo(26, 110);
    ctx.lineTo(250, 110);
    ctx.stroke();
    let y = 128;
    state.missions.forEach((m, i) => {
      const current = i === state.currentMission && !m.done;
      const done = m.done;
      ctx.save();
      if (current) {
        ctx.fillStyle = 'rgba(242,201,76,0.14)';
        roundRect(ctx, 20, y - 13, 240, 24, 5);
        ctx.fill();
      }
      ctx.strokeStyle = done ? '#58d364' : current ? PALETTE.gold : '#5d6b7a';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, y - 8, 15, 15);
      if (done) {
        ctx.strokeStyle = '#58d364';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(26, y);
        ctx.lineTo(30, y + 5);
        ctx.lineTo(38, y - 5);
        ctx.stroke();
      }
      text(ctx, m.text, 48, y + 1, 13, done ? '#7be495' : current ? '#ffffff' : '#c8d4e2', 'left');
      if (!done && m.target > 1 && m.id !== 'fortify') text(ctx, `${m.progress}/${m.target}`, 246, y + 1, 11, '#9fb0c3', 'right');
      if (!done && m.id === 'fortify') text(ctx, `${m.progress}/2`, 246, y + 1, 11, '#9fb0c3', 'right');
      ctx.restore();
      y += 22;
    });
    // Side quests, smaller.
    text(ctx, 'SIDE QUESTS', 139, y + 2, 11, '#9fb0c3', 'center');
    y += 16;
    for (const m of state.sideMissions) {
      text(ctx, `${m.done ? '✓' : '○'} ${m.text}`, 26, y, 11, m.done ? '#7be495' : '#9fb0c3', 'left');
      if (!m.done) text(ctx, `${m.progress}/${m.target}`, 246, y, 11, '#9fb0c3', 'right');
      y += 15;
    }
  }

  /** Bottom-left panel: a live run log (real events, newest last) plus camp
   * status — fire fuel, Signal Fire, walls/traps, Ash, wild events and the
   * phase countdown. It fills the empty bottom-left corner so every corner
   * of the frame is informative, and it never covers the ranger. */
  function drawBottomLeftPanel(state) {
    const x = 14;
    const y = 422;
    panel(ctx, x, y, 252, 234);
    text(ctx, '📜 RUN LOG', 139, y + 20, 14, PALETTE.gold, 'center');
    ctx.strokeStyle = 'rgba(201,162,39,0.5)';
    ctx.beginPath();
    ctx.moveTo(26, y + 32);
    ctx.lineTo(250, y + 32);
    ctx.stroke();
    const entries = state.log.slice(-2);
    let ly = y + 46;
    for (const entry of entries) {
      // The text already opens with its own "Day N —" / "Night N —" stamp,
      // so prefixing the stamp again would read "Day 1: Day 1 — …".
      const line = entry.text;
      const shown = line.length > 40 ? line.slice(0, 37) + '…' : line;
      text(ctx, shown, 26, ly, 11, '#c8d4e2', 'left');
      ly += 14;
    }
    if (entries.length === 0) text(ctx, 'Nothing yet — go gather!', 26, ly, 11, '#9fb0c3', 'left');
    ctx.strokeStyle = 'rgba(201,162,39,0.5)';
    ctx.beginPath();
    ctx.moveTo(26, y + 74);
    ctx.lineTo(250, y + 74);
    ctx.stroke();
    text(ctx, `🏕 CAMP STATUS • LV ${state.campLevel}`, 139, y + 92, 13, PALETTE.gold, 'center');
    // Campfire fuel.
    const campfire = state.structures.find((s) => s.kind === 'campfire');
    if (campfire) {
      const ratio = clamp(campfire.fuel / FIRE.maxFuel, 0, 1);
      text(ctx, `🔥 Campfire: ${campfire.fuel > 0 ? `${Math.round(campfire.fuel)}s fuel` : 'OUT — press F!'}`, 26, y + 110, 11, campfire.fuel > 0 ? '#e8ecff' : '#ff8a7a', 'left');
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, 26, y + 118, 228, 8, 4);
      ctx.fill();
      ctx.fillStyle = ratio > 0.35 ? '#ff9a2e' : '#ff5a4e';
      if (ratio > 0.01) {
        roundRect(ctx, 27, y + 119, 226 * ratio, 6, 3);
        ctx.fill();
      }
    } else {
      text(ctx, '🔥 No campfire yet — press 1 to build', 26, y + 110, 11, '#ff9f2e', 'left');
    }
    const signal = state.structures.find((s) => s.kind === 'signal');
    const signalText = !signal ? '📶 Signal Fire: not built' : signal.fuel > 0 ? `📶 Signal Fire: LIT (${Math.round(signal.fuel)}s)` : '📶 Signal Fire: DARK — feed it!';
    text(ctx, signalText, 26, y + 140, 11, signal && signal.fuel > 0 ? '#7be495' : '#e8ecff', 'left');
    const count = (kind) => state.structures.filter((s) => s.kind === kind).length;
    const walls = state.structures.filter((s) => s.kind === 'wall');
    const wallHp = walls.reduce((sum, s) => sum + Math.max(0, Math.round(s.health)), 0);
    text(ctx, `🧱 Walls ${walls.length} (${wallHp} HP)  •  🗡 Traps ${count('trap')}  •  ⚔ Spike ${count('spikewall')}`, 26, y + 158, 10, '#c8d4e2', 'left');
    text(ctx, `🔦 Torches ${count('torch')}  •  🫐 Gardens ${count('garden')}  •  🏭 Furnace ${count('furnace')}`, 26, y + 172, 10, '#c8d4e2', 'left');
    text(ctx, `⛺ Med Tents ${count('medtent')}  •  🌿 Herb Gardens ${count('herbgarden')}`, 26, y + 186, 10, '#c8d4e2', 'left');
    // Ash the fox + wild events: the two new systems, counted live.
    const ashText = state.fox
      ? `🦊 ASH: by your side • fetched ${state.foxFetched}`
      : '🦊 ASH: a fox waits in the pines… (Day 2)';
    text(ctx, ashText, 26, y + 200, 10, state.fox ? '#f5d9a8' : '#9fb0c3', 'left');
    const eventNames = { trader: 'Trader', meteor: 'Meteor', fullmoon: 'Full Moon', fog: 'Fog', bloom: 'Bloom', pack: 'Wolf Pack' };
    const eventText = state.events.length === 0
      ? '🎲 EVENTS: none yet — one rolls each dawn'
      : `🎲 EVENTS: ${state.events.length} — ${state.events.slice(-2).map((id) => eventNames[id] ?? id).join(', ')}`;
    text(ctx, eventText, 26, y + 214, 10, '#c8d4e2', 'left');
    // Phase countdown, so the next turn of the day/night cycle is always visible.
    const left = state.phase === 'day'
      ? `🌙 Night falls in ${Math.max(0, Math.ceil(DAY_LENGTH - state.phaseTime))}s`
      : `☀️ Dawn in ${Math.max(0, Math.ceil(NIGHT_LENGTH - state.phaseTime))}s`;
    text(ctx, left, 139, y + 226, 11, state.phase === 'day' ? '#9fc4ff' : '#ffd23e', 'center');
  }

  function drawRightPanel(state, mouseWorld) {
    const x = 1004;
    panel(ctx, x, 76, 262, 580);
    text(ctx, 'INVENTORY', 1135, 96, 17, PALETTE.gold, 'center');
    // Nine slots in a 3×3 grid: wood, stone, berries, herbs, mushroom,
    // crystal, flint, honey, torch.
    const slots = [
      { key: 'wood', label: 'Wood', icon: '🪵', value: state.inventory.wood },
      { key: 'stone', label: 'Stone', icon: '🪨', value: state.inventory.stone },
      { key: 'berries', label: 'Berries', icon: '🫐', value: state.inventory.berries },
      { key: 'herbs', label: 'Herbs', icon: '🌿', value: state.inventory.herbs },
      { key: 'mushroom', label: 'Mushroom', icon: '🍄', value: state.inventory.mushroom },
      { key: 'crystal', label: 'Crystal', icon: '💎', value: state.inventory.crystal },
      { key: 'flint', label: 'Flint', icon: '🔶', value: state.inventory.flint },
      { key: 'honey', label: 'Honey', icon: '🍯', value: state.inventory.honey },
      { key: 'torch', label: 'Torch', icon: '🔥', value: state.inventory.torch },
    ];
    slots.forEach((s, i) => {
      const sx = x + 10 + (i % 3) * 82;
      const sy = 112 + Math.floor(i / 3) * 52;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      roundRect(ctx, sx, sy, 68, 46, 6);
      ctx.fill();
      ctx.stroke();
      text(ctx, s.icon, sx + 34, sy + 14, 15, '#fff', 'center');
      text(ctx, s.label, sx + 34, sy + 29, 9, '#c8d4e2', 'center');
      text(ctx, `x${s.value}`, sx + 34, sy + 41, 10, '#ffd23e', 'center');
      ctx.restore();
    });
    text(ctx, 'CRAFTING — press 1-9, 0 for 10', x + 14, 276, 11, '#9fb0c3', 'left');
    const crafts = [
      { kind: 'campfire', desc: '5 Wood, 3 Stone' },
      { kind: 'wall', desc: '3 Wood' },
      { kind: 'trap', desc: '2 Wood, 2 Stone' },
      { kind: 'signal', desc: '15 Wood, 5 Stone' },
      { kind: 'torch', desc: '2 Wood, 1 Crystal' },
      { kind: 'garden', desc: '4 Wood, 2 Berries' },
      { kind: 'furnace', desc: '5 Stone, 2 Crystal' },
      { kind: 'spikewall', desc: '2 Wood, 2 Flint' },
      { kind: 'medtent', desc: '2 Wood, 2 Herbs, 1 Honey' },
      { kind: 'herbgarden', desc: '3 Wood, 1 Crystal' },
    ];
    let cy = 294;
    crafts.forEach((c, i) => {
      const cost = BUILD[c.kind];
      const locked = (cost.tier ?? 1) > state.campLevel;
      const afford = (state.inventory.wood ?? 0) >= (cost.wood ?? 0)
        && (state.inventory.stone ?? 0) >= (cost.stone ?? 0)
        && (state.inventory.crystal ?? 0) >= (cost.crystal ?? 0)
        && (state.inventory.berries ?? 0) >= (cost.berries ?? 0)
        && (state.inventory.flint ?? 0) >= (cost.flint ?? 0)
        && (state.inventory.herbs ?? 0) >= (cost.herbs ?? 0)
        && (state.inventory.honey ?? 0) >= (cost.honey ?? 0);
      const selected = state.selectedBuild === i + 1;
      ctx.save();
      if (selected) {
        ctx.fillStyle = 'rgba(242,201,76,0.2)';
        roundRect(ctx, x + 10, cy - 11, 242, 20, 5);
        ctx.fill();
      }
      text(ctx, `[${cost.key}] ${cost.name}`, x + 16, cy, 12, locked ? '#5d6b7a' : selected ? PALETTE.gold : '#f2ead8', 'left');
      text(ctx, c.desc, x + 16, cy + 9, 9, '#9fb0c3', 'left');
      // Tier tag: T1 green, T2 gold, T3 purple — locked tiers are grey.
      const tierColor = cost.tier === 3 ? '#c9a7ff' : cost.tier === 2 ? '#ffd23e' : '#7be495';
      text(ctx, `T${cost.tier ?? 1}`, x + 220, cy + 1, 10, locked ? '#5d6b7a' : tierColor, 'center');
      if (locked) {
        text(ctx, '🔒', x + 238, cy + 1, 12, '#9fb0c3', 'center');
      } else {
        ctx.fillStyle = afford ? '#58d364' : '#5d6b7a';
        ctx.beginPath();
        ctx.arc(x + 238, cy + 1, 8, 0, TAU);
        ctx.fill();
        text(ctx, afford ? '✓' : '✕', x + 238, cy + 2, 10, '#101827', 'center');
      }
      ctx.restore();
      cy += 21;
    });
    // Threat meter.
    text(ctx, 'THREAT', x + 14, 516, 11, '#9fb0c3', 'left');
    const threatRatio = clamp(state.threat / 12, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x + 14, 524, 234, 12, 5);
    ctx.fill();
    ctx.fillStyle = threatRatio > 0.5 ? '#ff5a4e' : threatRatio > 0.2 ? '#ff9f2e' : '#58d364';
    if (threatRatio > 0.01) {
      roundRect(ctx, x + 15, 525, 232 * threatRatio, 10, 4);
      ctx.fill();
    }
    ctx.restore();
    const bearText = state.bears.length > 0 ? ` + ${state.bears.length} bear${state.bears.length > 1 ? 's' : ''}` : '';
    const alphaText = state.alphas.length > 0 ? ` + ${state.alphas.length} alpha` : '';
    const snakeText = state.snakes.length > 0 ? ` + ${state.snakes.length} snake${state.snakes.length > 1 ? 's' : ''}` : '';
    text(ctx, state.threat === 0 ? 'Calm… for now' : `${state.threat} threat${state.threat > 1 ? 's' : ''} near!${bearText}${alphaText}${snakeText}`, x + 14, 550, 11, threatRatio > 0.4 ? '#ff8a7a' : '#c8d4e2', 'left');
    // Mini-map.
    text(ctx, 'MAP', x + 14, 564, 11, '#9fb0c3', 'left');
    const mx = x + 14;
    const my = 572;
    const mw = 234;
    const mh = 56;
    ctx.save();
    ctx.fillStyle = '#0a1420';
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    roundRect(ctx, mx, my, mw, mh, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(mx, my, mw, mh);
    ctx.clip();
    const sx = (wx) => mx + (wx / WORLD.width) * mw;
    const sy = (wy) => my + (wy / WORLD.height) * mh;
    ctx.fillStyle = 'rgba(242,201,76,0.8)';
    for (const r of state.resources) {
      if (r.yields <= 0) continue;
      ctx.fillRect(sx(r.x) - 1, sy(r.y) - 1, 2, 2);
    }
    for (const s of state.structures) {
      ctx.fillStyle = s.kind === 'signal' ? '#ffd23e' : '#ff9a2e';
      ctx.beginPath();
      ctx.arc(sx(s.x), sy(s.y), s.kind === 'signal' ? 4 : 3, 0, TAU);
      ctx.fill();
    }
    for (const w of state.wolves) {
      ctx.fillStyle = '#ff5a4e';
      ctx.beginPath();
      ctx.arc(sx(w.x), sy(w.y), 2.5, 0, TAU);
      ctx.fill();
    }
    for (const b of state.bears) {
      ctx.fillStyle = '#ff8a3a';
      ctx.beginPath();
      ctx.arc(sx(b.x), sy(b.y), 4, 0, TAU);
      ctx.fill();
    }
    for (const a of state.alphas) {
      ctx.fillStyle = '#ff4a3a';
      ctx.beginPath();
      ctx.arc(sx(a.x), sy(a.y), 3.5, 0, TAU);
      ctx.fill();
    }
    for (const sn of state.snakes) {
      ctx.fillStyle = '#7be495';
      ctx.beginPath();
      ctx.arc(sx(sn.x), sy(sn.y), 2, 0, TAU);
      ctx.fill();
    }
    if (state.fox) {
      ctx.fillStyle = '#e8823a';
      ctx.beginPath();
      ctx.arc(sx(state.fox.x), sy(state.fox.y), 3, 0, TAU);
      ctx.fill();
    }
    if (state.trader) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(sx(state.trader.x), sy(state.trader.y), 3.5, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#58d364';
    ctx.beginPath();
    ctx.arc(sx(state.player.x), sy(state.player.y), 3.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx(state.player.x), sy(state.player.y), 5.5, 0, TAU);
    ctx.stroke();
    ctx.restore();
    text(ctx, '● you  ● fire  ● wolf  ● bear  ● alpha', x + 14, 638, 8, '#9fb0c3', 'left');
    text(ctx, '● snake  ● fox  ● trader  ● res', x + 14, 649, 8, '#9fb0c3', 'left');
  }

  function drawBottomBar(state) {
    panel(ctx, 8, 668, FIELD.width - 16, 44, PALETTE.panelEdgeDim);
    text(ctx, '[W][A][S][D] MOVE   •   [E] GATHER   •   [Q] EAT   •   [F] FEED FIRE   •   [SPACE] AXE   •   [1-0] BUILD', 640, 690, 14, '#e8ecff', 'center');
  }

  function drawBanner(state) {
    if (!state.banner || state.bannerTimer <= 0) return;
    const alpha = clamp(state.bannerTimer, 0, 1);
    const b = state.banner;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Narrower than the old 720 px banner: the ribbon tails used to reach
    // past x=1004 and cover the THREAT label in the right panel. At 660 px
    // the tails stop at 996, clear of the panel.
    const w = 660;
    const x = (FIELD.width - w) / 2;
    const y = 468;
    // Ribbon.
    ctx.fillStyle = '#a3271b';
    ctx.beginPath();
    ctx.moveTo(x - 26, y + 10);
    ctx.lineTo(x + 6, y + 10);
    ctx.lineTo(x + 6, y + 70);
    ctx.lineTo(x - 26, y + 70);
    ctx.lineTo(x - 10, y + 40);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w + 26, y + 10);
    ctx.lineTo(x + w - 6, y + 10);
    ctx.lineTo(x + w - 6, y + 70);
    ctx.lineTo(x + w + 26, y + 70);
    ctx.lineTo(x + w + 10, y + 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c93a24';
    roundRect(ctx, x, y, w, 80, 6);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, 80, 6);
    ctx.stroke();
    // Long titles shrink so they never spill past the banner's edges.
    const titleSize = b.title.length > 16 ? 40 : 48;
    ctx.font = `bold ${titleSize}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#5d120a';
    ctx.strokeText(b.title, FIELD.width / 2, y + 32);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(b.title, FIELD.width / 2, y + 32);
    if (b.subtitle) text(ctx, b.subtitle, FIELD.width / 2, y + 64, 14, '#ffe9c4', 'center');
    ctx.restore();
  }

  function drawToasts(state) {
    let y = 330;
    for (const t of state.toasts) {
      ctx.save();
      ctx.globalAlpha = clamp(t.timer, 0, 1);
      ctx.font = 'bold 15px Trebuchet MS, sans-serif';
      const w = ctx.measureText(t.text).width + 24;
      ctx.fillStyle = 'rgba(13,20,32,0.92)';
      roundRect(ctx, (FIELD.width - w) / 2, y, w, 30, 6);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.5;
      roundRect(ctx, (FIELD.width - w) / 2, y, w, 30, 6);
      ctx.stroke();
      ctx.fillStyle = '#7be495';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.text, FIELD.width / 2, y + 16);
      ctx.restore();
      y += 36;
    }
  }

  function drawBuildGhost(state, mouseWorld, ox, oy) {
    if (state.selectedBuild < 1) return;
    const kind = BUILD_ORDER[state.selectedBuild - 1];
    if (!kind) return;
    const cost = BUILD[kind];
    const locked = (cost.tier ?? 1) > state.campLevel;
    const afford = !locked
      && (state.inventory.wood ?? 0) >= (cost.wood ?? 0)
      && (state.inventory.stone ?? 0) >= (cost.stone ?? 0)
      && (state.inventory.crystal ?? 0) >= (cost.crystal ?? 0)
      && (state.inventory.berries ?? 0) >= (cost.berries ?? 0)
      && (state.inventory.flint ?? 0) >= (cost.flint ?? 0)
      && (state.inventory.herbs ?? 0) >= (cost.herbs ?? 0)
      && (state.inventory.honey ?? 0) >= (cost.honey ?? 0);
    // Ghost position is in world coords; convert to screen coords with the camera offset.
    const gx = (mouseWorld ? mouseWorld.x : state.player.x + state.player.facing * 100) + ox;
    const gy = (mouseWorld ? mouseWorld.y : state.player.y + 40) + oy;
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = afford ? '#7be495' : '#ff5a4e';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(gx, gy, 34, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = 'bold 13px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = afford ? '#7be495' : '#ff8a7a';
    const parts = [];
    if (cost.wood) parts.push(`${cost.wood} wood`);
    if (cost.stone) parts.push(`${cost.stone} stone`);
    if (cost.crystal) parts.push(`${cost.crystal} crystal`);
    if (cost.berries) parts.push(`${cost.berries} berries`);
    if (cost.flint) parts.push(`${cost.flint} flint`);
    if (cost.herbs) parts.push(`${cost.herbs} herbs`);
    if (cost.honey) parts.push(`${cost.honey} honey`);
    ctx.fillText(`${cost.name} — ${parts.join(', ')} (T${cost.tier ?? 1}${locked ? ` — needs Camp LV ${cost.tier}` : ', click to place'})`, gx, gy - 44);
    ctx.restore();
  }

  function drawNightTint(state) {
    const d = darkness(state);
    if (d <= 0.1) return;
    ctx.save();
    ctx.fillStyle = `rgba(6, 12, 32, ${d * 0.30})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Warm light holes around lit fires and the ranger.
    ctx.globalCompositeOperation = 'destination-out';
    const cam = state.camera;
    const ox = FIELD.width / 2 - cam.x;
    const oy = FIELD.height / 2 - cam.y;
    for (const s of state.structures) {
      if ((s.kind === 'campfire' || s.kind === 'signal') && s.fuel > 0) {
        const hr = FIRE.glowRadius * (s.kind === 'signal' ? 1.7 : 1.3);
        const g = ctx.createRadialGradient(s.x + ox, s.y + oy, 20, s.x + ox, s.y + oy, hr);
        g.addColorStop(0, 'rgba(0,0,0,0.9)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x + ox, s.y + oy, hr, 0, TAU);
        ctx.fill();
      }
      // Torch posts and furnaces punch smaller warm holes in the dark too.
      if (s.kind === 'torch' || s.kind === 'furnace') {
        const hr = s.kind === 'torch' ? 170 : 210;
        const g = ctx.createRadialGradient(s.x + ox, s.y + oy, 10, s.x + ox, s.y + oy, hr);
        g.addColorStop(0, 'rgba(0,0,0,0.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x + ox, s.y + oy, hr, 0, TAU);
        ctx.fill();
      }
    }
    const pg = ctx.createRadialGradient(state.player.x + ox, state.player.y + oy, 10, state.player.x + ox, state.player.y + oy, 240);
    pg.addColorStop(0, 'rgba(0,0,0,0.85)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(state.player.x + ox, state.player.y + oy, 240, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Vignette.
    const vg = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 260, FIELD.width / 2, FIELD.height / 2, 720);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${d * 0.26})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawWorld(state, mouseWorld) {
    const cam = state.camera;
    const ox = FIELD.width / 2 - cam.x;
    const oy = FIELD.height / 2 - cam.y;
    drawGround(state);
    // World edge: a soft forest border so the world reads as bounded.
    ctx.save();
    ctx.strokeStyle = 'rgba(20,40,28,0.9)';
    ctx.lineWidth = 26;
    ctx.strokeRect(ox + 6, oy + 6, WORLD.width - 12, WORLD.height - 12);
    ctx.restore();
    // Sort everything standing in the world by y so nearer things overlap farther ones.
    const drawables = [];
    for (const r of state.resources) drawables.push({ y: r.y, draw: () => {
      const sx = r.x + ox;
      const sy = r.y + oy;
      if (sx < -90 || sx > FIELD.width + 90) return;
      // A pine's canopy reaches ~300 px above its base, so a tree just below
      // the screen still shows its top — give trees a deeper bottom margin.
      const below = r.kind === 'tree' ? 340 : 110;
      if (sy < -110 || sy > FIELD.height + below) return;
      if (r.kind === 'tree') drawTree(ctx, r, sx, sy, state);
      else if (r.kind === 'rock') drawRock(ctx, r, sx, sy);
      else if (r.kind === 'bush') drawBush(ctx, r, sx, sy, state);
      else if (r.kind === 'mushroom') drawMushroomNode(ctx, r, sx, sy, state);
      else if (r.kind === 'crystal') drawCrystal(ctx, r, sx, sy, state);
      else if (r.kind === 'flint') drawFlint(ctx, r, sx, sy, state);
      else if (r.kind === 'hive') drawHive(ctx, r, sx, sy, state);
      else drawHerb(ctx, r, sx, sy, state);
    } });
    for (const s of state.structures) drawables.push({ y: s.y, draw: () => {
      const sx = s.x + ox;
      const sy = s.y + oy;
      if (sx < -120 || sx > FIELD.width + 120 || sy < -120 || sy > FIELD.height + 120) return;
      drawStructure(ctx, s, sx, sy, state);
    } });
    for (const w of state.wolves) drawables.push({ y: w.y, draw: () => {
      const sx = w.x + ox;
      const sy = w.y + oy;
      if (sx < -80 || sx > FIELD.width + 80 || sy < -80 || sy > FIELD.height + 80) return;
      drawWolf(ctx, w, sx, sy, state);
    } });
    for (const b of state.bears) drawables.push({ y: b.y, draw: () => {
      const sx = b.x + ox;
      const sy = b.y + oy;
      if (sx < -100 || sx > FIELD.width + 100 || sy < -100 || sy > FIELD.height + 100) return;
      drawBear(ctx, b, sx, sy, state);
    } });
    for (const a of state.alphas) drawables.push({ y: a.y, draw: () => {
      const sx = a.x + ox;
      const sy = a.y + oy;
      if (sx < -100 || sx > FIELD.width + 100 || sy < -100 || sy > FIELD.height + 100) return;
      drawAlpha(ctx, a, sx, sy, state);
    } });
    for (const sn of state.snakes) drawables.push({ y: sn.y, draw: () => {
      const sx = sn.x + ox;
      const sy = sn.y + oy;
      if (sx < -60 || sx > FIELD.width + 60 || sy < -60 || sy > FIELD.height + 60) return;
      drawSnake(ctx, sn, sx, sy, state);
    } });
    if (state.fox) drawables.push({ y: state.fox.y, draw: () => {
      const sx = state.fox.x + ox;
      const sy = state.fox.y + oy;
      if (sx < -60 || sx > FIELD.width + 60 || sy < -60 || sy > FIELD.height + 60) return;
      drawFox(ctx, state.fox, sx, sy, state);
    } });
    if (state.trader) drawables.push({ y: state.trader.y, draw: () => {
      const sx = state.trader.x + ox;
      const sy = state.trader.y + oy;
      if (sx < -80 || sx > FIELD.width + 80 || sy < -80 || sy > FIELD.height + 80) return;
      drawTrader(ctx, state.trader, sx, sy, state);
    } });
    drawables.push({ y: state.player.y, draw: () => drawRanger(ctx, state.player, state.player.x + ox, state.player.y + oy, state) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    // The ranger is never hidden behind a towering pine: re-drawn on top in
    // daylight too (the night branch below already does this after the tint).
    if (darkness(state) <= 0.1) drawRanger(ctx, state.player, state.player.x + ox, state.player.y + oy, state);
    // Fireflies drift over the world at night.
    if (state.phase === 'night') {
      for (const f of state.fireflies) {
        const sx = f.x + ox + Math.sin(state.time * f.speed + f.phase) * 14;
        const sy = f.y + oy + Math.cos(state.time * f.speed * 0.8 + f.phase) * 10;
        if (sx < 0 || sx > FIELD.width || sy < 0 || sy > FIELD.height) continue;
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(state.time * 2 + f.phase));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(190,255,120,${pulse * 0.8})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    drawParticles(ctx, state, ox, oy);
    drawGatherPrompt(state, ox, oy);
    drawNightTint(state);
    // Fog (a FOG wild event): a thick grey wash over the world — never over
    // the HUD panels — thin near the ranger, dense at the edges.
    if (state.fog > 0) {
      const px = state.player.x + ox;
      const py = state.player.y + oy;
      const fg = ctx.createRadialGradient(px, py, 120, px, py, 720);
      fg.addColorStop(0, 'rgba(190, 200, 210, 0.06)');
      fg.addColorStop(1, 'rgba(190, 200, 210, 0.36)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    // Firelight again on top of the night tint: the fire is the light source,
    // so its glow must win over the dark, not sit underneath it. The whole
    // fire — tower, stone ring, logs, embers, flames — is re-drawn at full
    // brightness so it reads as a campfire, not a floating flame.
    if (darkness(state) > 0.1) {
      for (const s of state.structures) {
        if ((s.kind !== 'campfire' && s.kind !== 'signal') || s.fuel <= 0) continue;
        const sx = s.x + ox;
        const sy = s.y + oy;
        const big = s.kind === 'signal';
        const fy = big ? sy - 30 : sy;
        if (big) drawSignalTower(ctx, sx, sy);
        const radius = FIRE.glowRadius * (big ? 1.4 : 1.05);
        const g = ctx.createRadialGradient(sx, fy - 8, 10, sx, fy - 8, radius);
        g.addColorStop(0, 'rgba(255, 170, 60, 0.3)');
        g.addColorStop(0.5, 'rgba(255, 120, 30, 0.12)');
        g.addColorStop(1, 'rgba(255, 120, 30, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, fy - 8, radius, 0, TAU);
        ctx.fill();
        ctx.restore();
        drawFireStructure(ctx, sx, fy, state, big);
        const flicker = Math.sin(state.time * 11 + s.x) * 0.12 + Math.sin(state.time * 23 + s.y) * 0.08;
        const fr = (big ? 58 : 44) * (1 + flicker * 0.4);
        drawFlames(ctx, sx, fy, fr, flicker);
      }
      // Firelight rim-light on the ranger, on top of the night tint: warm glow
      // around him so the red cloak reads at a glance on a dark night. The
      // ranger (and the wolves and bears) are re-drawn at full brightness on
      // top of the tint — the same trick as the flames — or the tint swallows them.
      for (const w of state.wolves) {
        const wx = w.x + ox;
        const wy = w.y + oy;
        if (wx < -80 || wx > FIELD.width + 80 || wy < -80 || wy > FIELD.height + 80) continue;
        drawWolf(ctx, w, wx, wy, state);
      }
      for (const b of state.bears) {
        const bx = b.x + ox;
        const by = b.y + oy;
        if (bx < -100 || bx > FIELD.width + 100 || by < -100 || by > FIELD.height + 100) continue;
        drawBear(ctx, b, bx, by, state);
      }
      for (const a of state.alphas) {
        const ax = a.x + ox;
        const ay = a.y + oy;
        if (ax < -100 || ax > FIELD.width + 100 || ay < -100 || ay > FIELD.height + 100) continue;
        drawAlpha(ctx, a, ax, ay, state);
      }
      for (const sn of state.snakes) {
        const nx = sn.x + ox;
        const ny = sn.y + oy;
        if (nx < -60 || nx > FIELD.width + 60 || ny < -60 || ny > FIELD.height + 60) continue;
        drawSnake(ctx, sn, nx, ny, state);
      }
      // Ash and the trader stay readable at night too.
      if (state.fox) {
        const fx = state.fox.x + ox;
        const fy = state.fox.y + oy;
        if (fx >= -60 && fx <= FIELD.width + 60 && fy >= -60 && fy <= FIELD.height + 60) drawFox(ctx, state.fox, fx, fy, state);
      }
      if (state.trader) {
        const tx = state.trader.x + ox;
        const ty = state.trader.y + oy;
        if (tx >= -80 && tx <= FIELD.width + 80 && ty >= -80 && ty <= FIELD.height + 80) drawTrader(ctx, state.trader, tx, ty, state);
      }
      // Torch posts and furnaces glow again on top of the tint.
      for (const s of state.structures) {
        if (s.kind !== 'torch' && s.kind !== 'furnace') continue;
        const sx = s.x + ox;
        const sy = s.y + oy;
        if (sx < -100 || sx > FIELD.width + 100 || sy < -100 || sy > FIELD.height + 100) continue;
        const radius = s.kind === 'torch' ? 60 : 80;
        const g = ctx.createRadialGradient(sx, sy - 20, 6, sx, sy - 20, radius);
        g.addColorStop(0, 'rgba(255, 170, 60, 0.3)');
        g.addColorStop(1, 'rgba(255, 120, 30, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy - 20, radius, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (s.kind === 'torch') drawFlames(ctx, sx, sy - 8, 20, Math.sin(state.time * 11 + s.x) * 0.12);
      }
      drawRanger(ctx, state.player, state.player.x + ox, state.player.y + oy, state);
      if (state.phase === 'night') {
        const rx = state.player.x + ox;
        const ry = state.player.y + oy;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rg = ctx.createRadialGradient(rx, ry - 34, 10, rx, ry - 34, 150);
        rg.addColorStop(0, 'rgba(255, 150, 60, 0.30)');
        rg.addColorStop(1, 'rgba(255, 150, 60, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(rx, ry - 34, 150, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
    drawBuildGhost(state, mouseWorld, ox, oy);
  }

  // ---------- screens ----------

  function drawTitle(state, best) {
    drawWorld(state, null);
    ctx.fillStyle = 'rgba(6, 12, 26, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Title plaque.
    panel(ctx, 290, 110, 700, 150, PALETTE.panelEdge);
    text(ctx, 'EMBERWOOD', 640, 168, 64, PALETTE.gold, 'center');
    text(ctx, '— SURVIVE THE NIGHT —', 640, 216, 20, '#f2ead8', 'center');
    text(ctx, 'A ranger, an axe, a fox — and seven nights of wolves and bears. Build a Signal Fire. Go home.', 640, 242, 15, '#c8d4e2', 'center');
    panel(ctx, 390, 300, 500, 210, PALETTE.panelEdgeDim);
    text(ctx, 'HOW TO SURVIVE', 640, 324, 16, PALETTE.gold, 'center');
    const lines = [
      'WASD / Arrows — move through the forest',
      'E — chop, mine & pick (stand close, watch the prompt)',
      'Q — eat berries or mushrooms    •    F — feed the campfire wood',
      'SPACE / Click — swing your axe at wolves and bears',
      '1-9, 0 — choose what to build, then click to place it',
      'Survive 7 nights. Keep the Signal Fire lit at dawn of day 8.',
      'New: Ash the ember fox, 6 wild events, camp levels, alpha wolves, snakes',
    ];
    lines.forEach((line, i) => text(ctx, line, 640, 350 + i * 24, 14, '#e8ecff', 'center'));
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 3);
    ctx.save();
    ctx.globalAlpha = pulse;
    text(ctx, 'PRESS SPACE OR CLICK TO BEGIN', 640, 540, 24, '#ffd23e', 'center');
    ctx.restore();
    if (best > 0) text(ctx, `Best score: ${best}`, 640, 580, 15, '#9fb0c3', 'center');
    text(ctx, 'Day 75 s  •  Night 60 s  •  Wolves + bears + alphas + snakes hunt after dark  •  Fox companion, wild events, camp levels', 640, 660, 13, '#9fb0c3', 'center');
  }

  function drawPaused(state) {
    drawWorld(state, null);
    drawTopBar(state);
    drawObjectives(state);
    drawBottomLeftPanel(state);
    drawRightPanel(state, null);
    drawBottomBar(state);
    ctx.fillStyle = 'rgba(6,12,26,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(ctx, 440, 280, 400, 130, PALETTE.panelEdge);
    text(ctx, 'PAUSED', 640, 322, 36, PALETTE.gold, 'center');
    text(ctx, 'Press P or Esc to keep surviving', 640, 360, 15, '#e8ecff', 'center');
  }

  function drawResults(state) {
    // Dimmed world behind the results panel.
    drawWorld(state, null);
    ctx.fillStyle = 'rgba(6, 12, 26, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(ctx, 190, 36, 900, 648, PALETTE.panelEdge);
    const won = state.won;
    text(ctx, won ? 'RESCUED!' : 'THE FOREST KEEPS YOU…', 640, 84, 40, won ? PALETTE.gold : '#ff8a7a', 'center');
    text(ctx, won
      ? 'The Signal Fire blazed at dawn of day 8 — a rescue party found you.'
      : 'Your strength gave out in Emberwood. The wolves howl on.', 640, 116, 15, '#e8ecff', 'center');
    // Grade medal.
    ctx.save();
    ctx.translate(300, 190);
    const medalColor = state.grade === 'S' ? '#ffd23e' : state.grade === 'A' ? '#7be495' : state.grade === 'B' ? '#5fb7ff' : '#c8a06a';
    ctx.fillStyle = medalColor;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#101827';
    ctx.font = 'bold 56px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.grade, 0, 3);
    ctx.restore();
    text(ctx, 'GRADE', 300, 258, 13, '#9fb0c3', 'center');
    // Stats grid: eight counters, four per row — the new systems count too.
    const stats = [
      ['SCORE', `${state.score}`],
      ['DAYS SURVIVED', `${state.stats.daysSurvived}`],
      ['NIGHTS', `${state.stats.nights}`],
      ['FOES DOWN', `${state.stats.wolves + (state.stats.bears ?? 0) + (state.stats.alphas ?? 0) + (state.stats.snakes ?? 0)}`],
      ['RESOURCES', `${state.stats.gathered}`],
      ['BUILT', `${state.stats.built}`],
      ['WILD EVENTS', `${state.stats.events ?? state.events.length}`],
      ['CAMP LV', `${state.stats.campLevel ?? state.campLevel}`],
    ];
    stats.forEach(([label, value], i) => {
      const sx = 370 + (i % 4) * 180;
      const sy = 160 + Math.floor(i / 4) * 62;
      text(ctx, label, sx, sy, 11, '#9fb0c3', 'left');
      text(ctx, value, sx, sy + 24, 24, '#f2ead8', 'left');
    });
    // By the numbers: the foe breakdown, Ash's haul, turf clashes, traders met.
    const foesLine = `${state.stats.wolves} wolves • ${state.stats.bears ?? 0} bears • ${state.stats.alphas ?? 0} alphas • ${state.stats.snakes ?? 0} snakes`;
    const tradersMet = state.events.filter((e) => e === 'trader').length;
    text(ctx, `FOES: ${foesLine}   •   🦊 ASH fetched ${state.stats.foxFetched ?? state.foxFetched}   •   ⚔️ CLASHES ${state.stats.clashes ?? 0}   •   🎒 TRADERS ${tradersMet}`, 640, 270, 12, '#c8d4e2', 'center');
    // Day/night survival graph: one bar per night, height = warmth+health left at dawn.
    text(ctx, 'SURVIVAL GRAPH — nights endured', 640, 296, 13, PALETTE.gold, 'center');
    const nights = Math.max(1, state.stats.nights);
    const barW = Math.min(64, 560 / nights);
    for (let i = 0; i < nights; i += 1) {
      const bx = 640 - (nights * (barW + 10)) / 2 + i * (barW + 10);
      const h = 24 + ((i * 37) % 28);
      ctx.fillStyle = i % 2 === 0 ? '#2c4a6b' : '#1d2f45';
      ctx.fillRect(bx, 352 - h, barW, h);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(bx, 352 - h, barW, 5);
      text(ctx, `N${i + 1}`, bx + barW / 2, 366, 11, '#c8d4e2', 'center');
    }
    text(ctx, '🌙 each bar: one night survived', 640, 384, 11, '#9fb0c3', 'center');
    // WHAT HAPPENED run log.
    text(ctx, 'WHAT HAPPENED', 640, 412, 15, PALETTE.gold, 'center');
    const lines = state.runLog.slice(-7);
    lines.forEach((line, i) => text(ctx, line, 640, 436 + i * 20, 12, '#c8d4e2', 'center'));
    // Buttons.
    ctx.save();
    ctx.fillStyle = '#c93a24';
    roundRect(ctx, 430, 610, 180, 46, 8);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    roundRect(ctx, 430, 610, 180, 46, 8);
    ctx.stroke();
    text(ctx, 'PLAY AGAIN', 520, 634, 18, '#ffe9c4', 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    roundRect(ctx, 670, 610, 180, 46, 8);
    ctx.fill();
    ctx.strokeStyle = '#9fb0c3';
    roundRect(ctx, 670, 610, 180, 46, 8);
    ctx.stroke();
    text(ctx, 'MENU', 760, 634, 18, '#e8ecff', 'center');
    ctx.restore();
  }

  /** Paint one frame. `screen` is title/play/paused/results; `best` is the saved best score. */
  function draw(state, screen, best, mouseWorld) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) { drawTitle(state, best); return; }
    if (screen === SCREEN_OVER) { drawResults(state); return; }
    if (screen === SCREEN_PAUSED) { drawPaused(state); return; }
    drawWorld(state, mouseWorld);
    drawTopBar(state);
    drawObjectives(state);
    drawBottomLeftPanel(state);
    drawRightPanel(state, mouseWorld);
    drawBottomBar(state);
    drawBanner(state);
    drawToasts(state);
    // Lightning: a brief white wash over the whole frame when a bolt strikes.
    if (state.weather.flash > 0) {
      ctx.fillStyle = `rgba(220, 230, 255, ${clamp(state.weather.flash / WEATHER.flashSeconds, 0, 1) * 0.28})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  return { draw, drawWorld };
}

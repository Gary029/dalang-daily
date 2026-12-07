import { GH, GW, type Poly } from '../shared/grid.ts';
import type { Setting } from '../shared/puzzle.ts';
import type { PlacedPolys } from '../shared/shadow.ts';
import { settingLayer } from './setting.ts';

/**
 * Draws the kelir with smooth shadows. The grid decides the match; this only
 * paints it. Both come from the same polygons, so a true match looks true.
 */

export type KelirLayers = {
  shadow: PlacedPolys[];
  target: PlacedPolys[] | null;
  /** the held puppet: one outline, or one per lamp */
  selected: PlacedPolys | PlacedPolys[] | null;
  /** 0..1, warms the cloth when solved */
  glow?: number;
  /** paint shadow that falls outside the outline red (off on the hardest days) */
  overflow?: boolean;
  /** the scene's place, painted faintly into the cloth (never scored) */
  setting?: Setting | undefined;
  /** the day's set pieces: real shadows, softer, never scored */
  ornaments?: PlacedPolys[] | undefined;
};

let clothCache: { w: number; h: number; c: HTMLCanvasElement } | null = null;

/** the cream cloth lit by the blencong lamp */
const cloth = (w: number, h: number): HTMLCanvasElement => {
  if (clothCache && clothCache.w === w && clothCache.h === h)
    return clothCache.c;
  const c = layer(w, h);
  const g = c.getContext('2d')!;
  const rad = g.createRadialGradient(
    w * 0.5,
    h * 0.4,
    h * 0.05,
    w * 0.5,
    h * 0.5,
    w * 0.62
  );
  rad.addColorStop(0, '#fff4d8');
  rad.addColorStop(0.45, '#f2dcae');
  rad.addColorStop(1, '#b98b55');
  g.fillStyle = rad;
  g.fillRect(0, 0, w, h);
  // weave
  g.globalAlpha = 0.045;
  g.fillStyle = '#6b4a2a';
  const step = Math.max(2, Math.round(w / 160));
  for (let x = 0; x < w; x += step * 2) g.fillRect(x, 0, 1, h);
  for (let y = 0; y < h; y += step * 2) g.fillRect(0, y, w, 1);
  g.globalAlpha = 1;
  clothCache = { w, h, c };
  return c;
};

const layer = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const toPath = (polys: Poly[], sx: number, sy: number, h: number): Path2D => {
  const p = new Path2D();
  for (const q of polys) {
    if (q.length < 6) continue;
    p.moveTo(q[0]! * sx, h - q[1]! * sy);
    for (let k = 2; k < q.length; k += 2)
      p.lineTo(q[k]! * sx, h - q[k + 1]! * sy);
    p.closePath();
  }
  return p;
};

/** every puppet's solid minus its own holes, unioned, in one colour */
const paintShapes = (
  w: number,
  h: number,
  shapes: PlacedPolys[],
  colour: string
): HTMLCanvasElement => {
  const out = layer(w, h);
  const g = out.getContext('2d')!;
  const sx = w / GW;
  const sy = h / GH;
  const one = layer(w, h);
  const o = one.getContext('2d')!;
  for (const s of shapes) {
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, w, h);
    o.fillStyle = colour;
    o.fill(toPath(s.solids, sx, sy, h), 'nonzero');
    o.globalCompositeOperation = 'destination-out';
    o.fill(toPath(s.holes, sx, sy, h), 'nonzero');
    g.drawImage(one, 0, 0);
  }
  return out;
};

/** a line hugging the outside of a painted layer */
const outline = (
  src: HTMLCanvasElement,
  colour: string,
  width: number
): HTMLCanvasElement => {
  const w = src.width;
  const h = src.height;
  const out = layer(w, h);
  const g = out.getContext('2d')!;
  const steps = 12;
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2;
    g.drawImage(src, Math.cos(a) * width, Math.sin(a) * width);
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = colour;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(src, 0, 0);
  return out;
};

/** keep only the part of `a` outside `b`, recoloured */
const outside = (
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  colour: string
): HTMLCanvasElement => {
  const out = layer(a.width, a.height);
  const g = out.getContext('2d')!;
  g.drawImage(a, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(b, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = colour;
  g.fillRect(0, 0, a.width, a.height);
  return out;
};

export const drawKelir = (canvas: HTMLCanvasElement, layers: KelirLayers) => {
  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(cloth(w, h), 0, 0);
  if (layers.setting) {
    ctx.globalAlpha = 0.09;
    ctx.drawImage(settingLayer(w, h, layers.setting), 0, 0);
    ctx.globalAlpha = 1;
  }
  if (layers.glow) {
    ctx.globalAlpha = layers.glow * 0.45;
    const g = ctx.createRadialGradient(
      w / 2,
      h * 0.45,
      0,
      w / 2,
      h * 0.45,
      w * 0.55
    );
    g.addColorStop(0, '#ffd77a');
    g.addColorStop(1, 'rgba(255,215,122,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  const px = w / 400; // one "pixel" at a 400 px wide kelir
  if (layers.ornaments && layers.ornaments.length > 0) {
    const far = layers.ornaments.filter((o) => o.far);
    const near = layers.ornaments.filter((o) => !o.far);
    if (far.length > 0) {
      // far behind the wayang: a faint, wide, soft shadow
      ctx.save();
      ctx.filter = `blur(${Math.max(1, 2.4 * px)}px)`;
      ctx.globalAlpha = 0.17;
      ctx.drawImage(paintShapes(w, h, far, '#3a2418'), 0, 0);
      ctx.restore();
    }
    if (near.length > 0) {
      // set pieces stand a little further from the lamp than the wayang
      ctx.save();
      ctx.shadowColor = 'rgba(29, 20, 17, 0.5)';
      ctx.shadowBlur = 5 * px;
      ctx.globalAlpha = 0.62;
      ctx.drawImage(paintShapes(w, h, near, '#22160f'), 0, 0);
      ctx.restore();
    }
  }
  // two-lamp nights: the second lamp is the weaker one, so everything it
  // casts (shadow, outline, held glow) is drawn pale and the stage reads as
  // one cast with faint echoes, not twice the crowd. Scoring is unchanged.
  const mainOf = (q: PlacedPolys[]) => q.filter((s) => s.lamp !== 1);
  const echoOf = (q: PlacedPolys[]) => q.filter((s) => s.lamp === 1);
  let target: HTMLCanvasElement | null = null;
  let targetMain: HTMLCanvasElement | null = null;
  let targetEcho: HTMLCanvasElement | null = null;
  if (layers.target) {
    target = paintShapes(w, h, layers.target, '#d6963a');
    const echo = echoOf(layers.target);
    targetMain =
      echo.length > 0
        ? paintShapes(w, h, mainOf(layers.target), '#d6963a')
        : target;
    targetEcho = echo.length > 0 ? paintShapes(w, h, echo, '#d6963a') : null;
    ctx.globalAlpha = 0.2;
    ctx.drawImage(targetMain, 0, 0);
    if (targetEcho) {
      ctx.globalAlpha = 0.08;
      ctx.drawImage(targetEcho, 0, 0);
    }
    ctx.globalAlpha = 1;
  }
  const shadow = paintShapes(w, h, layers.shadow, '#1d1411');
  const second = layers.shadow.filter((s) => s.lamp === 1);
  if (second.length === 0) {
    // the lamp's soft penumbra, then the crisp shadow
    ctx.save();
    ctx.shadowColor = 'rgba(29, 20, 17, 0.55)';
    ctx.shadowBlur = 5 * px;
    ctx.globalAlpha = 0.94;
    ctx.drawImage(shadow, 0, 0);
    ctx.restore();
  } else {
    // two lamps: the near lamp's shadow is crisp, the far lamp's is a pale,
    // soft echo; where both fall the cloth is darkest
    ctx.save();
    ctx.filter = `blur(${Math.max(0.6, 0.9 * px)}px)`;
    ctx.globalAlpha = 0.3;
    ctx.drawImage(paintShapes(w, h, second, '#1d1411'), 0, 0);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(29, 20, 17, 0.5)';
    ctx.shadowBlur = 5 * px;
    ctx.globalAlpha = 0.9;
    ctx.drawImage(paintShapes(w, h, mainOf(layers.shadow), '#1d1411'), 0, 0);
    ctx.restore();
  }
  if (target) {
    if (layers.overflow !== false)
      ctx.drawImage(outside(shadow, target, '#6b1414'), 0, 0);
    const line = Math.max(1, 1.3 * px);
    if (targetEcho) {
      ctx.globalAlpha = 0.4;
      ctx.drawImage(outline(targetEcho, '#a8621c', line), 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(outline(targetMain!, '#a8621c', line), 0, 0);
  }
  if (layers.selected) {
    const held = Array.isArray(layers.selected)
      ? layers.selected
      : [layers.selected];
    const heldEcho = echoOf(held);
    if (heldEcho.length > 0) {
      const echo = paintShapes(w, h, heldEcho, '#000');
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(outline(echo, '#ffb347', Math.max(1, 1.2 * px)), 0, 0);
      ctx.restore();
    }
    const sel = paintShapes(w, h, mainOf(held), '#000');
    ctx.save();
    ctx.shadowColor = 'rgba(255, 170, 60, 0.9)';
    ctx.shadowBlur = 6 * px;
    ctx.drawImage(outline(sel, '#ffb347', Math.max(1.2, 1.6 * px)), 0, 0);
    ctx.restore();
  }
};

/** kelir cell under a pointer, or null */
export const cellAt = (
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number
): [number, number] | null => {
  const r = canvas.getBoundingClientRect();
  const u = (clientX - r.left) / r.width;
  const v = (clientY - r.top) / r.height;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return [Math.floor(u * GW), Math.floor((1 - v) * GH)];
};

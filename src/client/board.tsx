import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { GH, GW, getBit, type Mask } from '../shared/grid.ts';
import type { Setting } from '../shared/puzzle.ts';
import { LAMP_B_DX, type PlacedPolys } from '../shared/shadow.ts';
import { cellAt, drawKelir } from './kelir.ts';

type Props = {
  shadow: PlacedPolys[];
  target: PlacedPolys[] | null;
  selected: PlacedPolys | PlacedPolys[] | null;
  /** 2 hangs a second lamp on the frame */
  lamps?: number;
  glow?: number;
  overflow?: boolean;
  setting?: Setting | undefined;
  /** the day's set pieces (see shared/ornaments.ts) */
  ornaments?: PlacedPolys[] | undefined;
  /** puppet masks in stage order, for tapping a shadow to pick it */
  pickable?: { index: number; mask: Mask }[];
  onPick?: (index: number | null) => void;
  /**
   * Dragging a held puppet: each step across the screen walks it one place,
   * each step up or down brings it closer to or farther from the lamp. Every
   * step is an ordinary move (and counts as one).
   */
  onDragStep?: (step: 'left' | 'right' | 'near' | 'far') => void;
  /** the puppet being held, so a tap on overlapping shadows keeps it */
  picked?: number | null;
  label?: string;
  maxWidth?: number;
};

/** The kelir framed in carved wood, sized to fit its box at 5:3. */
export const Kelir = (props: Props) => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const frame = 14; // wood frame on each side
      const maxW = Math.min(r.width, props.maxWidth ?? 9999) - frame * 2;
      const maxH = r.height - frame * 2;
      let w = maxW;
      let h = (w * GH) / GW;
      if (h > maxH) {
        h = maxH;
        w = (h * GW) / GH;
      }
      setSize({ w: Math.max(0, Math.floor(w)), h: Math.max(0, Math.floor(h)) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [props.maxWidth]);

  const { shadow, target, selected, glow, overflow, setting, ornaments } =
    props;
  useEffect(() => {
    const c = canvas.current;
    if (!c || size.w === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.min(1400, Math.round(size.w * dpr));
    c.width = pw;
    c.height = Math.round((pw * GH) / GW);
    drawKelir(c, {
      shadow,
      target,
      selected,
      glow: glow ?? 0,
      overflow: overflow ?? true,
      setting,
      ornaments,
    });
  }, [shadow, target, selected, glow, overflow, setting, ornaments, size]);

  /** where the last tap landed, to tell a second tap on the same spot */
  const lastTap = useRef<[number, number] | null>(null);

  /**
   * A tap picks the puppet whose shadow is under the finger. Where shadows
   * overlap, the puppet already held stays held; tapping the same spot again
   * passes to the next one underneath. A near miss (a few cells) still
   * counts; a tap on empty screen changes nothing.
   */
  const pickAt = (
    e: PointerEvent<HTMLCanvasElement>
  ): { k: number | null; next: number | null } => {
    const none = { k: null, next: null };
    if (!props.onPick || !canvas.current) return none;
    const cell = cellAt(canvas.current, e.clientX, e.clientY);
    if (!cell) return none;
    const [i, j] = cell;
    const prev = lastTap.current;
    const again =
      !!prev && Math.abs(prev[0] - i) <= 4 && Math.abs(prev[1] - j) <= 4;
    lastTap.current = cell;
    const list = props.pickable ?? [];
    // topmost first
    const hits = list
      .filter((p) => getBit(p.mask, i, j))
      .map((p) => p.index)
      .reverse();
    if (hits.length > 0) {
      const held = props.picked ?? null;
      const at = held === null ? -1 : hits.indexOf(held);
      // pressing keeps the puppet in hand (so it can be dragged); a second
      // plain tap on the same spot passes to the one underneath (on release)
      const k = at < 0 ? hits[0]! : held!;
      props.onPick(k);
      return {
        k,
        next:
          at >= 0 && again && hits.length > 1
            ? hits[(at + 1) % hits.length]!
            : null,
      };
    }
    // forgiving, but only just: the nearest shadow within a few cells
    const R = 5;
    let best: number | null = null;
    let bestD = R * R + 1;
    for (const p of list) {
      for (let dj = -R; dj <= R; dj++)
        for (let di = -R; di <= R; di++) {
          const x = i + di;
          const y = j + dj;
          if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
          if (getBit(p.mask, x, y) && di * di + dj * dj < bestD) {
            bestD = di * di + dj * dj;
            best = p.index;
          }
        }
    }
    if (best !== null) props.onPick(best);
    return { k: best, next: null };
  };

  /** a drag in progress: where it began and how many steps it has made */
  const drag = useRef<{
    id: number;
    x0: number;
    y0: number;
    axis: 'x' | 'y' | null;
    done: number;
    /** the puppet underneath, for a plain second tap */
    next: number | null;
  } | null>(null);

  const onPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const { k, next } = pickAt(e);
    if (k === null) return;
    drag.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      axis: null,
      done: 0,
      next,
    };
    if (!props.onDragStep) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable: the drag still works while over the screen */
    }
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !props.onDragStep || !canvas.current)
      return;
    const r = canvas.current.getBoundingClientRect();
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    // the first clear direction decides the drag: across walks, up and down
    // changes the distance to the lamp
    if (!d.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      d.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    // one place on the banana trunk is 24 of the screen's 200 cells
    const stepPx = d.axis === 'x' ? (r.width * 24) / GW : r.height * 0.13;
    const want = Math.trunc((d.axis === 'x' ? dx : -dy) / stepPx);
    while (d.done !== want) {
      const up = want > d.done;
      props.onDragStep(
        d.axis === 'x' ? (up ? 'right' : 'left') : up ? 'near' : 'far'
      );
      d.done += up ? 1 : -1;
    }
  };

  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    // a tap, not a drag: pass to the puppet underneath
    if (!d.axis && d.next !== null) props.onPick?.(d.next);
  };

  return (
    <div className="kelir-box" ref={box}>
      <div
        className="kelir-frame"
        style={{ width: size.w + 28, height: size.h + 28 }}
      >
        <canvas
          ref={canvas}
          className="kelir"
          style={{
            width: size.w,
            height: size.h,
            // dragging a puppet must not scroll the page
            ...(props.onDragStep ? { touchAction: 'none' } : {}),
          }}
          onPointerDown={onPointer}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            drag.current = null;
          }}
          role="img"
          aria-label={props.label ?? 'The shadow screen'}
        />
        {/* the living lamp: its light breathes, smoke and dust drift in it */}
        <div className="kelir-life" aria-hidden="true">
          <div className="flicker" />
          <div className="smoke" />
          <div className="smoke two" />
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <span key={n} className={`mote m${n}`} />
          ))}
        </div>
        <div className="lamp" aria-hidden="true" />
        {props.lamps === 2 && (
          <div
            className="lamp"
            aria-hidden="true"
            style={{
              left: `${((14 + size.w * ((100 + LAMP_B_DX) / GW)) / (size.w + 28)) * 100}%`,
            }}
          />
        )}
      </div>
    </div>
  );
};

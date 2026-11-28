import { decodeMask, matchRatio } from './grid.ts';
import { shadowOf, type Slot } from './puzzle.ts';
import {
  ANGLES,
  ARMS,
  DEFAULT_POSE,
  DEPTHS,
  SLOTS,
  type Pose,
} from './shadow.ts';

/**
 * The taps that move a puppet, shared by the post and the server. The post
 * sends the list of taps it made; the server replays them from the opening
 * scene, so the move count, the gold card and the leaderboard can't be
 * claimed, only earned.
 */

export type Tool =
  | 'left'
  | 'right'
  | 'far'
  | 'near'
  | 'tiltL'
  | 'tiltR'
  | 'flip'
  | 'shoulder'
  | 'elbow'
  | 'head';

/** which arm Shoulder and Elbow work */
export type Side = 'front' | 'back';

export const TOOLS: Tool[] = [
  'left',
  'right',
  'far',
  'near',
  'tiltL',
  'tiltR',
  'flip',
  'shoulder',
  'elbow',
  'head',
];

export const applyTool = (
  p: Pose,
  t: Tool,
  side: Side = 'front'
): Pose | null => {
  const next = (v: number) => (v + 1) % ARMS;
  switch (t) {
    case 'left':
      return p.x > 0 ? { ...p, x: p.x - 1 } : null;
    case 'right':
      return p.x < SLOTS - 1 ? { ...p, x: p.x + 1 } : null;
    case 'far':
      return p.d > 0 ? { ...p, d: p.d - 1 } : null;
    case 'near':
      return p.d < DEPTHS - 1 ? { ...p, d: p.d + 1 } : null;
    case 'tiltL':
      return { ...p, a: (p.a + 1) % ANGLES };
    case 'tiltR':
      return { ...p, a: (p.a + ANGLES - 1) % ANGLES };
    case 'flip':
      return { ...p, flip: !p.flip };
    case 'shoulder':
      return side === 'front'
        ? { ...p, arm: next(p.arm) }
        : { ...p, back: next(p.back) };
    case 'elbow':
      return side === 'front'
        ? { ...p, elbow: next(p.elbow) }
        : { ...p, backElbow: next(p.backElbow) };
    case 'head':
      return { ...p, head: next(p.head) };
  }
};

/** a puzzle's joint level allows this tap (0 shoulder, 1 elbow, 2 back arm, 3 head) */
export const toolAllowed = (t: Tool, side: Side, level: number): boolean =>
  (side === 'front' || level >= 2) &&
  (t !== 'elbow' || level >= 1) &&
  (t !== 'head' || level >= 3);

/** how close a move came, for the share card's trail: 0..3 */
export const closeness = (match: number): number =>
  match >= 0.95 ? 3 : match >= 0.8 ? 2 : match >= 0.5 ? 1 : 0;

/**
 * One tap, as the post sends it:
 *   "<k>:<tool>" or "<k>:<tool>:back"   a tool on puppet k
 *   "<k>:place"                         stand puppet k from the chest
 *   "<k>:chest"                         put puppet k back in the chest
 *   "undo"                              step back (counts as a move)
 *   "reset"                             back to the opening scene (free)
 */
export type Action = string;

/** the post keeps this many scenes for Undo; the replay must match it */
export const UNDO_DEPTH = 61;
export const MAX_ACTIONS = 2000;

export type Replay =
  | { ok: true; slots: Slot[]; moves: number; trail: number[] }
  | { ok: false; reason: string };

export const replay = (
  def: {
    offered: readonly string[];
    start: readonly Slot[];
    joints: number;
    lamps: number;
    target: string;
  },
  actions: unknown
): Replay => {
  if (!Array.isArray(actions)) return { ok: false, reason: 'no moves' };
  if (actions.length > MAX_ACTIONS)
    return { ok: false, reason: 'too many moves' };
  const target = decodeMask(def.target);
  let slots: Slot[] = [...def.start];
  let history: Slot[][] = [];
  let moves = 0;
  const trail: number[] = [];
  const counted = (next: Slot[]) => {
    trail.push(
      closeness(matchRatio(shadowOf(def.offered, next, def.lamps), target))
    );
    moves++;
  };
  for (const raw of actions) {
    if (typeof raw !== 'string' || raw.length > 24)
      return { ok: false, reason: 'bad move' };
    if (raw === 'reset') {
      history = [...history, slots];
      slots = [...def.start];
      continue;
    }
    if (raw === 'undo') {
      const prev = history[history.length - 1];
      if (!prev) return { ok: false, reason: 'nothing to undo' };
      history = history.slice(0, -1);
      slots = prev;
      counted(slots);
      continue;
    }
    const [ks, op, sideTag, ...rest] = raw.split(':');
    const k = Number(ks);
    if (
      rest.length > 0 ||
      !Number.isInteger(k) ||
      k < 0 ||
      k >= def.offered.length ||
      String(k) !== ks
    )
      return { ok: false, reason: 'bad move' };
    const here = slots[k] ?? null;
    let next: Slot[];
    if (op === 'place' && sideTag === undefined) {
      if (here) return { ok: false, reason: 'already on the screen' };
      next = slots.map((s, n) => (n === k ? { ...DEFAULT_POSE } : s));
    } else if (op === 'chest' && sideTag === undefined) {
      if (!here) return { ok: false, reason: 'already in the chest' };
      next = slots.map((s, n) => (n === k ? null : s));
    } else if ((TOOLS as string[]).includes(op ?? '')) {
      const side: Side = sideTag === 'back' ? 'back' : 'front';
      if (sideTag !== undefined && sideTag !== 'back')
        return { ok: false, reason: 'bad move' };
      if (!here) return { ok: false, reason: 'that puppet is in the chest' };
      if (!toolAllowed(op as Tool, side, def.joints))
        return { ok: false, reason: 'that joint does not move today' };
      const p = applyTool(here, op as Tool, side);
      if (!p) return { ok: false, reason: 'that move goes nowhere' };
      next = slots.map((s, n) => (n === k ? p : s));
    } else return { ok: false, reason: 'bad move' };
    history = [...history.slice(-(UNDO_DEPTH - 1)), slots];
    slots = next;
    counted(slots);
  }
  return { ok: true, slots, moves, trail: trail.slice(0, 60) };
};

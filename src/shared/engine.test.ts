import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANK, WARMUP, puzzleForDay } from './bank.ts';
import { FIGURES } from './figures.ts';
import {
  CELLS,
  count,
  decodeMask,
  emptyMask,
  encodeMask,
  equal,
  fillPolys,
  matchRatio,
} from './grid.ts';
import {
  dayNumber,
  hintsFor,
  isSolved,
  parOf,
  poseDistance,
  shadowOf,
  solve,
  ANCHOR_UTC,
} from './puzzle.ts';
import {
  DEFAULT_POSE,
  POSES,
  placedPolys,
  poseAffine,
  poseFromIndex,
  poseIndex,
  poseTransform,
  puppetMask,
} from './shadow.ts';

test('a square fills the cells whose centres it covers', () => {
  const m = fillPolys(emptyMask(), [[10, 10, 20, 10, 20, 15, 10, 15]]);
  assert.equal(count(m), 10 * 5);
});

test('mask text encoding round-trips', () => {
  const m = puppetMask('bima', {
    ...DEFAULT_POSE,
    x: 2,
    d: 3,
    a: 1,
    arm: 2,
    flip: true,
  });
  assert.ok(count(m) > 100 && count(m) < CELLS);
  assert.ok(equal(decodeMask(encodeMask(m)), m));
});

test('match is 1 only for identical shadows', () => {
  const a = puppetMask('arjuna', DEFAULT_POSE);
  const b = puppetMask('arjuna', { ...DEFAULT_POSE, x: 4 });
  assert.equal(matchRatio(a, a), 1);
  assert.ok(matchRatio(a, b) < 1);
});

test('pose index covers every pose exactly once', () => {
  for (let i = 0; i < POSES; i += 37)
    assert.equal(poseIndex(poseFromIndex(i)), i);
});

test('carved holes let light through every figure', () => {
  for (const f of FIGURES) {
    const p = { ...DEFAULT_POSE, d: 4 };
    const solids = placedPolys(f, p).flatMap((q) => q.solids);
    const solid = count(fillPolys(emptyMask(), solids));
    const carved = count(puppetMask(f.id, p));
    assert.ok(
      carved > 0 && carved < solid,
      `${f.id}: ${carved} of ${solid} cells`
    );
  }
});

test('every figure casts a different shadow in the same pose', () => {
  const seen = new Map<string, string>();
  for (const f of FIGURES) {
    const key = encodeMask(puppetMask(f.id, DEFAULT_POSE));
    assert.ok(!seen.has(key), `${f.id} looks exactly like ${seen.get(key)}`);
    seen.set(key, f.id);
  }
});

test('moves: tilt wraps, arm cycles forward only', () => {
  const a = { ...DEFAULT_POSE, a: 0, arm: 0 };
  assert.equal(poseDistance(a, { ...a, a: 7 }), 1);
  assert.equal(poseDistance(a, { ...a, arm: 2 }), 2);
  assert.equal(poseDistance({ ...a, arm: 2 }, a), 1);
});

test('par counts placing a puppet from the chest and removing decoys', () => {
  const goal = { ...DEFAULT_POSE, d: 3 };
  assert.equal(parOf([null, DEFAULT_POSE], [goal, null]), 1 + 1 + 1);
});

test('the warm-up has one answer and is solved by its solution only', () => {
  const t = decodeMask(WARMUP.target);
  assert.equal(solve(WARMUP.offered, t, 2).solutions.length, 1);
  assert.ok(isSolved(WARMUP, WARMUP.solution));
  assert.ok(!isSolved(WARMUP, WARMUP.start));
});

test('the calendar runs by date from Monday 23 Nov 2026, then repeats the year', () => {
  assert.equal(new Date(ANCHOR_UTC).getUTCDay(), 1);
  assert.equal(dayNumber(ANCHOR_UTC + 3600_000), 0);
  assert.equal(puzzleForDay(6).weekday, 6);
  // after the prelude week every puzzle is named by its date
  const dec1 = dayNumber(Date.UTC(2026, 11, 1));
  assert.equal(puzzleForDay(dec1).id, '2026-12-01');
  assert.equal(puzzleForDay(dec1 - 1).id, '2026-11-30');
  // the year repeats from the 30 Nov prologue, never from the prelude
  assert.equal(puzzleForDay(BANK.puzzles.length).id, '2026-11-30');
  assert.equal(puzzleForDay(-3).id, BANK.puzzles[0]!.id);
});

test('hints never give away more than three things', () => {
  for (const p of BANK.puzzles) {
    const h = hintsFor(p);
    assert.ok(h.length >= 1 && h.length <= 3, p.id);
  }
});

test('shadowOf ignores puppets in the chest', () => {
  const p = BANK.puzzles[3]!;
  const none = p.offered.map(() => null);
  assert.equal(count(shadowOf(p.offered, none)), 0);
});

test('the painting matrix matches the shadow transform for every pose', () => {
  for (const f of FIGURES)
    for (let i = 0; i < POSES; i += 37) {
      const p = poseFromIndex(i);
      const t = poseTransform(f, p);
      const m = poseAffine(f, p);
      for (const [x, y] of [
        [0, 0],
        [0.3, 0.9],
        [-0.2, 0.4],
      ] as const) {
        const [X, Y] = t(x, y);
        assert.ok(Math.abs(m.a * x + m.c * y + m.e - X) < 1e-9);
        assert.ok(Math.abs(m.b * x + m.d * y + m.f - Y) < 1e-9);
      }
    }
});

test('every joint moves part of the shadow, for every figure', () => {
  for (const f of FIGURES) {
    const base = { ...DEFAULT_POSE, d: 4 };
    const rest = puppetMask(f.id, base);
    for (const k of ['arm', 'elbow', 'back', 'backElbow', 'head'] as const)
      for (const v of [1, 2])
        assert.ok(
          !equal(puppetMask(f.id, { ...base, [k]: v }), rest),
          `${f.id}: ${k}=${v} casts the same shadow as rest`
        );
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANK, WARMUP, puzzleForDay } from './bank.ts';
import { loadProfile, postInfo, recordSolve, validSlots } from './game.ts';
import { memoryKV } from './memkv.ts';
import { MAX_ACTIONS, UNDO_DEPTH, replay } from './moves.ts';
import { dayNumber, isSolved, type PuzzleDef, type Slot } from './puzzle.ts';
import { DEFAULT_POSE, isPose, type Pose } from './shadow.ts';
import { shareText } from './share.ts';
import { checkShadow, cleanTitle } from './ugc.ts';

/** the taps that walk a puzzle from its opening scene to its answer */
const honestTaps = (def: PuzzleDef): string[] => {
  const taps: string[] = [];
  def.offered.forEach((_, k) => {
    const from = def.start[k] ?? null;
    const to = def.solution[k] ?? null;
    if (!to) {
      if (from) taps.push(`${k}:chest`);
      return;
    }
    const cur: Pose = from ?? { ...DEFAULT_POSE };
    if (!from) taps.push(`${k}:place`);
    const step = (t: string, n: number) => {
      for (let i = 0; i < n; i++) taps.push(`${k}:${t}`);
    };
    step(to.x > cur.x ? 'right' : 'left', Math.abs(to.x - cur.x));
    step(to.d > cur.d ? 'near' : 'far', Math.abs(to.d - cur.d));
    const da = (to.a - cur.a + 8) % 8;
    if (da <= 4) step('tiltL', da);
    else step('tiltR', 8 - da);
    if (to.flip !== cur.flip) step('flip', 1);
    step('head', (to.head - cur.head + 3) % 3);
    step('shoulder', (to.arm - cur.arm + 3) % 3);
    step('elbow', (to.elbow - cur.elbow + 3) % 3);
    step('shoulder:back', (to.back - cur.back + 3) % 3);
    step('elbow:back', (to.backElbow - cur.backElbow + 3) % 3);
  });
  return taps;
};

// --- the server replays taps; the post's own count is never trusted ---------

test('every puzzle in the year can be solved by replaying honest taps', () => {
  for (const def of [WARMUP, ...BANK.puzzles]) {
    const r = replay(def, honestTaps(def));
    assert.ok(r.ok, `${def.id}: ${r.ok ? '' : r.reason}`);
    if (!r.ok) continue;
    assert.ok(isSolved(def, r.slots), `${def.id} not solved by its own answer`);
    assert.ok(r.moves >= def.par, `${def.id}: fewer moves than par`);
  }
});

test('a claim of fewer moves cannot reach the board', async () => {
  const def = BANK.puzzles[3]!;
  const taps = honestTaps(def);
  const r = replay(def, taps);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.moves, taps.length);
  const kv = memoryKV();
  const res = await recordSolve(kv, {
    postId: 't3_x',
    user: 'u',
    info: { day: 3, index: 3 },
    def,
    slots: r.slots,
    moves: r.moves,
    trail: r.trail,
  });
  assert.equal(res.moves, Math.max(def.par, taps.length));
});

test('malformed taps are refused', () => {
  const def = BANK.puzzles[0]!;
  for (const bad of [
    null,
    'abc',
    { 0: 'x' },
    [1],
    ['0:fly'],
    ['-1:left'],
    ['01:left'],
    ['1.5:left'],
    [`${def.offered.length}:left`],
    ['0:left:front'],
    ['0:left:back:x'],
    ['0:chest:back'],
    ['x'.repeat(30)],
    ['undo'],
    Array(MAX_ACTIONS + 1).fill('reset'),
  ])
    assert.equal(replay(def, bad).ok, false, JSON.stringify(bad).slice(0, 60));
});

test('taps that make no sense are refused', () => {
  // Monday's puzzle: only the front shoulder moves
  const def = BANK.puzzles[0]!;
  const onStage = def.start.findIndex((s) => s !== null);
  const inChest = def.start.findIndex((s) => s === null);
  assert.equal(replay(def, [`${onStage}:head`]).ok, false, 'head on a Monday');
  assert.equal(
    replay(def, [`${onStage}:elbow`]).ok,
    false,
    'elbow on a Monday'
  );
  assert.equal(replay(def, [`${onStage}:shoulder:back`]).ok, false, 'back arm');
  assert.equal(replay(def, [`${onStage}:place`]).ok, false, 'already standing');
  if (inChest >= 0) {
    assert.equal(replay(def, [`${inChest}:left`]).ok, false, 'tool on chest');
    assert.equal(
      replay(def, [`${inChest}:chest`]).ok,
      false,
      'already in chest'
    );
  }
  // walking off the end of the trunk
  const walkOff = Array.from({ length: 8 }, () => `${onStage}:left`);
  assert.equal(replay(def, walkOff).ok, false);
});

test('undo and reset replay exactly as the post does them', () => {
  const def = BANK.puzzles[0]!;
  const k = def.start.findIndex((s) => s !== null);
  const p = def.start[k]!;
  const dir = p.x > 0 ? 'left' : 'right';
  const back = dir === 'left' ? 'right' : 'left';
  // a move and its undo: two moves, back where it started
  const r1 = replay(def, [`${k}:${dir}`, 'undo']);
  assert.ok(r1.ok && r1.moves === 2);
  if (r1.ok) assert.deepEqual(r1.slots, def.start);
  // reset is free, and can itself be undone
  const r2 = replay(def, [`${k}:${dir}`, 'reset', 'undo']);
  assert.ok(r2.ok && r2.moves === 2);
  if (r2.ok) assert.notDeepEqual(r2.slots, def.start);
  // the post keeps UNDO_DEPTH scenes; one undo more than that is refused
  const there = Array.from({ length: 40 }, (_, i) =>
    i % 2 === 0 ? `${k}:${dir}` : `${k}:${back}`
  );
  const deep = [...there, ...there, ...Array(UNDO_DEPTH).fill('undo')];
  assert.ok(replay(def, deep).ok);
  assert.equal(replay(def, [...deep, 'undo']).ok, false);
});

// --- what other players can put into posts and comments ---------------------

test('scene names keep only plain words', () => {
  assert.equal(cleanTitle('**Bold** _move_ `code`'), 'Bold move code');
  assert.equal(cleanTitle('a\n\tb   c'), 'a b c');
  assert.equal(cleanTitle('Ｓｅｍａｒ'), 'Semar'); // full-width letters
  assert.equal(cleanTitle('x'.repeat(200)).length, 60);
  assert.equal(cleanTitle(42), '');
  assert.equal(
    cleanTitle('<img src=x onerror=alert(1)>'),
    'img src x onerror alert 1'
  );
  assert.equal(cleanTitle('😀 Semar'), 'Semar');
});

test('scene names with links or mentions are refused', () => {
  const owned = ['semar', 'gareng'];
  const ok = { offered: owned, slots: [{ ...DEFAULT_POSE, x: 1 }, null] };
  for (const title of [
    '[free](https://evil.example)',
    'visit www dot evil',
    'evil.com prize',
    'ask u/someone',
    'join r / mysub',
  ])
    assert.equal(checkShadow({ ...ok, title }, owned).ok, false, title);
  assert.equal(
    checkShadow({ ...ok, title: "Semar's dawn walk" }, owned).ok,
    true
  );
});

test('a comment never carries markdown from a title', () => {
  const t = shareText(
    { title: '[click](http://x) **loud**' },
    5,
    { moves: 9, par: 9, gold: true, slots: [] },
    1
  );
  assert.doesNotMatch(t.split('\n')[0]!.slice(2, -2), /[[\]()*_`]/);
});

// --- what the post sends is checked before use --------------------------------

test('poses from outside are checked field by field', () => {
  const good: Slot = { ...DEFAULT_POSE };
  assert.ok(isPose(good));
  for (const bad of [
    { ...good, x: 7 },
    { ...good, d: -1 },
    { ...good, a: 1.5 },
    { ...good, flip: 'yes' },
    { ...good, head: 3 },
    { ...good, arm: Number.NaN },
    { ...good, elbow: '1' },
    { x: 1 },
    null,
    [],
    'pose',
  ])
    assert.equal(isPose(bad), false, JSON.stringify(bad));
  const def = BANK.puzzles[0]!;
  assert.equal(validSlots(def, def.solution.slice(1)), false);
  assert.equal(validSlots(def, 'nope'), false);
});

test('broken saves fall back safely', async () => {
  const kv = memoryKV();
  await kv.set('profile:u', '{not json');
  const p = await loadProfile(kv, 'u');
  assert.equal(p.streak, 0);
  assert.deepEqual(p.scenes, []);
  await kv.set('post:t3_bad', '{"day":"x"}');
  const info = await postInfo(kv, 't3_bad', 4);
  assert.equal(info.day, 4);
});

// --- the calendar at its edges -------------------------------------------------

test('every day, far past or far future, has a puzzle', () => {
  for (const day of [-1000, -1, 0, 7, 8, 372, 373, 374, 739, 5000, 100_000]) {
    const def = puzzleForDay(day);
    assert.ok(def && def.offered.length > 0, `day ${day}`);
  }
  // leap day 2028 and New Year 2028 fall in the repeating year
  for (const date of ['2028-02-29', '2028-01-01', '2027-12-31'])
    assert.ok(puzzleForDay(dayNumber(Date.parse(`${date}T12:00:00Z`))));
});

test('a solve the same day twice changes nothing', async () => {
  const kv = memoryKV();
  const def = BANK.puzzles[1]!;
  const args = {
    postId: 't3_twice',
    user: 'u',
    info: { day: 1, index: 1 },
    def,
    slots: def.solution,
    moves: def.par,
  };
  const a = await recordSolve(kv, args);
  const b = await recordSolve(kv, { ...args, moves: def.par + 9 });
  assert.equal(b.moves, a.moves);
  assert.equal(b.streak, a.streak);
  assert.deepEqual(b.newCards, []);
});

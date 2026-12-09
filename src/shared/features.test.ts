import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANK } from './bank.ts';
import { leaders, monthPreview, previousOf, recordSolve } from './game.ts';
import { GH, GW } from './grid.ts';
import { memoryKV } from './memkv.ts';
import { ornamentShapes, ornamentsFor } from './ornaments.ts';
import { monthOf, toPublic } from './puzzle.ts';
import { shareText } from './share.ts';

test('every day is dressed as a scene, inside the screen', () => {
  for (const def of BANK.puzzles) {
    const p = toPublic(def);
    const orns = ornamentsFor(p);
    assert.ok(orns.length >= 3 && orns.length <= 7, `${p.id}: ${orns.length}`);
    assert.ok(
      orns.some((o) => o.far),
      `${p.id}: nothing far behind`
    );
    assert.deepEqual(ornamentsFor(p), orns, 'the same day, the same set');
    for (const s of ornamentShapes(orns, p.lamps))
      for (const poly of s.solids)
        for (let k = 0; k < poly.length; k += 2) {
          assert.ok(poly[k]! > -20 && poly[k]! < GW + 20, `${p.id} x`);
          assert.ok(poly[k + 1]! >= 0 && poly[k + 1]! <= GH, `${p.id} y`);
        }
  }
  // the kayon is planted at the right when a lakon opens
  const opening = ornamentsFor({ ...toPublic(BANK.puzzles[0]!), opens: true });
  const kayon = opening.find((o) => o.kind === 'gunungan');
  assert.ok(kayon && kayon.x > 150);
  // the story picks the pieces: a hall made to burn has a hall and fire
  const burn = ornamentsFor({
    ...toPublic(BANK.puzzles[0]!),
    title: 'A hall made to burn',
    scene: 'a grand hall that will catch like dry grass, then fire',
    setting: 'city',
  }).map((o) => o.kind);
  assert.ok(burn.includes('hall') && burn.includes('fire'), burn.join());
});

test('yesterday comes with today, never for the first day', () => {
  assert.equal(previousOf(BANK.puzzles[0]!), null);
  assert.equal(previousOf(BANK.puzzles[9]!)?.id, BANK.puzzles[8]!.id);
  // the card shows yesterday's scene, not today's answer
  assert.ok(!('solution' in (previousOf(BANK.puzzles[9]!) ?? {})));
});

test('solves feed the global boards and the seven nights', async () => {
  const kv = memoryKV();
  // days 7..13 are one calendar week (day 0 is a Monday)
  let last;
  for (let day = 7; day <= 13; day++) {
    const def = BANK.puzzles[day]!;
    last = await recordSolve(kv, {
      postId: `t3_${day}`,
      user: 'ana',
      info: { day, index: day },
      def,
      slots: def.solution,
      moves: def.par,
    });
    assert.equal(last.weekNights, day - 6);
    assert.equal(last.weekDone, day === 13);
  }
  await recordSolve(kv, {
    postId: 't3_7',
    user: 'budi',
    info: { day: 7, index: 7 },
    def: BANK.puzzles[7]!,
    slots: BANK.puzzles[7]!.solution,
    moves: BANK.puzzles[7]!.par + 9,
  });
  const b = await leaders(kv, 'budi', 13);
  assert.equal(b.week[0]!.name, 'ana');
  assert.equal(b.week[0]!.value, 7 * 20);
  assert.equal(b.streak[0]!.value, 7);
  assert.equal(b.me.week, 2);
  assert.ok(b.gold[0]!.value > 0);
});

test('practice days stay off the global boards', async () => {
  const kv = memoryKV();
  const def = BANK.puzzles[2]!;
  await recordSolve(kv, {
    postId: 't3_demo:practice',
    practice: true,
    user: 'ana',
    info: { day: 2, index: 2 },
    def,
    slots: def.solution,
    moves: def.par,
  });
  const b = await leaders(kv, 'ana', 2);
  assert.equal(b.week.length + b.streak.length + b.gold.length, 0);
});

test('the shared result dares a friend, without the answer', () => {
  const t = shareText(
    { title: 'x' },
    3,
    { moves: 12, par: 9, gold: false, slots: [] },
    1
  );
  assert.match(t, /Can you beat 12\?/);
  assert.doesNotMatch(t, /"x"|\d+,\s*\d+/);
});

test('the story never points at the wrong puppet or spoils what is next', async () => {
  const { figure } = await import('./figures.ts');

  const bad: string[] = [];
  for (const def of BANK.puzzles) {
    const decoys = def.offered.filter((id) => !def.cast.includes(id));
    for (const id of decoys) {
      const name = figure(id).name;
      if (new RegExp(`\b${name}\b`).test(def.scene))
        bad.push(`${def.id}: scene names decoy ${name}`);
    }
    if (/\b(Cast|Bring) (him|her|them)\b/.test(def.scene))
      bad.push(`${def.id}: scene gives an order`);
    const tale = def.tale;
    const words = tale.trim().split(/\s+/).length;
    if (words < 20 || words > 65) bad.push(`${def.id}: tale is ${words} words`);
    if (/\bNext (week|month)\b/.test(tale)) bad.push(`${def.id}: spoiler`);
    if (def.scene.split(/\s+/).length > 34)
      bad.push(`${def.id}: scene too long`);
  }
  assert.deepEqual(bad, []);
});

test('global boards at their edges', async () => {
  const kv = memoryKV();
  // nobody yet, or a logged-out viewer: empty boards, no rank, no crash
  const empty = await leaders(kv, null, 0);
  assert.deepEqual(
    [empty.week, empty.streak, empty.gold, empty.me],
    [[], [], [], { streak: null, gold: null, week: null }]
  );
  // a solve far over par still scores, never below the base points
  const def = BANK.puzzles[3]!;
  await recordSolve(kv, {
    postId: 't3_slow',
    user: 'slow',
    info: { day: 3, index: 3 },
    def,
    slots: def.solution,
    moves: def.par + 500,
  });
  const b = await leaders(kv, 'slow', 3);
  assert.equal(b.week[0]!.value, 10);
  // a new calendar week starts a new weekly board, the streak board stays
  const next = await leaders(kv, 'slow', 7);
  assert.equal(next.week.length, 0);
  assert.equal(next.streak[0]!.name, 'slow');
  // a wrong shadow never reaches any board
  await recordSolve(kv, {
    postId: 't3_wrong',
    user: 'cheat',
    info: { day: 4, index: 4 },
    def: BANK.puzzles[4]!,
    slots: BANK.puzzles[4]!.start,
    moves: 1,
  });
  const after = await leaders(kv, 'cheat', 4);
  assert.equal(after.me.week, null);
  assert.equal(after.me.streak, null);
});

test('seven nights does not count the same day twice or another week', async () => {
  const kv = memoryKV();
  const solve = (day: number, post: string) =>
    recordSolve(kv, {
      postId: post,
      user: 'u',
      info: { day, index: day },
      def: BANK.puzzles[day]!,
      slots: BANK.puzzles[day]!.solution,
      moves: BANK.puzzles[day]!.par,
    });
  await solve(8, 't3_a');
  const twice = await solve(8, 't3_b'); // same day, another post
  assert.equal(twice.weekNights, 1);
  // ...and its weekly points count once
  assert.equal((await leaders(kv, 'u', 8)).week[0]!.value, 20);
  const nextWeek = await solve(14, 't3_c');
  assert.equal(nextWeek.weekNights, 1);
  assert.equal(nextWeek.weekDone, false);
});

test('the last rank needs every pusaka, and Sundays have one lamp', async () => {
  const { RANKS, rankFor } = await import('./api.ts');
  const { PUSAKA } = await import('./pusaka.ts');
  const top = RANKS[RANKS.length - 1]!;
  assert.equal(top.min, PUSAKA.length);
  assert.equal(rankFor(PUSAKA.length - 1), 'Dalang Agung');
  assert.equal(rankFor(PUSAKA.length), 'Dalang Sejati');
  for (const p of BANK.puzzles) assert.equal(p.lamps, 1, p.id);
});

test('the demo month film holds past days of one month, never today', () => {
  const films = monthPreview(20);
  assert.ok(films.length > 0);
  for (const q of films) {
    assert.ok(q.day < 20);
    assert.equal(monthOf(q.day).key, monthOf(19).key);
    assert.equal(q.cast.length, q.poses.length);
  }
  assert.equal(films[films.length - 1]!.day, 19);
});

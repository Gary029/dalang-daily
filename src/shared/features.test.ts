import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANK } from './bank.ts';
import { leaders, previousOf, recordSolve } from './game.ts';
import { GH, GW } from './grid.ts';
import { memoryKV } from './memkv.ts';
import { ornamentShapes, ornamentsFor } from './ornaments.ts';
import { toPublic } from './puzzle.ts';
import { shareText } from './share.ts';

test('every day has two or three ornaments, inside the screen', () => {
  for (const def of BANK.puzzles) {
    const p = toPublic(def);
    const orns = ornamentsFor(p);
    const want = p.weekday >= 5 ? 3 : 2;
    assert.ok(
      orns.length >= 2 && orns.length <= want,
      `${p.id}: ${orns.length}`
    );
    assert.deepEqual(ornamentsFor(p), orns, 'the same day, the same set');
    for (const s of ornamentShapes(orns, p.lamps))
      for (const poly of s.solids)
        for (let k = 0; k < poly.length; k += 2) {
          assert.ok(poly[k]! > -20 && poly[k]! < GW + 20, `${p.id} x`);
          assert.ok(poly[k + 1]! >= 0 && poly[k + 1]! <= GH, `${p.id} y`);
        }
  }
  const opening = ornamentsFor({ ...toPublic(BANK.puzzles[0]!), opens: true });
  assert.equal(opening[0]!.kind, 'gunungan');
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

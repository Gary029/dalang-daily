/**
 * Checks the month files against the calendar rules (README.md here).
 * Run: node --experimental-strip-types scripts/year/check-year.ts [YYYY-MM ...]
 */
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PUSAKA } from '../../src/shared/pusaka.ts';
import { FIGURE_IDS, type MonthSpec } from './types.ts';

const dir = fileURLToPath(new URL('.', import.meta.url));
const only = process.argv.slice(2);
const files = readdirSync(dir)
  .filter((f) => /^\d{4}-\d{2}\.ts$/.test(f))
  .filter((f) => only.length === 0 || only.includes(f.slice(0, 7)));

/** cast size by getUTCDay (Sun..Sat): Mon/Tue 1, Wed-Fri 2, Sat/Sun 3 */
const CAST_BY_DAY = (d: Date) => [3, 1, 1, 2, 2, 2, 3][d.getUTCDay()]!;
const DECOYS: Record<number, [number, number]> = {
  0: [2, 2],
  1: [1, 1],
  2: [1, 2],
  3: [2, 2],
  4: [2, 2],
  5: [2, 3],
  6: [2, 2],
};
const SETTINGS = [
  'palace',
  'mountain',
  'forest',
  'sea',
  'camp',
  'village',
  'garden',
  'city',
  'heaven',
];
const words = (s: string) => s.trim().split(/\s+/).length;

const problems: string[] = [];
const seenPusaka = new Map<string, string>([
  // given in the November 23-29 prelude week (the original Bima Suci week)
  ...[
    'kayon',
    'rujakpolo',
    'pancanaka',
    'keris-cakil',
    'kentongan',
    'dadu',
    'tirta',
  ].map((id) => [id, 'the November prelude'] as [string, string]),
  ['blencong', 'the warm-up'],
]);
const used = new Set<string>();

for (const f of files) {
  const spec = (await import(pathToFileURL(dir + f).href)).default as MonthSpec;
  const [y, m] = spec.month.split('-').map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const expected: string[] = [];
  if (spec.month === '2026-12') expected.push('2026-11-30');
  for (let d = 1; d <= days; d++)
    expected.push(`${spec.month}-${String(d).padStart(2, '0')}`);
  const dates = spec.scenes.map((s) => s.date);
  const p = (msg: string) => problems.push(`${spec.month}: ${msg}`);
  if (JSON.stringify(dates) !== JSON.stringify(expected))
    p(
      `scenes must cover ${expected[0]}..${expected[expected.length - 1]} in order (got ${dates.length})`
    );
  const newIds = new Set(spec.newPusaka.map((q) => q.id));
  for (const q of spec.newPusaka) {
    if (PUSAKA.some((e) => e.id === q.id))
      p(`new pusaka ${q.id} clashes with an existing id`);
    if (q.owner && !(FIGURE_IDS as readonly string[]).includes(q.owner))
      p(`pusaka ${q.id}: unknown owner ${q.owner}`);
    if (words(q.story) < 30) p(`pusaka ${q.id}: story too short`);
  }
  spec.scenes.forEach((s, k) => {
    const d = new Date(`${s.date}T00:00:00Z`);
    const tag = `${s.date} "${s.title}"`;
    const last = k === spec.scenes.length - 1;
    if (s.title.length > 32) p(`${tag}: title over 32 chars`);
    if (words(s.tale) < 20 || words(s.tale) > 65)
      p(`${tag}: tale is ${words(s.tale)} words`);
    if (!SETTINGS.includes(s.setting)) p(`${tag}: bad setting ${s.setting}`);
    for (const id of [...s.cast, ...s.decoys])
      if (!(FIGURE_IDS as readonly string[]).includes(id))
        p(`${tag}: unknown figure ${id}`);
    if (
      new Set([...s.cast, ...s.decoys]).size !==
      s.cast.length + s.decoys.length
    )
      p(`${tag}: a puppet is both cast and decoy, or repeated`);
    const want = CAST_BY_DAY(d);
    if (s.cast.length !== want)
      p(`${tag}: cast ${s.cast.length}, want ${want} on this weekday`);
    const [lo, hi] = DECOYS[d.getUTCDay()]!;
    if (s.decoys.length < lo || s.decoys.length > hi)
      p(`${tag}: ${s.decoys.length} decoys, want ${lo}-${hi}`);
    const wantsPusaka = d.getUTCDay() === 0 || last;
    if (s.date === '2026-11-30') {
      if (s.pusaka) p(`${tag}: the prologue gives no pusaka`);
    } else if (wantsPusaka !== !!s.pusaka)
      p(`${tag}: ${wantsPusaka ? 'needs' : 'should not have'} a pusaka`);
    if (s.pusaka) {
      if (!newIds.has(s.pusaka) && !PUSAKA.some((e) => e.id === s.pusaka))
        p(`${tag}: unknown pusaka ${s.pusaka}`);
      const before = seenPusaka.get(s.pusaka);
      if (before) p(`${tag}: pusaka ${s.pusaka} already given on ${before}`);
      seenPusaka.set(s.pusaka, s.date);
    }
    s.cast.forEach((id) => used.add(id));
  });
  if (spec.sources.length < 2) p('list at least two sources');
}

if (only.length === 0)
  for (const id of FIGURE_IDS)
    if (!used.has(id)) problems.push(`${id} is never in a cast`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`ok: ${files.join(', ')}`);

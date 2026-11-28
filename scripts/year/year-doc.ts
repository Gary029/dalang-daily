/**
 * Writes docs/YEAR.md from the month files: each month's lakon, summary,
 * new pusaka and sources. Run: node --experimental-strip-types scripts/year/year-doc.ts
 */
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { MonthSpec } from './types.ts';

const dir = fileURLToPath(new URL('.', import.meta.url));
const months: MonthSpec[] = [];
for (const f of readdirSync(dir)
  .filter((f) => /^\d{4}-\d{2}\.ts$/.test(f))
  .sort())
  months.push((await import(pathToFileURL(dir + f).href)).default as MonthSpec);

const label = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

const out = [
  '# The story year',
  '',
  'One lakon a month, a scene a day, December 2026 to November 2027 (then the',
  'year repeats). Generated from `scripts/year/*.ts` by `scripts/year/year-doc.ts`.',
  '',
];
for (const m of months) {
  out.push(`## ${label(m.month)}: ${m.lakon}`, '', m.summary, '');
  const given = m.scenes.flatMap((s) => (s.pusaka ? [s.pusaka] : []));
  out.push(`Pusaka: ${given.join(', ')}.`, '', 'Sources:', '');
  for (const s of m.sources) out.push(`- [${s.title}](${s.url})`);
  out.push('');
}
writeFileSync(
  fileURLToPath(new URL('../../docs/YEAR.md', import.meta.url)),
  out.join('\n')
);
console.log(`docs/YEAR.md: ${months.length} months`);

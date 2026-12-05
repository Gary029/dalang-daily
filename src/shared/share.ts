import type { TodaySolve } from './api.ts';
import { dateLabel } from './puzzle.ts';

const TRAIL = ['⬛', '🟫', '🟧', '🟨'];

/** a title with every markdown and link character taken out */
const plain = (t: string) => t.replace(/[^\p{L}\p{N} .,!?'’:-]+/gu, ' ').trim();

/** A spoiler-free result: how it went, never where the puppets stood. */
export const shareText = (
  def: { title: string },
  day: number,
  s: TodaySolve,
  streak: number
): string => {
  const trail = (s.trail ?? []).map((v) => TRAIL[v] ?? TRAIL[0]).join('');
  const extras = [
    s.gold ? '🥇 gold' : '',
    s.hints ? `💡${s.hints}` : '',
    streak > 1 ? `🔥${streak}` : '',
  ].filter(Boolean);
  const lines = [
    `**Dalang #${day + 1} · ${dateLabel(day)} · ${plain(def.title)}**`,
    '',
    [`🪔 100% in ${s.moves} moves (par ${s.par})`, ...extras].join(' · '),
  ];
  if (trail) lines.push('', `${trail}✨`);
  lines.push(
    '',
    s.moves <= s.par
      ? `Par is the floor. Can you match it? Reply with yours.`
      : `Can you beat ${s.moves}? Reply with yours.`
  );
  return lines.join('\n');
};

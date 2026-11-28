import data from './bank.json' with { type: 'json' };
import type { PuzzleDef } from './puzzle.ts';

type Bank = { warmup: PuzzleDef; puzzles: PuzzleDef[] };

export const BANK: Bank = data as Bank;

export const WARMUP = BANK.warmup;

/** days before the year's calendar: the original Bima Suci week */
export const PRELUDE_DAYS = 7;

/**
 * The puzzle for a day: day 0 is Monday 23 Nov 2026; a week of prelude, then
 * a lakon a month from the 30 Nov prologue to 30 Nov 2027, then the year
 * repeats from the prologue.
 */
export const puzzleForDay = (day: number): PuzzleDef => {
  const n = BANK.puzzles.length;
  if (day < 0) return BANK.puzzles[0]!;
  if (day < n) return BANK.puzzles[day]!;
  return BANK.puzzles[
    PRELUDE_DAYS + ((day - PRELUDE_DAYS) % (n - PRELUDE_DAYS))
  ]!;
};

export const puzzleById = (id: string): PuzzleDef | undefined =>
  id === WARMUP.id ? WARMUP : BANK.puzzles.find((p) => p.id === id);

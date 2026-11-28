/**
 * The story calendar: one lakon per month, a scene a day. Each month lives in
 * scripts/year/<YYYY-MM>.ts and default-exports a MonthSpec. The puzzle
 * generator turns every scene into a solver-checked puzzle.
 */

/** where a scene happens (drawn faintly on the kelir, never scored) */
export type Setting =
  | 'palace'
  | 'mountain'
  | 'forest'
  | 'sea'
  | 'camp'
  | 'village'
  | 'garden'
  | 'city'
  | 'heaven';

/** every wayang a scene may use (cast or decoy) */
export const FIGURE_IDS = [
  // the first 19
  'semar',
  'gareng',
  'petruk',
  'bagong',
  'yudhistira',
  'bima',
  'arjuna',
  'nakula',
  'sadewa',
  'duryudana',
  'sengkuni',
  'guru',
  'dewaruci',
  'cakil',
  'buta',
  'rama',
  'sinta',
  'hanoman',
  'rahwana',
  // new for the year
  'kresna',
  'gatotkaca',
  'karna',
  'durna',
  'drupadi',
  'kunti',
  'dursasana',
  'lesmana',
  'kumbakarna',
  'wibisana',
  'abimanyu',
  'sugriwa',
] as const;
export type FigureId = (typeof FIGURE_IDS)[number];

export type ScenePlan = {
  /** the day it plays, UTC, YYYY-MM-DD */
  date: string;
  /** at most 32 characters */
  title: string;
  /** one or two sentences shown while you play: what is happening now */
  scene: string;
  /** the chapter told after the solve, 25-60 words, ending on tomorrow's hook */
  tale: string;
  /** the wayang in the answer (see the cast-size rules in README of this folder) */
  cast: FigureId[];
  /** puppets offered in the chest that do not belong */
  decoys: FigureId[];
  setting: Setting;
  /** on Sundays and on the month's last day: the heirloom this scene gives */
  pusaka?: string;
};

/** a new heirloom introduced by a month (existing ones are in src/shared/pusaka.ts) */
export type PusakaPlan = {
  id: string;
  name: string;
  /** a figure id, or '' when it belongs to no one in our cast */
  owner: FigureId | '';
  /** 3-5 sentences: what it is, whose, how it appears in the lakon */
  story: string;
  source: string;
};

export type MonthSpec = {
  /** YYYY-MM */
  month: string;
  lakon: string;
  /** one or two sentences for the book and the film's title card */
  summary: string;
  scenes: ScenePlan[];
  newPusaka: PusakaPlan[];
  /** where the story was checked (title and URL) */
  sources: { title: string; url: string }[];
};

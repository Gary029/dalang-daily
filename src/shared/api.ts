import type { PuzzlePublic, Setting, Slot } from './puzzle.ts';
import type { Pose } from './shadow.ts';

export type CardGrade = 'card' | 'gold';

export type Profile = {
  streak: number;
  bestStreak: number;
  lastDay: number | null;
  cards: Record<string, CardGrade>;
  warmupDone: boolean;
  solves: number;
  /** lamp oil: earned with gold, burned to keep a streak across missed days */
  oil: number;
  /** wayang met in a solved scene (for the book) */
  met: Record<string, true>;
  /** puzzle ids whose story chapter is unlocked (for the book) */
  read: string[];
  /** your own solved scenes, newest last, for the lakon and monthly films */
  scenes: SceneShot[];
  /** this calendar week (day / 7) and which of its days you solved */
  week: { n: number; days: number[] };
  /** weeks with all seven nights solved */
  fullWeeks: number;
  /** earned titles, e.g. "Dalang of the month · December 2026" */
  titles: string[];
};

/** one solved scene as you posed it (only your own answer, never the bank's) */
export type SceneShot = {
  day: number;
  id: string;
  cast: string[];
  poses: Pose[];
  lamps: number;
  setting: Setting;
};

/** how many past scenes a profile keeps (about two months) */
export const MAX_SCENES = 70;

export const MAX_OIL = 3;

/** one row of a post's leaderboard */
export type BoardRow = { name: string; moves: number; gold: boolean };

/** what the feed card and result card show about tomorrow, without spoiling it */
export type Tomorrow = { figure: string; lakon: string; level: string };

export type TodaySolve = {
  moves: number;
  par: number;
  gold: boolean;
  slots: Slot[];
  /** how close each move came (0..3), for the spoiler-free share card */
  trail?: number[];
  hints?: number;
};

export type TodayResponse = {
  type: 'today';
  username: string | null;
  postId: string;
  day: number;
  dateLabel: string;
  puzzle: PuzzlePublic;
  warmup: PuzzlePublic;
  profile: Profile;
  solved: TodaySolve | null;
  /** the scene's wayang, only once this player has solved it */
  sceneCards: string[];
  hints: string[];
  players: number;
  solvers: number;
  subredditName: string | null;
  /** the story chapter, once solved */
  tale: string | null;
  tomorrow: Tomorrow;
  board: BoardRow[];
  myRank: number | null;
  /** who made this shadow, on a player-made post */
  author: string | null;
  /** on the start-here post: a week of past days to try, Monday to Sunday */
  practice: PuzzlePublic[];
  /** yesterday's scene in the same calendar, for the "Previously" card */
  previously: PuzzlePublic | null;
  /**
   * on the start-here post: this month's past days as the answers cast them,
   * so a judge can watch a whole month's film without playing a month
   */
  monthPreview: SceneShot[];
};

export type HintResponse = { type: 'hint'; hints: string[] };

/** the taps you made, replayed by the server (see src/shared/moves.ts) */
export type SolveRequest = {
  puzzleId: string;
  actions: string[];
};

export type SolveResponse = {
  type: 'solve';
  ok: boolean;
  message?: string;
  moves: number;
  par: number;
  gold: boolean;
  streak: number;
  newCards: string[];
  /** the wayang this scene gives (sent only after the shadow is matched) */
  sceneCards: string[];
  cards: Record<string, CardGrade>;
  players: number;
  solvers: number;
  rank: string;
  tale: string | null;
  oil: number;
  /** oil burned by this solve to save the streak */
  oilUsed: number;
  board: BoardRow[];
  myRank: number | null;
  /** the book after this solve */
  met: Record<string, true>;
  read: string[];
  scenes: SceneShot[];
  /** this solve finished all seven nights of the week */
  weekDone: boolean;
  /** nights of this week solved, 0..7 */
  weekNights: number;
};

export type ShareResponse = {
  type: 'share';
  ok: boolean;
  message: string;
  text: string;
};

export type CreateResponse = {
  type: 'create';
  ok: boolean;
  message: string;
  /** the new post, to open it */
  url?: string;
};

export type ErrorResponse = { status: 'error'; message: string };

// --- ranks, shared so the post and the flair agree ------------------------------

export const RANKS = [
  { name: 'Penonton', min: 0, note: 'one who watches' },
  { name: 'Dalang Muda', min: 3, note: 'young puppeteer' },
  { name: 'Dalang Agung', min: 10, note: 'great puppeteer' },
  /** every pusaka of the year (features.test checks it is PUSAKA.length) */
  { name: 'Dalang Sejati', min: 69, note: 'true dalang, the whole book' },
] as const;

export const rankFor = (cards: number): string => {
  let r: string = RANKS[0].name;
  for (const k of RANKS) if (cards >= k.min) r = k.name;
  return r;
};

export const emptyProfile = (): Profile => ({
  streak: 0,
  bestStreak: 0,
  lastDay: null,
  cards: {},
  warmupDone: false,
  solves: 0,
  oil: 0,
  met: {},
  read: [],
  scenes: [],
  week: { n: -1, days: [] },
  fullWeeks: 0,
  titles: [],
});

/** one row of the global boards */
export type LeaderRow = { name: string; value: number };

export type LeadersResponse = {
  type: 'leaders';
  /** best streak ever */
  streak: LeaderRow[];
  /** gold pusaka held */
  gold: LeaderRow[];
  /** this week's points: 10 a solve, +5 for gold, up to +5 for few moves */
  week: LeaderRow[];
  me: { streak: number | null; gold: number | null; week: number | null };
};

/** points one solve adds to the weekly board */
export const weekPoints = (moves: number, par: number, gold: boolean): number =>
  10 + (gold ? 5 : 0) + Math.max(0, 5 - Math.max(0, moves - par));

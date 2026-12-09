import {
  MAX_OIL,
  MAX_SCENES,
  emptyProfile,
  rankFor,
  type BoardRow,
  type LeadersResponse,
  weekPoints,
  type Tomorrow,
  type CardGrade,
  type Profile,
  type SceneShot,
  type SolveResponse,
  type TodayResponse,
  type TodaySolve,
} from './api.ts';
import {
  WARMUP,
  PRELUDE_DAYS,
  puzzleById,
  puzzleForDay,
  BANK,
} from './bank.ts';
import {
  LEVELS,
  dateLabel,
  monthOf,
  hintsFor,
  isSolved,
  toPublic,
  type PuzzleDef,
  type PuzzlePublic,
  type Slot,
} from './puzzle.ts';
import { isPose } from './shadow.ts';

/** The slice of Devvit's Redis client this game uses (an in-memory one backs the tests). */
export type KV = {
  get(key: string): Promise<string | undefined | null>;
  set(key: string, value: string): Promise<unknown>;
  hGet(key: string, field: string): Promise<string | undefined | null>;
  hSet(key: string, fields: Record<string, string>): Promise<unknown>;
  hLen(key: string): Promise<number>;
  zAdd(
    key: string,
    ...members: { member: string; score: number }[]
  ): Promise<unknown>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options: { by: 'rank' }
  ): Promise<{ member: string; score: number }[]>;
  zRank(key: string, member: string): Promise<number | undefined>;
};

/** which puzzle a post shows: a bank day, or a player-made shadow (`ugc`) */
export type PostInfo = {
  day: number;
  index: number;
  ugc?: string;
  /** the start-here post: it also offers the practice week */
  demo?: boolean;
};

const k = {
  ugc: (id: string) => `ugc:${id}`,
  ugcWeek: (week: number) => `ugcweek:${week}`,
  post: (postId: string) => `post:${postId}`,
  profile: (user: string) => `profile:${user}`,
  players: (postId: string) => `players:${postId}`,
  solvers: (postId: string) => `solvers:${postId}`,
  hints: (postId: string) => `hints:${postId}`,
  board: (postId: string) => `board:${postId}`,
  ugcMonth: (month: string) => `ugcmonth:${month}`,
  leadStreak: 'lead:streak',
  leadGold: 'lead:gold',
  leadWeek: (week: number) => `lead:week:${week}`,
  weekPts: (week: number) => `weekpts:${week}`,
};

/** the global boards: highest first (scores are stored negative) */
export const leaders = async (
  kv: KV,
  user: string | null,
  day: number
): Promise<LeadersResponse> => {
  const week = Math.floor(day / 7);
  const top = async (key: string) =>
    (await kv.zRange(key, 0, 9, { by: 'rank' })).map((r) => ({
      name: r.member,
      value: -r.score,
    }));
  const mine = async (key: string) => {
    if (!user) return null;
    const r = await kv.zRank(key, user);
    return r === undefined || r === null ? null : r + 1;
  };
  const [streak, gold, wk, ms, mg, mw] = await Promise.all([
    top(k.leadStreak),
    top(k.leadGold),
    top(k.leadWeek(week)),
    mine(k.leadStreak),
    mine(k.leadGold),
    mine(k.leadWeek(week)),
  ]);
  return {
    type: 'leaders',
    streak,
    gold,
    week: wk,
    me: { streak: ms, gold: mg, week: mw },
  };
};

const goldCount = (cards: Record<string, CardGrade>) =>
  Object.values(cards).filter((g) => g === 'gold').length;

/** after a calendar solve: the global boards */
const updateLeaders = async (
  kv: KV,
  user: string,
  day: number,
  profile: Profile,
  points: number
) => {
  const week = Math.floor(day / 7);
  // one day scores once, however many posts show it
  const scored = await kv.hGet(k.weekPts(week), `${user}:${day}`);
  if (!scored) {
    const had = Number((await kv.hGet(k.weekPts(week), user)) ?? 0) || 0;
    await kv.hSet(k.weekPts(week), {
      [user]: String(had + points),
      [`${user}:${day}`]: '1',
    });
    await kv.zAdd(k.leadWeek(week), { member: user, score: -(had + points) });
  }
  await kv.zAdd(k.leadStreak, { member: user, score: -profile.bestStreak });
  await kv.zAdd(k.leadGold, {
    member: user,
    score: -goldCount(profile.cards),
  });
};

/** player-made shadows posted in a month, for the month's vote */
export const addUgcMonthPost = (kv: KV, month: string, postId: string) =>
  kv.zAdd(k.ugcMonth(month), { member: postId, score: Date.now() });

export const ugcPostsOfMonth = async (kv: KV, month: string) =>
  (await kv.zRange(k.ugcMonth(month), 0, -1, { by: 'rank' })).map(
    (m) => m.member
  );

/** give a player a title (kept in their profile, shown in their flair) */
export const awardTitle = async (kv: KV, user: string, title: string) => {
  const p = await loadProfile(kv, user);
  if (!p.titles.includes(title)) p.titles = [...p.titles, title].slice(-12);
  await saveProfile(kv, user, p);
  return p;
};

export const savePostInfo = async (kv: KV, postId: string, info: PostInfo) => {
  await kv.set(k.post(postId), JSON.stringify(info));
};

export const postInfo = async (
  kv: KV,
  postId: string,
  today: number
): Promise<PostInfo> => {
  const raw = await kv.get(k.post(postId));
  if (raw) {
    try {
      const v = JSON.parse(raw) as Partial<PostInfo>;
      if (typeof v.day === 'number' && typeof v.index === 'number')
        return typeof v.ugc === 'string'
          ? { day: v.day, index: v.index, ugc: v.ugc }
          : v.demo === true
            ? { day: v.day, index: v.index, demo: true }
            : { day: v.day, index: v.index };
    } catch {
      /* fall through */
    }
  }
  return { day: today, index: BANK.puzzles.indexOf(puzzleForDay(today)) };
};

/**
 * The start-here post. Posts made before the flag existed are recognised by
 * showing Monday's puzzle (index 0) on a later day.
 */
export const isDemoPost = (info: PostInfo): boolean =>
  info.demo === true || (!info.ugc && info.index === 0 && info.day !== 0);

/**
 * The practice week on the start-here post: the prelude week, Monday to
 * Sunday, already past, so judges and new players can try every weekday's
 * rules without spoiling a future puzzle.
 */
export const PRACTICE: PuzzleDef[] = BANK.puzzles.slice(0, PRELUDE_DAYS);

export const practiceOf = (info: PostInfo, id: string): PuzzleDef | null =>
  isDemoPost(info) ? (PRACTICE.find((p) => p.id === id) ?? null) : null;

export const puzzleOfPost = (info: PostInfo): PuzzleDef =>
  BANK.puzzles[info.index] ?? puzzleForDay(info.day);

/** a player-made shadow, kept by its id */
export type UgcPuzzle = PuzzleDef & { author: string; created: number };

export const isUgc = (def: PuzzleDef): boolean => def.id.startsWith('u-');

export const saveUgc = (kv: KV, p: UgcPuzzle) =>
  kv.set(k.ugc(p.id), JSON.stringify(p));

export const loadUgc = async (
  kv: KV,
  id: string
): Promise<UgcPuzzle | null> => {
  const raw = await kv.get(k.ugc(id));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UgcPuzzle;
  } catch {
    return null;
  }
};

/** the puzzle a post shows (bank or player-made) */
export const loadPuzzle = async (kv: KV, info: PostInfo): Promise<PuzzleDef> =>
  (info.ugc ? await loadUgc(kv, info.ugc) : null) ?? puzzleOfPost(info);

/** player-made shadows posted in a week, by post id, for Sunday's pick */
export const addUgcPost = (kv: KV, week: number, postId: string) =>
  kv.zAdd(k.ugcWeek(week), { member: postId, score: Date.now() });

export const ugcPostsOfWeek = async (kv: KV, week: number) =>
  (await kv.zRange(k.ugcWeek(week), 0, -1, { by: 'rank' })).map(
    (m) => m.member
  );

export const loadProfile = async (kv: KV, user: string): Promise<Profile> => {
  const raw = await kv.get(k.profile(user));
  if (!raw) return emptyProfile();
  try {
    return { ...emptyProfile(), ...(JSON.parse(raw) as Partial<Profile>) };
  } catch {
    return emptyProfile();
  }
};

const saveProfile = (kv: KV, user: string, p: Profile) =>
  kv.set(k.profile(user), JSON.stringify(p));

export const markPlayer = async (kv: KV, postId: string, user: string) => {
  if (!(await kv.hGet(k.players(postId), user)))
    await kv.hSet(k.players(postId), { [user]: '1' });
};

export const counts = async (kv: KV, postId: string) => ({
  players: await kv.hLen(k.players(postId)),
  solvers: await kv.hLen(k.solvers(postId)),
});

export const solveOf = async (
  kv: KV,
  postId: string,
  user: string
): Promise<TodaySolve | null> => {
  const raw = await kv.hGet(k.solvers(postId), user);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TodaySolve;
  } catch {
    return null;
  }
};

export const hintsUsed = async (
  kv: KV,
  postId: string,
  user: string
): Promise<number> => Number((await kv.hGet(k.hints(postId), user)) ?? 0);

export const revealHint = async (
  kv: KV,
  postId: string,
  user: string,
  def: PuzzleDef
): Promise<string[]> => {
  const all = hintsFor(def);
  const used = Math.min(all.length, (await hintsUsed(kv, postId, user)) + 1);
  await kv.hSet(k.hints(postId), { [user]: String(used) });
  return all.slice(0, used);
};

export const shownHints = async (
  kv: KV,
  postId: string,
  user: string,
  def: PuzzleDef
) => hintsFor(def).slice(0, await hintsUsed(kv, postId, user));

/** Checks a claimed answer against the puzzle (never trusts the post). */
export const validSlots = (def: PuzzleDef, slots: unknown): slots is Slot[] =>
  Array.isArray(slots) &&
  slots.length === def.offered.length &&
  slots.every((s) => s === null || isPose(s));

/** a lakon is complete when every pusaka of its week is in the book */
export const completedSets = (cards: Record<string, CardGrade>): string[] => {
  const lakons = [...new Set(BANK.puzzles.map((p) => p.lakon))];
  return lakons.filter((l) =>
    BANK.puzzles
      .filter((p) => p.lakon === l)
      .every((p) => p.cards.every((c) => cards[c]))
  );
};

export const flairText = (
  cards: Record<string, CardGrade>,
  extra: { fullWeeks?: number; titles?: string[] } = {}
): string => {
  const n = Object.keys(cards).length;
  const sets = completedSets(cards).length;
  const champ = (extra.titles ?? []).some((t) => t.startsWith('Dalang of'));
  return [
    champ ? '🏆' : '',
    `${rankFor(n)} · ${n} pusaka`,
    sets > 0 ? ` · ${sets} gunungan` : '',
    extra.fullWeeks ? ` · ${extra.fullWeeks}×7 nights` : '',
  ]
    .join('')
    .trim()
    .slice(0, 64);
};

/** fewest moves first, then whoever solved first */
const boardScore = (moves: number, order: number) => moves * 100_000 + order;

export const board = async (
  kv: KV,
  postId: string,
  user: string | null
): Promise<{ board: BoardRow[]; myRank: number | null }> => {
  const top = await kv.zRange(k.board(postId), 0, 4, { by: 'rank' });
  const rows: BoardRow[] = [];
  for (const t of top) {
    const s = await solveOf(kv, postId, t.member);
    rows.push({
      name: t.member,
      moves: Math.floor(t.score / 100_000),
      gold: !!s?.gold,
    });
  }
  const r = user ? await kv.zRank(k.board(postId), user) : undefined;
  return {
    board: rows,
    myRank: r === undefined || r === null ? null : r + 1,
  };
};

const recordOnBoard = async (
  kv: KV,
  postId: string,
  user: string,
  record: TodaySolve
) => {
  await kv.hSet(k.solvers(postId), { [user]: JSON.stringify(record) });
  const order = await kv.hLen(k.solvers(postId));
  await kv.zAdd(k.board(postId), {
    member: user,
    score: boardScore(record.moves, order),
  });
};

/** tomorrow's newcomer, as a silhouette to wonder about */
export const tomorrowOf = (info: PostInfo): Tomorrow => {
  const today = info.ugc ? puzzleForDay(info.day) : puzzleOfPost(info);
  const next = puzzleForDay(info.day + 1);
  return {
    figure: next.cast.find((c) => !today.cast.includes(c)) ?? next.cast[0]!,
    lakon: next.lakon,
    level: LEVELS[next.weekday]!,
  };
};

/** a share-card trail: one value 0..3 per move, at most 60 */
export const cleanTrail = (t: unknown): number[] =>
  Array.isArray(t)
    ? t
        .slice(0, 60)
        .filter((v): v is number => Number.isInteger(v) && v >= 0 && v <= 3)
    : [];

/**
 * Records a solve: cards (gold at par with no hints), streak, counts.
 * A second solve of the same post changes nothing.
 */
export const recordSolve = async (
  kv: KV,
  args: {
    postId: string;
    user: string;
    info: PostInfo;
    def: PuzzleDef;
    slots: Slot[];
    moves: number;
    trail?: number[] | undefined;
    /** a practice day on the start-here post: the book fills, nothing else */
    practice?: boolean;
  }
): Promise<SolveResponse> => {
  const { postId, user, info, def, slots } = args;
  const moves = Math.max(def.par, Math.floor(args.moves));
  const profile = await loadProfile(kv, user);
  const base = { type: 'solve' as const, par: def.par };
  if (!isSolved(def, slots)) {
    const c = await counts(kv, postId);
    return {
      ...base,
      ok: false,
      message: 'That shadow does not match yet.',
      moves,
      gold: false,
      streak: profile.streak,
      newCards: [],
      sceneCards: [],
      cards: profile.cards,
      rank: rankFor(Object.keys(profile.cards).length),
      tale: null,
      oil: profile.oil,
      oilUsed: 0,
      board: [],
      myRank: null,
      met: profile.met,
      read: profile.read,
      scenes: profile.scenes,
      weekDone: false,
      weekNights: 0,
      ...c,
    };
  }
  const isWarmup = def.id === WARMUP.id;
  const prior = isWarmup ? null : await solveOf(kv, postId, user);
  const hints = isWarmup ? 0 : await hintsUsed(kv, postId, user);
  const gold = moves <= def.par && hints === 0;
  const newCards: string[] = [];
  let oilUsed = 0;
  let weekDone = false;
  if (!prior) {
    for (const id of def.cards) {
      const had = profile.cards[id];
      if (!had || (gold && had === 'card')) {
        profile.cards[id] = gold ? 'gold' : 'card';
        newCards.push(id);
      }
    }
    // the book: who you met, which chapters you can read
    for (const id of def.cast) profile.met[id] = true;
    if (def.tale && !profile.read.includes(def.id)) profile.read.push(def.id);
    // keep the scene as you posed it, for the films (story days only)
    if (!isWarmup && !isUgc(def)) {
      const placed = def.offered.flatMap((id, k) => {
        const pose = slots[k];
        return pose ? [{ id, pose }] : [];
      });
      profile.scenes = [
        ...(profile.scenes ?? []).filter((q) => q.day !== info.day),
        {
          day: info.day,
          id: def.id,
          cast: placed.map((q) => q.id),
          poses: placed.map((q) => q.pose),
          lamps: def.lamps,
          setting: def.setting,
        },
      ]
        .sort((a, b) => a.day - b.day)
        .slice(-MAX_SCENES);
    }
    if (isWarmup) {
      profile.warmupDone = true;
    } else if (args.practice) {
      // remembered so it can't be solved twice, but no streak, oil or board
      await kv.hSet(k.solvers(postId), {
        [user]: JSON.stringify({ moves, par: def.par, gold, slots }),
      });
    } else if (isUgc(def)) {
      // a player-made shadow: on its board, but no cards, streak or oil
      await recordOnBoard(kv, postId, user, {
        moves,
        par: def.par,
        gold,
        slots,
        trail: cleanTrail(args.trail),
        hints,
      });
    } else {
      const last = profile.lastDay;
      const missed = last === null ? 0 : info.day - last - 1;
      if (last === null) profile.streak = 1;
      else if (missed === 0) profile.streak += 1;
      else if (missed > 0 && missed <= MAX_OIL && profile.oil >= missed) {
        // the lamp burned through the nights you missed
        profile.oil -= missed;
        oilUsed = missed;
        profile.streak += 1;
      } else if (missed > 0) profile.streak = 1;
      // missed < 0: an older post, or today's again; the streak stands
      if (gold) profile.oil = Math.min(MAX_OIL, profile.oil + 1);
      profile.lastDay = Math.max(last ?? info.day, info.day);
      profile.bestStreak = Math.max(profile.bestStreak, profile.streak);
      profile.solves += 1;
      // seven nights: every day of this calendar week (Monday to Sunday)
      const wk = Math.floor(info.day / 7);
      if (profile.week.n !== wk) profile.week = { n: wk, days: [] };
      const wd = ((info.day % 7) + 7) % 7;
      if (!profile.week.days.includes(wd)) {
        profile.week.days = [...profile.week.days, wd].sort();
        if (profile.week.days.length === 7) {
          profile.fullWeeks += 1;
          weekDone = true;
        }
      }
      await updateLeaders(
        kv,
        user,
        info.day,
        profile,
        weekPoints(moves, def.par, gold)
      );
      await recordOnBoard(kv, postId, user, {
        moves,
        par: def.par,
        gold,
        slots,
        trail: cleanTrail(args.trail),
        hints,
      });
    }
    await saveProfile(kv, user, profile);
  }
  const c = await counts(kv, postId);
  return {
    ...base,
    ok: true,
    moves: prior?.moves ?? moves,
    gold: prior?.gold ?? gold,
    streak: profile.streak,
    newCards,
    sceneCards: [...def.cards],
    cards: profile.cards,
    rank: rankFor(Object.keys(profile.cards).length),
    tale: def.tale || null,
    oil: profile.oil,
    oilUsed,
    met: profile.met,
    read: profile.read,
    scenes: profile.scenes,
    weekDone,
    weekNights:
      profile.week.n === Math.floor(info.day / 7)
        ? profile.week.days.length
        : 0,
    ...(isWarmup || args.practice
      ? { board: [], myRank: null }
      : await board(kv, postId, user)),
    ...c,
  };
};

export { shareText } from './share.ts';

/** Everything the post needs when it opens (the server and local play share this). */
export const todayFor = async (
  kv: KV,
  a: {
    postId: string;
    user: string | null;
    info: PostInfo;
    peek: boolean;
    subredditName: string | null;
    /** the calendar day now (a demo post's info.day is its own) */
    today: number;
  }
): Promise<TodayResponse> => {
  const { postId, user, info } = a;
  const def = await loadPuzzle(kv, info);
  if (user && !a.peek) await markPlayer(kv, postId, user);
  const [profile, solved, hints, n, b] = await Promise.all([
    user ? loadProfile(kv, user) : Promise.resolve(emptyProfile()),
    user ? solveOf(kv, postId, user) : Promise.resolve(null),
    user ? shownHints(kv, postId, user, def) : Promise.resolve([]),
    counts(kv, postId),
    board(kv, postId, user),
  ]);
  const ugc = info.ugc ? await loadUgc(kv, info.ugc) : null;
  return {
    type: 'today',
    username: user,
    postId,
    day: info.day,
    dateLabel: dateLabel(info.day),
    puzzle: toPublic(def),
    warmup: toPublic(WARMUP),
    profile,
    solved,
    sceneCards: solved ? [...def.cards] : [],
    hints,
    players: n.players,
    solvers: n.solvers,
    subredditName: a.subredditName,
    tale: solved ? def.tale || null : null,
    tomorrow: tomorrowOf(info),
    board: b.board,
    myRank: b.myRank,
    author: ugc?.author ?? null,
    practice: isDemoPost(info) ? PRACTICE.map(toPublic) : [],
    previously: previousOf(def),
    monthPreview: isDemoPost(info) ? monthPreview(a.today) : [],
  };
};

/**
 * Every past day of the month so far (the month before, on the 1st), posed
 * as the answer. Past answers are no secret, and today's is never included.
 */
export const monthPreview = (today: number): SceneShot[] => {
  const key = monthOf(today - 1).key;
  const out: SceneShot[] = [];
  for (let day = today - 1; day >= 0 && monthOf(day).key === key; day--) {
    const def = puzzleForDay(day);
    const placed = def.offered.flatMap((id, k) => {
      const pose = def.solution[k];
      return pose ? [{ id, pose }] : [];
    });
    out.unshift({
      day,
      id: def.id,
      cast: placed.map((q) => q.id),
      poses: placed.map((q) => q.pose),
      lamps: def.lamps,
      setting: def.setting,
    });
  }
  return out;
};

export { puzzleById };

/** the scene before this one in the calendar (none for player-made shadows) */
export const previousOf = (def: PuzzleDef): PuzzlePublic | null => {
  if (isUgc(def) || def.index <= 0) return null;
  const prev = BANK.puzzles[def.index - 1];
  return prev ? toPublic(prev) : null;
};

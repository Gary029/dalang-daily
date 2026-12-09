import { Hono, type Context } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import type {
  CreateResponse,
  ErrorResponse,
  HintResponse,
  LeadersResponse,
  ShareResponse,
  SolveRequest,
  SolveResponse,
  TodayResponse,
} from '../../shared/api.ts';
import { WARMUP } from '../../shared/bank.ts';
import { dayNumber, monthOf } from '../../shared/puzzle.ts';
import {
  addUgcMonthPost,
  addUgcPost,
  flairText,
  leaders,
  loadProfile,
  loadPuzzle,
  postInfo,
  practiceOf,
  recordSolve,
  revealHint,
  saveUgc,
  shareText,
  solveOf,
  todayFor,
  type KV,
} from '../../shared/game.ts';
import { memoryKV } from '../../shared/memkv.ts';
import { replay } from '../../shared/moves.ts';
import {
  checkShadow,
  newUgcId,
  toUgc,
  type CreateRequest,
} from '../../shared/ugc.ts';
import { createUgcPost } from '../core/post.ts';

export const api = new Hono();

const kv: KV = redis;

const fail = (message: string): ErrorResponse => ({ status: 'error', message });

const today = () => dayNumber(Date.now());

/** a JSON object body, or null when it is missing, too big or not JSON */
const readBody = async <T>(c: Context): Promise<T | null> => {
  const len = Number(c.req.header('content-length') ?? 0);
  if (len > 64_000) return null;
  try {
    const v: unknown = await c.req.json();
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : null;
  } catch {
    return null;
  }
};

api.get('/today', async (c) => {
  const { postId } = context;
  if (!postId) return c.json(fail('postId missing'), 400);
  try {
    const [username, info] = await Promise.all([
      reddit.getCurrentUsername(),
      postInfo(kv, postId, today()),
    ]);
    return c.json<TodayResponse>(
      await todayFor(kv, {
        postId,
        user: username ?? null,
        info,
        peek: !!c.req.query('peek'),
        subredditName: context.subredditName ?? null,
        today: today(),
      })
    );
  } catch (error) {
    console.error('today failed', error);
    return c.json(fail("Could not load today's shadow"), 500);
  }
});

/** the global boards: best streak, gold pusaka, this week's points */
api.get('/leaders', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    return c.json<LeadersResponse>(
      await leaders(kv, username ?? null, today())
    );
  } catch (error) {
    console.error('leaders failed', error);
    return c.json(fail('Could not load the boards'), 500);
  }
});

api.post('/hint', async (c) => {
  const { postId } = context;
  if (!postId) return c.json(fail('postId missing'), 400);
  const username = await reddit.getCurrentUsername();
  const def = await loadPuzzle(kv, await postInfo(kv, postId, today()));
  if (!username) return c.json<HintResponse>({ type: 'hint', hints: [] });
  return c.json<HintResponse>({
    type: 'hint',
    hints: await revealHint(kv, postId, username, def),
  });
});

api.post('/solve', async (c) => {
  const { postId, subredditName } = context;
  if (!postId) return c.json(fail('postId missing'), 400);
  const body = await readBody<SolveRequest>(c);
  if (!body || typeof body.puzzleId !== 'string')
    return c.json(fail('Bad request'), 400);
  const posted = await postInfo(kv, postId, today());
  const practice = practiceOf(posted, body.puzzleId);
  const def =
    body.puzzleId === WARMUP.id
      ? WARMUP
      : (practice ?? (await loadPuzzle(kv, posted)));
  if (body.puzzleId !== def.id)
    return c.json(fail('This post shows a different puzzle'), 400);
  // a practice day keeps its own record and its own day, for the book
  const info = practice ? { day: def.index, index: def.index } : posted;
  const recordKey = practice ? `${postId}:practice:${def.id}` : postId;
  // never trust the post's count: replay its taps from the opening scene
  const played = replay(def, body.actions);
  if (!played.ok) return c.json(fail(`Bad moves: ${played.reason}`), 400);
  const username = await reddit.getCurrentUsername();
  // logged-out players still see their result, nothing is kept
  const store = username ? kv : memoryKV();
  const res = await recordSolve(store, {
    postId: recordKey,
    practice: !!practice,
    user: username ?? 'guest',
    info,
    def,
    slots: played.slots,
    moves: played.moves,
    trail: played.trail,
  });
  if (
    res.ok &&
    username &&
    subredditName &&
    (res.newCards.length > 0 || res.weekDone)
  ) {
    try {
      const profile = await loadProfile(kv, username);
      await reddit.setUserFlair({
        subredditName,
        username,
        text: flairText(res.cards, profile),
        backgroundColor: '#7a1f1f',
        textColor: 'light',
      });
    } catch (error) {
      console.warn('flair not set', error);
    }
  }
  return c.json<SolveResponse>(res);
});

api.post('/share', async (c) => {
  const { postId } = context;
  if (!postId) return c.json(fail('postId missing'), 400);
  const username = await reddit.getCurrentUsername();
  const info = await postInfo(kv, postId, today());
  const def = await loadPuzzle(kv, info);
  const solved = username ? await solveOf(kv, postId, username) : null;
  if (!username || !solved) {
    return c.json<ShareResponse>({
      type: 'share',
      ok: false,
      message: 'Solve the shadow first.',
      text: '',
    });
  }
  const profile = await loadProfile(kv, username);
  const text = shareText(def, info.day, solved, profile.streak);
  // one result comment per player per post
  const sharedKey = `shared:${postId}:${username}`;
  if (await kv.get(sharedKey))
    return c.json<ShareResponse>({
      type: 'share',
      ok: false,
      message: 'Your result is already in the comments. Copied it instead.',
      text,
    });
  try {
    await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    await kv.set(sharedKey, '1');
    return c.json<ShareResponse>({
      type: 'share',
      ok: true,
      message: 'Result posted in the comments',
      text,
    });
  } catch (error) {
    console.error('comment failed', error);
    return c.json<ShareResponse>({
      type: 'share',
      ok: false,
      message: 'Could not comment. Result copied instead.',
      text,
    });
  }
});

/** One player-made shadow per player per day. */
api.post('/create', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username)
    return c.json<CreateResponse>({
      type: 'create',
      ok: false,
      message: 'Log in to post a shadow.',
    });
  const body = await readBody<CreateRequest>(c);
  if (!body) return c.json(fail('Bad request'), 400);
  // the once-a-day limit comes before the solver, which is the costly part
  const day = today();
  const madeKey = `made:${username}:${day}`;
  if (await kv.get(madeKey))
    return c.json<CreateResponse>({
      type: 'create',
      ok: false,
      message: 'You already posted a shadow today. Come back tomorrow.',
    });
  const profile = await loadProfile(kv, username);
  const check = checkShadow(body, Object.keys(profile.met));
  if (!check.ok)
    return c.json<CreateResponse>({
      type: 'create',
      ok: false,
      message: check.message,
    });
  try {
    const def = toUgc(body, check, username, newUgcId());
    await saveUgc(kv, def);
    const post = await createUgcPost(def);
    await addUgcPost(kv, Math.floor(day / 7), post.id);
    await addUgcMonthPost(kv, monthOf(day).key, post.id);
    await kv.set(madeKey, post.id);
    return c.json<CreateResponse>({
      type: 'create',
      ok: true,
      message: 'Your shadow is posted. The best one this week plays on Sunday.',
      url: post.url,
    });
  } catch (error) {
    console.error('create failed', error);
    return c.json<CreateResponse>({
      type: 'create',
      ok: false,
      message: 'Could not post your shadow.',
    });
  }
});

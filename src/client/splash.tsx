import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import {
  StrictMode,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import type { TodayResponse } from '../shared/api.ts';
import { LEVELS, shapesOf } from '../shared/puzzle.ts';
import { ornamentShapes, ornamentsFor } from '../shared/ornaments.ts';
import { PUSAKA } from '../shared/pusaka.ts';
import { api } from './api.ts';
import { Kelir } from './board.tsx';
import { KAWUNG, PuppetArt } from './ui.tsx';

const LOCAL = import.meta.env.VITE_LOCAL === '1';

/** The card in the feed: name, date, today's outline, stats, Play. */
const Splash = () => {
  const [data, setData] = useState<TodayResponse | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api
      .today(true)
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  const shadow = useMemo(
    () =>
      data?.solved
        ? shapesOf(data.puzzle.offered, data.solved.slots, data.puzzle.lamps)
        : [],
    [data]
  );

  const play = (e: MouseEvent) => {
    if (LOCAL) {
      location.href = `game.html${location.search}`;
      return;
    }
    requestExpandedMode(e.nativeEvent, 'game');
  };

  const p = data?.puzzle;
  const solved = data?.solved;
  return (
    <div className="splash" style={{ backgroundImage: KAWUNG }}>
      <div className="splash-head">
        <h1 className="brand big">Dalang</h1>
        <p className="tagline">One shadow a day. One right answer.</p>
      </div>
      {p ? (
        <>
          <p className="eyebrow">
            {data.author
              ? `Player shadow by u/${data.author} · ${LEVELS[p.weekday]}`
              : `${data.dateLabel} · ${LEVELS[p.weekday]}${p.lamps === 2 ? ' · two lamps' : ''} · ${p.lakon}`}
          </p>
          <div className="splash-kelir">
            <Kelir
              shadow={shadow}
              target={p.targetShapes}
              selected={null}
              glow={solved ? 1 : 0}
              lamps={p.lamps}
              setting={p.setting}
              ornaments={ornamentShapes(
                ornamentsFor({
                  ...p,
                  opens: !data.previously || data.previously.lakon !== p.lakon,
                }),
                p.lamps
              )}
              label={`Today's outline: ${p.title}`}
            />
          </div>
          <h2 className="scene-title">{p.title}</h2>
          <p className="splash-stats">
            Par {p.par} · {p.offered.length} puppets in the chest ·{' '}
            {data.solvers} solved
            {data.profile.streak > 0
              ? ` · your streak ${data.profile.streak}`
              : ''}
          </p>
          <p className="splash-leader">
            Your book: {Object.keys(data.profile.cards).length} of{' '}
            {PUSAKA.length} pusaka
            {data.profile.week?.n === Math.floor(data.day / 7) &&
            data.profile.week.days.length > 0
              ? ` · ${data.profile.week.days.length} of 7 nights this week`
              : ''}
          </p>
          {data.practice.length > 0 && (
            <p className="splash-leader">
              Start here: a 30-second warm-up, today&apos;s shadow, then try any
              weekday up to the big Sunday scene.
            </p>
          )}
          {data.board[0] && (
            <p className="splash-leader">
              Best today: u/{data.board[0].name} in {data.board[0].moves} moves
              {data.board[0].gold ? ' ★' : ''}
            </p>
          )}
          {solved && !data.author && (
            <div className="splash-tomorrow">
              <PuppetArt
                id={data.tomorrow.figure}
                style="locked"
                className="tomorrow-art small"
              />
              <span>Tomorrow, 07:00 WIB: who is this?</span>
            </div>
          )}
          <button className="btn play" onClick={play}>
            {solved
              ? `Solved in ${solved.moves} · see result`
              : data.profile.warmupDone
                ? "Play today's shadow"
                : 'Play · 30-second warm-up first'}
          </button>
        </>
      ) : (
        <div className="splash-kelir">
          {failed ? (
            <p className="lead">Could not light the lamp. Pull to refresh.</p>
          ) : (
            <div className="loading-lamp" />
          )}
        </div>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);

import { useEffect, useState } from 'react';
import type { LeaderRow, LeadersResponse } from '../shared/api.ts';
import { api } from './api.ts';
import { Modal } from './ui.tsx';

type Tab = 'week' | 'streak' | 'gold';

const TABS: { key: Tab; label: string; unit: string; note: string }[] = [
  {
    key: 'week',
    label: 'This week',
    unit: 'pts',
    note: '10 points a solve, 5 more for gold, up to 5 more for few moves. Starts again each Monday.',
  },
  {
    key: 'streak',
    label: 'Best streak',
    unit: 'days',
    note: 'The longest run of days in a row, ever.',
  },
  {
    key: 'gold',
    label: 'Gold pusaka',
    unit: 'gold',
    note: 'Pusaka won at par with no hints.',
  },
];

/** The global boards: every player of the subreddit, not just this post. */
export const Leaders = (props: {
  username: string | null;
  onClose: () => void;
}) => {
  const [data, setData] = useState<LeadersResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('week');

  useEffect(() => {
    api
      .leaders()
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const info = TABS.find((t) => t.key === tab)!;
  const rows: LeaderRow[] = data ? data[tab] : [];
  const mine = data ? data.me[tab] : null;
  return (
    <Modal onClose={props.onClose} className="leaders">
      <p className="eyebrow">Every dalang</p>
      <h2>Leaderboards</h2>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? 'on' : ''}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {failed ? (
        <p className="muted">The boards could not be read just now.</p>
      ) : !data ? (
        <div className="loading-lamp small" />
      ) : rows.length === 0 ? (
        <p className="muted">
          Nobody yet. Solve today&apos;s shadow to be first.
        </p>
      ) : (
        <ol className="board">
          {rows.map((r, n) => (
            <li key={r.name} className={r.name === props.username ? 'me' : ''}>
              <span className="place">{n + 1}</span>
              <span className="who">u/{r.name}</span>
              <span className="mv">
                {r.value} {info.unit}
              </span>
            </li>
          ))}
          {mine !== null && mine > rows.length && (
            <li className="me">
              <span className="place">{mine}</span>
              <span className="who">you</span>
              <span className="mv" />
            </li>
          )}
        </ol>
      )}
      <p className="muted small">{info.note}</p>
      <div className="row">
        <button className="btn" onClick={props.onClose}>
          Back
        </button>
      </div>
    </Modal>
  );
};

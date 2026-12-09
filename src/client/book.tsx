import { useState } from 'react';
import type { CardGrade, SceneShot } from '../shared/api.ts';
import { RANKS, rankFor } from '../shared/api.ts';
import { FIGURES, SETS, figure } from '../shared/figures.ts';
import { PUSAKA, pusaka } from '../shared/pusaka.ts';
import { dayNumber, monthOf } from '../shared/puzzle.ts';
import tales from '../shared/tales.json';
import { lakonScenes, monthFilms } from './films.ts';
import { Icon, KAWUNG, PuppetArt, PusakaArt } from './ui.tsx';

/**
 * Serat Dalang: the player's book. Pusaka found (silhouettes until then),
 * the wayang met, and the story chapters unlocked, readable in order.
 */

type Tale = {
  id: string;
  lakon: string;
  title: string;
  weekday: number;
  tale: string;
  pusaka?: string;
};
const TALES = tales as Tale[];
const LAKONS = [
  ...new Set(TALES.filter((t) => t.id !== 'warmup').map((t) => t.lakon)),
];

/** the puzzle day a chapter plays on (ids are dates, or w1-1.. for the prelude) */
const dayOfTale = (id: string): number =>
  /^\d{4}-\d{2}-\d{2}$/.test(id)
    ? dayNumber(Date.parse(`${id}T00:00:00Z`))
    : Number(id.split('-')[1] ?? 1) - 1;
const lakonStart = (l: string) =>
  Math.min(...TALES.filter((t) => t.lakon === l).map((t) => dayOfTale(t.id)));
const lakonPusaka = (l: string) =>
  TALES.filter((t) => t.lakon === l).flatMap((t) =>
    t.pusaka ? [t.pusaka] : []
  );

type Tab = 'pusaka' | 'wayang' | 'lakon';

export const Book = (props: {
  cards: Record<string, CardGrade>;
  met: Record<string, true>;
  read: string[];
  onClose: () => void;
  onPusaka: (id: string) => void;
  onWayang: (id: string) => void;
  onMake: (() => void) | null;
  /** your solved scenes, for the films */
  scenes: SceneShot[];
  /** today's puzzle day, to find this month */
  today: number;
  onFilm: (title: string, scenes: SceneShot[]) => void;
  /** the last scene, once every pusaka is in the book */
  onEnding: () => void;
  /** the start-here post: judges may preview the last scene */
  preview: boolean;
  /** the start-here post: this month so far, posed as the answers */
  monthPreview: SceneShot[];
}) => {
  const [tab, setTab] = useState<Tab>('pusaka');
  const owned = Object.keys(props.cards).length;
  const next = RANKS.find((r) => r.min > owned);
  const metCount = FIGURES.filter((f) => props.met[f.id]).length;
  const lakonDone = (l: string) =>
    lakonPusaka(l).every((id) => props.cards[id]);
  // the stories so far, and the next one as a teaser; later ones stay hidden
  const started = LAKONS.filter((l) => lakonStart(l) <= props.today);
  const shown = [
    ...started,
    ...LAKONS.filter((l) => lakonStart(l) > props.today).slice(0, 1),
  ];
  const told = TALES.filter(
    (t) => t.id !== 'warmup' && dayOfTale(t.id) <= props.today
  ).length;

  return (
    <div className="album book" style={{ backgroundImage: KAWUNG }}>
      <header className="topbar">
        <button
          className="icon-btn"
          onClick={props.onClose}
          aria-label="Close the book"
        >
          <Icon name="back" />
        </button>
        <div className="title-block">
          <div className="brand">Serat Dalang</div>
          <div className="sub">
            {rankFor(owned)} · {owned} of {PUSAKA.length} pusaka
            {next ? ` · ${next.name} at ${next.min}` : ''}
          </div>
        </div>
      </header>

      <div className="book-end">
        {owned >= PUSAKA.length ? (
          <button className="btn wide" onClick={props.onEnding}>
            The book is full: watch the last scene
          </button>
        ) : (
          <p className="muted small">
            Fill the book with all {PUSAKA.length} pusaka to see the last scene.{' '}
            {PUSAKA.length - owned} to go.
            {props.preview && (
              <>
                {' '}
                <button className="link-btn" onClick={props.onEnding}>
                  Preview it
                </button>
              </>
            )}
          </p>
        )}
      </div>

      <div className="book-tabs" role="tablist">
        {(
          [
            ['pusaka', `Pusaka ${owned}/${PUSAKA.length}`],
            ['wayang', `Wayang ${metCount}/${FIGURES.length}`],
            [
              'lakon',
              `Story ${props.read.filter((id) => id !== 'warmup' && dayOfTale(id) <= props.today).length}/${told}`,
            ],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'on' : ''}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {props.onMake && (
        <button className="btn ghost wide album-make" onClick={props.onMake}>
          Make a shadow for others
        </button>
      )}

      {tab === 'pusaka' && (
        <div className="sets">
          {[
            { lakon: 'The dalang', ids: ['blencong'] },
            ...shown.map((l) => ({
              lakon: l,
              ids: lakonPusaka(l),
            })),
          ].map((group) => (
            <section key={group.lakon} className="set">
              <h3>
                {group.lakon}
                {group.lakon !== 'The dalang' && lakonDone(group.lakon) && (
                  <span
                    className="gunungan"
                    title="Every pusaka of this lakon: the gunungan is yours"
                  >
                    Gunungan
                  </span>
                )}
              </h3>
              <div className="cards">
                {group.ids.map((id) => {
                  const g = props.cards[id];
                  return (
                    <button
                      key={id}
                      className={`mini-card ${g === 'gold' ? 'gold' : ''} ${g ? '' : 'locked'}`}
                      onClick={() => g && props.onPusaka(id)}
                      aria-label={g ? pusaka(id).name : 'Not yet found'}
                    >
                      <PusakaArt id={id} grade={g} className="mini-art" />
                      <span>{g ? pusaka(id).name : '?'}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === 'wayang' && (
        <div className="sets">
          {SETS.map((s) => (
            <section key={s.id} className="set">
              <h3>
                {s.name} <span className="muted">{s.blurb}</span>
              </h3>
              <div className="cards">
                {FIGURES.filter((f) => f.set === s.id).map((f) => {
                  const met = !!props.met[f.id];
                  return (
                    <button
                      key={f.id}
                      className={`mini-card ${met ? '' : 'locked'}`}
                      onClick={() => met && props.onWayang(f.id)}
                      aria-label={met ? f.name : 'Not yet met'}
                    >
                      <PuppetArt
                        id={f.id}
                        style={met ? 'painted' : 'locked'}
                        className="mini-art"
                      />
                      <span>{met ? f.name : '?'}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === 'lakon' && (
        <div className="sets lakon">
          <section className="set films">
            <h3>
              Films{' '}
              <span className="muted">your own scenes, in story order</span>
            </h3>
            <div className="row">
              {monthFilms(props.scenes, props.today).map((m) => (
                <button
                  key={m.key}
                  className="btn ghost"
                  onClick={() => props.onFilm(`${m.label}`, m.scenes)}
                >
                  {m.current ? 'This month' : m.label} · {m.scenes.length}{' '}
                  {m.scenes.length === 1 ? 'scene' : 'scenes'}
                </button>
              ))}
              {props.scenes.length === 0 && (
                <p className="muted">
                  Solve a day's shadow and it joins this month's film.
                </p>
              )}
            </div>
            {props.monthPreview.length > 0 && (
              <p className="muted small">
                A month of nights makes a long film.{' '}
                <button
                  className="link-btn"
                  onClick={() =>
                    props.onFilm(
                      `${monthOf(props.monthPreview[0]!.day).label} so far`,
                      props.monthPreview
                    )
                  }
                >
                  Preview {monthOf(props.monthPreview[0]!.day).label} so far
                </button>{' '}
                ({props.monthPreview.length} nights)
              </p>
            )}
          </section>
          {started.map((l) => (
            <section key={l} className="set">
              <h3>
                {l}
                {lakonScenes(props.scenes, l).length > 0 && (
                  <button
                    className="link-btn film-link"
                    onClick={() =>
                      props.onFilm(l, lakonScenes(props.scenes, l))
                    }
                  >
                    Watch the film
                  </button>
                )}
              </h3>
              <ol className="chapters">
                {TALES.filter(
                  (t) => t.lakon === l && dayOfTale(t.id) <= props.today
                ).map((t, n) =>
                  props.read.includes(t.id) ? (
                    <li key={t.id}>
                      <p className="eyebrow">
                        Chapter {n + 1} · {t.title}
                      </p>
                      <p className="chapter">{t.tale}</p>
                    </li>
                  ) : (
                    <li key={t.id} className="untold">
                      <p className="eyebrow">Chapter {n + 1}</p>
                      <p className="muted">
                        Not yet told. Solve this scene to read it.
                      </p>
                    </li>
                  )
                )}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

/** one pusaka, large, with its story and who carried it */
export const PusakaView = (props: {
  id: string;
  grade: CardGrade | undefined;
  onClose: () => void;
}) => {
  const p = pusaka(props.id);
  const owner = p.owner ? figure(p.owner) : null;
  return (
    <div className={`modal-back`} onClick={props.onClose}>
      <div
        className={`modal card-view ${props.grade === 'gold' ? 'gold' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={p.name}
      >
        <PusakaArt id={p.id} grade={props.grade} className="card-art" />
        <p className="eyebrow">
          {owner ? `Pusaka of ${owner.name}` : "The dalang's own"}
        </p>
        <h2 className="display">{p.name}</h2>
        <p>{p.story}</p>
        {p.source && <p className="muted small source">Source: {p.source}</p>}
        {props.grade === 'gold' && (
          <p className="muted small">Gold prada: found at par with no hints.</p>
        )}
        <button className="btn" onClick={props.onClose}>
          Close
        </button>
      </div>
    </div>
  );
};

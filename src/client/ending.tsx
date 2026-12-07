import { useEffect, useMemo, useState } from 'react';
import { ornamentPolys } from '../shared/ornaments.ts';
import { PUSAKA } from '../shared/pusaka.ts';
import { shapesOf } from '../shared/puzzle.ts';
import { DEFAULT_POSE, type Pose } from '../shared/shadow.ts';
import {
  bigGong,
  kendangRoll,
  kempul,
  saron,
  startOpening,
  stopOpening,
  wakeAudio,
} from './audio.ts';
import { Kelir } from './board.tsx';
import { PusakaArt } from './ui.tsx';

/**
 * The ending for a full book: the whole year's pusaka are in it. A wayang
 * night closes with "tancep kayon": the four panakawan come out for the last
 * time, then the dalang plants the gunungan in the middle of the screen and
 * the night is over. Same four steps and timing as the recap; a tap moves
 * on, reduced motion starts at the end.
 */

type Step = 0 | 1 | 2 | 3;

const reduced = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const pose = (x: number, d: number, flip: boolean, arm = 1): Pose => ({
  ...DEFAULT_POSE,
  x,
  d,
  flip,
  arm,
});

const PANAKAWAN = ['gareng', 'semar', 'petruk', 'bagong'];
const THEIR_PLACES = [
  pose(0, 1, false, 2),
  pose(2, 2, false),
  pose(4, 2, true, 2),
  pose(6, 1, true),
];

export const Ending = (props: { onDone: () => void }) => {
  const [step, setStep] = useState<Step>(() => (reduced() ? 3 : 0));

  useEffect(() => {
    if (step === 3) return;
    const t = setTimeout(
      () => setStep((s) => (s < 3 ? ((s + 1) as Step) : s)),
      [350, 900, 5200][step]!
    );
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (step === 2) bigGong();
    if (step === 3) {
      kendangRoll();
      kempul();
      [8, 7, 5, 4, 2].forEach((d, n) => saron(d, 0.3 + n * 0.22, 0.4));
      setTimeout(bigGong, 1600);
    }
  }, [step]);

  useEffect(() => {
    startOpening();
    const wake = () => wakeAudio();
    window.addEventListener('pointerdown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      stopOpening();
    };
  }, []);

  const panakawan = useMemo(() => shapesOf(PANAKAWAN, THEIR_PLACES), []);
  const kayon = useMemo(
    () => ornamentPolys({ kind: 'gunungan', x: 100, s: 1.6, flip: false }),
    []
  );

  const next = () => {
    wakeAudio();
    setStep((s) => (s < 3 ? ((s + 1) as Step) : s));
  };

  return (
    <div
      className={`recap ending s${step}`}
      onClick={step < 3 ? next : undefined}
      role="dialog"
      aria-label="Tancep kayon: the book is full"
    >
      <p className="recap-eyebrow">The last scene</p>
      <div className="recap-stage">
        <div className="recap-flame" aria-hidden="true" />
        <div className="recap-cloth">
          <Kelir
            shadow={[]}
            target={null}
            selected={null}
            setting="palace"
            label="Tancep kayon"
            maxWidth={560}
          />
        </div>
        <div className="recap-shadows" aria-hidden="true">
          <Kelir
            shadow={step === 3 ? kayon : panakawan}
            target={null}
            selected={null}
            setting="palace"
            maxWidth={560}
          />
        </div>
      </div>
      <div className="recap-text">
        {step >= 2 && step < 3 && (
          <div className="recap-then" key="then">
            <h2 className="recap-title">The night is ending</h2>
            <p>
              Semar and his three sons come out one last time. Gareng limps,
              Petruk talks, Bagong eats. Semar tells the audience the story is
              theirs now.
            </p>
          </div>
        )}
        {step === 3 && (
          <div className="recap-now" key="now">
            <p className="recap-eyebrow tonight">Tancep kayon</p>
            <h2 className="recap-title gold">Dalang Sejati</h2>
            <p>
              Every pusaka of the year is in your book, {PUSAKA.length} of{' '}
              {PUSAKA.length}. The dalang plants the gunungan in the middle of
              the screen and the lamp goes down.
            </p>
            <div className="ending-pusaka" aria-hidden="true">
              {PUSAKA.map((q, n) => (
                <span
                  key={q.id}
                  className="ending-mini"
                  style={{ animationDelay: `${0.6 + n * 0.025}s` }}
                >
                  <PusakaArt id={q.id} grade="card" className="ending-art" />
                </span>
              ))}
            </div>
            <button
              className="btn recap-begin"
              onClick={(e) => {
                e.stopPropagation();
                stopOpening();
                props.onDone();
              }}
            >
              Close the book
            </button>
          </div>
        )}
      </div>
      {step < 3 && (
        <button
          className="link-btn recap-skip"
          onClick={(e) => {
            e.stopPropagation();
            setStep(3);
          }}
        >
          Skip
        </button>
      )}
    </div>
  );
};

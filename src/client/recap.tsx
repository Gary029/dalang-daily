import { useEffect, useMemo, useState } from 'react';
import {
  ornamentPolys,
  ornamentShapes,
  ornamentsFor,
} from '../shared/ornaments.ts';
import type { PuzzlePublic } from '../shared/puzzle.ts';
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

/**
 * The "Previously" recap, played like the opening of a wayang night: the
 * screen is dark, the blencong lamp catches and flickers, yesterday's
 * shadows rise out of the blur onto the cloth with a gong, then dissolve
 * as tonight's scene is announced. When a lakon begins, the gunungan stands
 * in the middle of the screen and is swept aside to open the play, as a
 * dalang does. A tap moves on a step; with reduced motion it starts at the
 * end.
 */

type Step = 0 | 1 | 2 | 3;

const reduced = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

/** words that fade in one after another */
const Words = (props: { text: string; delay?: number; step?: number }) => (
  <>
    {props.text.split(' ').map((w, n) => (
      <span
        key={n}
        className="word"
        style={{
          animationDelay: `${(props.delay ?? 0) + n * (props.step ?? 0.05)}s`,
        }}
      >
        {w}{' '}
      </span>
    ))}
  </>
);

export const Recap = (props: {
  previous: PuzzlePublic | null;
  puzzle: PuzzlePublic;
  onDone: () => void;
}) => {
  const { previous, puzzle } = props;
  const opens = !previous || previous.lakon !== puzzle.lakon;
  const [step, setStep] = useState<Step>(() => (reduced() ? 3 : 0));

  // the night's timing; every step can also be reached with a tap
  useEffect(() => {
    if (step === 3) return;
    // long enough to read the line before tonight is announced
    const words = (opens ? 14 : previous!.scene.split(' ').length) + 4;
    const wait = [350, 900, 1600 + words * 170][step]!;
    const t = setTimeout(
      () => setStep((s) => (s < 3 ? ((s + 1) as Step) : s)),
      wait
    );
    return () => clearTimeout(t);
  }, [step, opens, previous]);

  // the gamelan marks the moments (silent until the page may play sound)
  useEffect(() => {
    if (step === 2) bigGong();
    if (step === 3) {
      kendangRoll();
      kempul();
      [4, 5, 7, 8].forEach((d, n) => saron(d, 0.25 + n * 0.16, 0.35));
    }
  }, [step]);

  const scene = opens ? puzzle : previous!;
  const shown = useMemo(
    () =>
      opens
        ? ornamentPolys({ kind: 'gunungan', x: 100, s: 1.6, flip: false })
        : previous!.targetShapes,
    [opens, previous]
  );
  const ornaments = useMemo(
    () =>
      opens
        ? undefined
        : ornamentShapes(ornamentsFor(previous!), previous!.lamps),
    [opens, previous]
  );

  const tonight = useMemo(
    () => ornamentShapes(ornamentsFor({ ...puzzle, opens }), puzzle.lamps),
    [puzzle, opens]
  );

  const next = () => {
    wakeAudio();
    setStep((s) => (s < 3 ? ((s + 1) as Step) : s));
  };

  // the Quest game's opening music under the recap, faded out on Begin
  useEffect(() => {
    startOpening();
    const wake = () => wakeAudio();
    window.addEventListener('pointerdown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      stopOpening();
    };
  }, []);

  return (
    <div
      className={`recap s${step} ${opens ? 'opens' : ''}`}
      onClick={step < 3 ? next : undefined}
      role="dialog"
      aria-label={opens ? `A new lakon begins: ${puzzle.lakon}` : 'Previously'}
    >
      <p className="recap-eyebrow">
        {opens ? 'A new lakon begins' : `Previously in ${puzzle.lakon}`}
      </p>
      <div className="recap-stage">
        <div className="recap-flame" aria-hidden="true" />
        <div className="recap-cloth">
          <Kelir
            shadow={[]}
            target={null}
            selected={null}
            lamps={scene.lamps}
            setting={scene.setting}
            label={opens ? puzzle.lakon : `Yesterday: ${previous!.title}`}
            maxWidth={560}
          />
        </div>
        <div className="recap-shadows" aria-hidden="true">
          <Kelir
            shadow={shown}
            target={null}
            selected={null}
            lamps={scene.lamps}
            setting={scene.setting}
            ornaments={ornaments}
            maxWidth={560}
          />
        </div>
        {step === 3 && (
          <div className="recap-tonight" aria-hidden="true">
            <Kelir
              shadow={[]}
              target={puzzle.targetShapes}
              selected={null}
              lamps={puzzle.lamps}
              setting={puzzle.setting}
              ornaments={tonight}
              overflow={false}
              maxWidth={560}
            />
          </div>
        )}
      </div>
      <div className="recap-text">
        {step >= 2 && step < 3 && (
          <div className="recap-then" key="then">
            <h2 className="recap-title">
              {opens ? puzzle.lakon : previous!.title}
            </h2>
            <p>
              <Words
                text={
                  opens
                    ? 'The dalang plants the gunungan. Every night this month is the next scene of one story.'
                    : previous!.scene
                }
                delay={0.4}
              />
            </p>
          </div>
        )}
        {step === 3 && (
          <div className="recap-now" key="now">
            <p className="recap-eyebrow tonight">Tonight</p>
            <h2 className="recap-title gold">{puzzle.title}</h2>
            <p>
              <Words text={puzzle.scene} delay={0.5} step={0.04} />
            </p>
            <button
              className="btn recap-begin"
              onClick={(e) => {
                e.stopPropagation();
                stopOpening();
                props.onDone();
              }}
            >
              Begin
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

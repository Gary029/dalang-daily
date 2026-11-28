import { useEffect, useRef, useState } from 'react';
import type { SceneShot } from '../shared/api.ts';
import { shapesOf } from '../shared/puzzle.ts';
import tales from '../shared/tales.json';
import { audioTap, bonang, gong, kendang, saron } from './audio.ts';
import { drawKelir } from './kelir.ts';

/**
 * A film of your own scenes: each solved scene plays on the kelir in the pose
 * you left it, the puppets moving a little to the gamelan, with its chapter
 * as the caption. The gunungan (kayon) sweeps across between scenes, the way
 * a dalang changes scene. Everything is drawn on one canvas, so the film can
 * also be saved as a video where the browser can record it.
 */

type Tale = { id: string; lakon: string; title: string; tale: string };
const TALES = tales as Tale[];

const W = 960;
const KH = 576; // the kelir, 5:3
const CAP = 184; // caption band
const H = KH + CAP;
const TITLE_MS = 2200;
const SCENE_MS = 5200;
const WIPE_MS = 1100;
const END_MS = 2600;
const BEAT = 450;
const MELODY = [2, 3, 5, 3, 2, 1, 2, 0];

const filmLength = (n: number) => TITLE_MS + n * (SCENE_MS + WIPE_MS) + END_MS;

const wrap = (
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  line: number,
  maxLines: number
) => {
  const words = text.split(' ');
  let row = '';
  let n = 0;
  for (const word of words) {
    const test = row ? `${row} ${word}` : word;
    if (g.measureText(test).width > maxW && row) {
      g.fillText(n === maxLines - 1 ? `${row}…` : row, x, y + n * line);
      n++;
      row = word;
      if (n >= maxLines) return;
    } else row = test;
  }
  if (row) g.fillText(row, x, y + n * line);
};

export const Film = (props: {
  title: string;
  scenes: SceneShot[];
  onDone: () => void;
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const [recording, setRecording] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const kayon = useRef<HTMLImageElement | null>(null);
  const canRecord =
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';

  useEffect(() => {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}pusaka/kayon.webp`;
    kayon.current = img;
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    const kelir = document.createElement('canvas');
    kelir.width = W;
    kelir.height = KH;
    const total = filmLength(props.scenes.length);
    const t0 = performance.now();
    let raf = 0;
    let lastBeat = -1;
    let lastScene = -2;

    const frame = (now: number) => {
      const t = now - t0;
      g.fillStyle = '#150c0b';
      g.fillRect(0, 0, W, H);
      const inScenes = t - TITLE_MS;
      const span = SCENE_MS + WIPE_MS;
      const k = Math.floor(inScenes / span);
      const local = inScenes - k * span;
      const scene = inScenes >= 0 ? props.scenes[k] : undefined;

      // the gamelan: a saron note on each beat, a gong as each scene closes
      const beat = Math.floor(t / BEAT);
      if (beat !== lastBeat) {
        lastBeat = beat;
        if (t < total - END_MS) {
          const d = MELODY[beat % MELODY.length]!;
          saron(d, 0, 0.4);
          if (beat % 2 === 1) bonang(d, 0, 0.22);
        }
      }
      if (k !== lastScene && inScenes >= 0) {
        lastScene = k;
        if (k > 0) gong();
        kendang(false);
      }

      if (scene) {
        const tale = TALES.find((q) => q.id === scene.id);
        // the puppets move a little on the beat, then settle in your pose
        const settle = local > SCENE_MS - 1400;
        const step = Math.floor(local / BEAT);
        const poses = scene.poses.map((p, n) =>
          settle
            ? p
            : {
                ...p,
                arm: (p.arm + ((step + n) % 2)) % 3,
                head: [p.head, p.head, 1, p.head][(step + n) % 4]!,
              }
        );
        drawKelir(kelir, {
          shadow: shapesOf(scene.cast, poses, scene.lamps),
          target: null,
          selected: null,
          glow: 0.5,
          setting: scene.setting,
        });
        g.drawImage(kelir, 0, 0);
        // caption
        g.fillStyle = '#e0b35a';
        g.font = '600 20px Nunito, sans-serif';
        g.fillText(
          `${(tale?.lakon ?? '').toUpperCase()} · ${tale?.title ?? ''}`,
          28,
          KH + 38
        );
        g.fillStyle = '#f6e7c8';
        g.font = '22px Lora, serif';
        wrap(g, tale?.tale ?? '', 28, KH + 74, W - 56, 30, 4);
        // the kayon sweeps across between scenes
        if (local > SCENE_MS && kayon.current?.complete) {
          const f = (local - SCENE_MS) / WIPE_MS;
          const kh = KH * 1.05;
          const kw = kh * 0.75;
          const x = -kw + f * (W + kw * 2) - kw / 2;
          g.drawImage(kayon.current, x, -KH * 0.02, kw, kh);
        }
      } else if (inScenes < 0) {
        g.fillStyle = '#e0b35a';
        g.textAlign = 'center';
        g.font = '48px "Yatra One", serif';
        g.fillText('Dalang', W / 2, H / 2 - 30);
        g.fillStyle = '#f6e7c8';
        g.font = '26px Lora, serif';
        g.fillText(props.title, W / 2, H / 2 + 20);
        g.textAlign = 'start';
      } else {
        g.fillStyle = '#e0b35a';
        g.textAlign = 'center';
        g.font = '40px "Yatra One", serif';
        g.fillText('Tancep kayon', W / 2, H / 2 - 10);
        g.fillStyle = '#b9a991';
        g.font = '22px Lora, serif';
        g.fillText(
          'The story rests until the lamp is lit again.',
          W / 2,
          H / 2 + 34
        );
        g.textAlign = 'start';
      }
      if (t < total) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [props.scenes, props.title, run]);

  /** play it again from the start, recording the canvas and the gamelan */
  const record = () => {
    const c = canvas.current;
    if (!c || !canRecord) return;
    const stream = c.captureStream(30);
    const audio = audioTap();
    audio?.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const type = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: type });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      setRecording(false);
      setSaved(URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })));
    };
    setSaved(null);
    setRecording(true);
    setRun((r) => r + 1);
    rec.start();
    setTimeout(() => rec.stop(), filmLength(props.scenes.length) + 300);
  };

  return (
    <div className="reveal finale film" role="dialog" aria-label={props.title}>
      <div className="film-stage">
        <canvas ref={canvas} width={W} height={H} className="film-canvas" />
      </div>
      <div className="row film-actions">
        <button
          className="btn ghost"
          onClick={() => setRun((r) => r + 1)}
          disabled={recording}
        >
          Play again
        </button>
        {canRecord && !saved && (
          <button className="btn ghost" onClick={record} disabled={recording}>
            {recording ? 'Recording…' : 'Save as video'}
          </button>
        )}
        {saved && (
          <a
            className="btn"
            href={saved}
            download={`${props.title.replace(/[^\w]+/g, '-')}.webm`}
          >
            Download video
          </a>
        )}
        <button className="btn" onClick={props.onDone} disabled={recording}>
          Close
        </button>
      </div>
    </div>
  );
};

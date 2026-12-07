/**
 * The gamelan, ported from Dalang VR's GamelanSynth: the same pelog-flavoured
 * tuning, metallophone partials, gong "ombak" beating, kendang and the
 * dalang's cempala knock. Each sound is rendered once into a buffer, the way
 * the Quest game builds its clips, then replayed. Nothing is downloaded.
 */

/** degrees 0-9, in Hz (GamelanSynth.Pelog) */
const PELOG = [
  293.7, 311.1, 349.2, 415.3, 440.0, 466.2, 523.3, 587.3, 622.3, 698.5,
];

let ctx: AudioContext | null = null;
let muted = false;

try {
  muted = localStorage.getItem('dalang-muted') === '1';
} catch {
  /* storage blocked */
}

export const isMuted = () => muted;

export const setMuted = (m: boolean) => {
  muted = m;
  if (m) {
    stopMusic();
    stopOpening(0.2);
  }
  try {
    localStorage.setItem('dalang-muted', m ? '1' : '0');
  } catch {
    /* storage blocked */
  }
};

const ac = (): AudioContext | null => {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
};

// --- clip rendering ------------------------------------------------------------

const cache = new Map<string, AudioBuffer>();

/** render `seconds` of sound, normalise to 0.95 peak, fade the last `fade` s */
const render = (
  a: AudioContext,
  key: string,
  seconds: number,
  fade: number,
  sample: (t: number) => number
): AudioBuffer => {
  const hit = cache.get(key);
  if (hit) return hit;
  const rate = a.sampleRate;
  const n = Math.max(1, Math.floor(seconds * rate));
  const buf = a.createBuffer(1, n, rate);
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let k = 0; k < n; k++) {
    const v = sample(k / rate);
    d[k] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  const norm = peak > 0 ? 0.95 / peak : 1;
  const f = Math.floor(fade * rate);
  for (let k = 0; k < n; k++) {
    const tail = n - k;
    d[k] = d[k]! * norm * (tail < f ? tail / f : 1);
  }
  cache.set(key, buf);
  return buf;
};

const TAU = Math.PI * 2;

/** GamelanSynth.Metallophone: four inharmonic partials, each decaying faster */
const metallophone = (
  a: AudioContext,
  f0: number,
  seconds: number,
  detune: number
) =>
  render(a, `m${f0}:${seconds}:${detune}`, seconds, 0.02, (t) => {
    const f = f0 * (1 + detune * 0.002);
    const ratios = [1, 2.71, 5.15, 8.4];
    const amps = [1, 0.38, 0.16, 0.06];
    const decays = [1.0, 2.3, 4.0, 6.0];
    let s = 0;
    for (let p = 0; p < 4; p++)
      s +=
        amps[p]! *
        Math.exp((-t * decays[p]! * 1.6) / seconds) *
        Math.sin(TAU * f * ratios[p]! * t);
    const attack = Math.min(1, t / 0.004);
    const trem = 1 + 0.5 * detune * Math.sin(TAU * 3.1 * t);
    return s * attack * trem * 0.6;
  });

/** GamelanSynth.Gong: wobbling fundamental and the slow ombak beat */
const gongClip = (a: AudioContext, f0: number, seconds: number) =>
  render(a, `g${f0}:${seconds}`, seconds, 0.05, (t) => {
    const parts: [number, number, number][] = [
      [1, 1, 1.1],
      [1.98, 0.45, 1.7],
      [3.07, 0.25, 2.6],
      [4.5, 0.12, 4.0],
    ];
    let s = 0;
    for (const [r, amp, dec] of parts) {
      const wobble = r === 1 ? 1 + 0.004 * Math.sin(TAU * 2.3 * t) : 1;
      s += amp * Math.exp(-dec * t) * Math.sin(TAU * f0 * r * wobble * t);
    }
    const ombak = 1 + 0.35 * Math.sin(TAU * 1.6 * t) * Math.exp(-0.6 * t);
    return s * ombak * Math.min(1, t / 0.02) * 0.5;
  });

/** GamelanSynth.Drum: a kendang stroke, pitch sweep plus a noisy skin */
const kendangClip = (a: AudioContext, f0: number, seconds: number) => {
  let y = 0;
  let phase = 0;
  let last = 0;
  return render(a, `k${f0}:${seconds}`, seconds, 0.01, (t) => {
    const f = f0 * (1 + 1.8 * Math.exp(-40 * t));
    phase += TAU * f * (t - last);
    last = t;
    y += (Math.random() * 2 - 1 - y) * 0.25;
    return Math.sin(phase) * Math.exp(-18 * t) + y * Math.exp(-45 * t) * 0.8;
  });
};

/** GamelanSynth.Click: the cempala, wood knocked on the puppet chest */
const cempalaClip = (a: AudioContext) => {
  let y = 0;
  let prev = 0;
  return render(a, 'cempala', 0.06, 0.005, (t) => {
    y += (Math.random() * 2 - 1 - y) * 0.6;
    const hp = y - prev;
    prev = y;
    return (
      hp * 1.5 * Math.exp(-90 * t) +
      Math.sin(TAU * 1800 * t) * Math.exp(-120 * t) * 0.6
    );
  });
};

let tap: MediaStreamAudioDestinationNode | null = null;

/** a live copy of the gamelan, for recording the film as a video */
export const audioTap = (): MediaStream | null => {
  const a = ac();
  if (!a) return null;
  tap ??= a.createMediaStreamDestination();
  return tap.stream;
};

const play = (buf: AudioBuffer, at: number, gain: number) => {
  const a = ac();
  if (!a) return;
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain();
  g.gain.value = gain * 0.7; // GamelanPlayer master volume
  src.connect(g).connect(a.destination);
  if (tap) g.connect(tap);
  src.start(a.currentTime + at);
};

// --- instruments -----------------------------------------------------------------

const degree = (d: number) => PELOG[((d % 10) + 10) % 10]!;

export const saron = (d: number, at = 0, gain = 0.55) => {
  const a = ac();
  if (a) play(metallophone(a, degree(d), 1.6, 0.012), at, gain * 0.5);
};

export const bonang = (d: number, at = 0, gain = 0.3) => {
  const a = ac();
  if (a) play(metallophone(a, degree(d) * 2, 1.1, 0.03), at, gain * 0.5);
};

export const kempul = (at = 0) => {
  const a = ac();
  if (a) play(gongClip(a, 146.8, 2.4), at, 0.3);
};

export const gong = (at = 0) => {
  const a = ac();
  if (a) play(gongClip(a, 73.4, 4.5), at, 0.5);
};

export const kendang = (high: boolean, at = 0) => {
  const a = ac();
  if (a)
    play(
      high ? kendangClip(a, 240, 0.14) : kendangClip(a, 95, 0.28),
      at,
      high ? 0.3 : 0.4
    );
};

let warmed = false;
/** render the solve's clips early, so the solve itself never stutters */
const prewarm = (a: AudioContext) => {
  if (warmed) return;
  warmed = true;
  const jobs = [
    () => gongClip(a, 73.4, 4.5),
    () => gongClip(a, 146.8, 2.4),
    () => kendangClip(a, 95, 0.28),
    () => kendangClip(a, 240, 0.14),
    ...[0, 1, 2, 3, 5].map((d) => () => metallophone(a, degree(d), 1.6, 0.012)),
    ...[0, 1, 3].map((d) => () => metallophone(a, degree(d) * 2, 1.1, 0.03)),
  ];
  // one clip per pause, so no single frame does all the work
  const next = () => {
    const job = jobs.shift();
    if (!job) return;
    job();
    setTimeout(next, 60);
  };
  setTimeout(next, 200);
};

/** every move: the dalang's cempala knock */
export const tick = () => {
  const a = ac();
  if (!a) return;
  play(cempalaClip(a), 0, 0.25);
  prewarm(a);
};

/**
 * The solved shadow: one gongan of the Quest game's scene balungan, quick,
 * with bonang on the off-beats, kempul on 4, kendang on 3 and 7, gong at the end.
 */
export const solvedPhrase = () => {
  const step = 0.2;
  [2, 3, 5, 3, 2, 1, 2, 0].forEach((d, k) => {
    saron(d, k * step);
    if (k % 2 === 1) bonang(d, k * step);
    if (k === 2 || k === 6) kendang(false, k * step);
  });
  kempul(3 * step);
  bigGong(7 * step);
};

export const wrongPhrase = () => {
  kendang(false);
  saron(1, 0.05, 0.45);
  saron(0, 0.22, 0.45);
};

// --- the keprak and the music under the play -------------------------------------

/** the keprak: metal plates hung on the chest, rattled as a puppet enters */
const keprakClip = (a: AudioContext) => {
  let y = 0;
  return render(a, 'keprak', 0.32, 0.04, (t) => {
    y += (Math.random() * 2 - 1 - y) * 0.9;
    // three plates struck almost together, each ringing a little
    let ring = 0;
    for (const [f, at] of [
      [2350, 0],
      [3120, 0.018],
      [2780, 0.041],
    ] as const)
      if (t >= at)
        ring += Math.sin(TAU * f * (t - at)) * Math.exp(-28 * (t - at));
    return ring * 0.5 + y * Math.exp(-35 * t) * 0.7;
  });
};

/** a puppet steps onto the screen */
export const keprak = () => {
  const a = ac();
  if (a) play(keprakClip(a), 0, 0.22);
};

/** the kenong: a high kettle gong marking the phrase */
const kenong = (a: AudioContext, at: number, gain: number) =>
  playOn(music, gongClip(a, 293.7, 1.8), at, gain);

/**
 * Crickets at night, from the Quest game's NightAmbience: a few insects,
 * each trilling at its own pitch and rate, rendered once as a loop.
 */
const cricketsClip = (a: AudioContext) => {
  const seconds = 9;
  let seed = 31;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const insects = Array.from({ length: 5 }, () => ({
    f: 3800 + rnd() * 1200,
    rate: 18 + rnd() * 10,
    trill: 0.35 + rnd() * 0.4,
    gap: 0.4 + rnd() * 1.4,
    gain: 0.08 + rnd() * 0.06,
    starts: [] as number[],
  }));
  for (const i of insects) {
    let t0 = rnd() * 2;
    while (t0 < seconds - i.trill) {
      i.starts.push(t0);
      t0 += i.trill + i.gap + rnd() * 0.6;
    }
  }
  return render(a, 'crickets', seconds, 0.3, (t) => {
    let s = 0;
    for (const i of insects)
      for (const t0 of i.starts) {
        const u = t - t0;
        if (u < 0 || u > i.trill) continue;
        const pulse = Math.max(0, Math.sin(u * i.rate * TAU)) ** 6;
        s +=
          Math.sin(TAU * i.f * u) *
          pulse *
          Math.sin((Math.PI * u) / i.trill) *
          i.gain;
      }
    return s;
  });
};

/**
 * Balungan for the play, one gongan each (degrees of the pelog row above),
 * after the Quest game's scene patterns: calm early in the week, livelier
 * mid-week, and the war pattern, faster and with more kendang, at the end.
 */
const GONGAN: { notes: number[]; beat: number; drum: number }[] = [
  // Monday to Wednesday: a slow, even walk
  {
    notes: [2, 1, 2, 3, 2, 1, 6, 5, 3, 5, 6, 7, 6, 5, 3, 2],
    beat: 1.05,
    drum: 0,
  },
  // Thursday and Friday: the journey
  {
    notes: [3, 5, 3, 2, 3, 5, 6, 7, 5, 6, 5, 3, 2, 3, 2, 1],
    beat: 0.82,
    drum: 1,
  },
  // Saturday and Sunday: srepegan, the fight
  {
    notes: [6, 5, 6, 5, 3, 2, 3, 5, 1, 2, 3, 2, 6, 5, 3, 2],
    beat: 0.58,
    drum: 2,
  },
];

let music: GainNode | null = null;
let cricketSrc: AudioBufferSourceNode | null = null;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicLevel = 0.32;
let bedSrc: AudioBufferSourceNode | null = null;

const playOn = (
  bus: GainNode | null,
  buf: AudioBuffer,
  at: number,
  gain: number
) => {
  const a = ac();
  if (!a || !bus) return;
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(g).connect(bus);
  src.start(at);
};

/**
 * Starts the gamelan under the play (after the first tap, as browsers ask).
 * `weekday` 0..6 picks the pattern. Safe to call again: it switches pattern.
 */
export const startMusic = (weekday: number) => {
  const a = ac();
  if (!a) return;
  stopMusic();
  music = a.createGain();
  music.gain.value = 0;
  music.gain.linearRampToValueAtTime(musicLevel, a.currentTime + 3);
  music.connect(a.destination);
  if (tap) music.connect(tap);
  // the night outside the pendopo
  cricketSrc = a.createBufferSource();
  cricketSrc.buffer = cricketsClip(a);
  cricketSrc.loop = true;
  const cg = a.createGain();
  cg.gain.value = 0.18;
  cricketSrc.connect(cg).connect(music);
  cricketSrc.start();
  // the Quest game's recorded gamelan bed takes over as soon as it arrives:
  // two tunings at once would fight, so the synthesised loop then stops
  const bus = music;
  void loadRec('gamelan').then((buf) => {
    const c = ac();
    if (!buf || !c || music !== bus || !bus) return;
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // skip the encoder's silence at both ends so the loop doesn't gap
    src.loopStart = 0.06;
    src.loopEnd = Math.max(0.1, buf.duration - 0.06);
    const g = c.createGain();
    g.gain.value = 0;
    // a little more present at the weekend, as the fights come
    g.gain.linearRampToValueAtTime(weekday >= 5 ? 1 : 0.8, c.currentTime + 2.5);
    src.connect(g).connect(bus);
    src.start(c.currentTime + 0.05, 0.06);
    bedSrc = src;
  });
  const g = GONGAN[weekday <= 2 ? 0 : weekday <= 4 ? 1 : 2]!;
  let k = 0;
  let next = a.currentTime + 0.4;
  // a look-ahead scheduler: notes are booked a little ahead on the audio clock
  musicTimer = setInterval(() => {
    const c = ac();
    if (!c || !music) return;
    while (next < c.currentTime + 0.6) {
      const n = k % g.notes.length;
      const d = g.notes[n]!;
      playOn(music, metallophone(c, degree(d), 1.6, 0.012), next, 0.42);
      // bonang plays the note ahead between beats
      if (g.drum > 0 || n % 2 === 1)
        playOn(
          music,
          metallophone(
            c,
            degree(g.notes[(n + 1) % g.notes.length]!) * 2,
            1.1,
            0.03
          ),
          next + g.beat / 2,
          0.16
        );
      if (n % 4 === 3) kenong(c, next, 0.18);
      if (n === 7) playOn(music, gongClip(c, 146.8, 2.4), next, 0.22);
      if (n === g.notes.length - 1)
        playOn(music, gongClip(c, 73.4, 4.5), next, 0.4);
      if (g.drum > 0 && n % 2 === 0)
        playOn(
          music,
          kendangClip(c, n % 4 === 0 ? 95 : 240, n % 4 === 0 ? 0.28 : 0.14),
          next,
          0.12 * g.drum
        );
      next += g.beat;
      k++;
    }
  }, 120);
};

export const stopMusic = () => {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  try {
    cricketSrc?.stop();
  } catch {
    /* already stopped */
  }
  cricketSrc = null;
  try {
    bedSrc?.stop(ctx ? ctx.currentTime + 0.7 : 0);
  } catch {
    /* already stopped */
  }
  bedSrc = null;
  if (music && ctx) {
    const m = music;
    m.gain.cancelScheduledValues(ctx.currentTime);
    m.gain.setValueAtTime(m.gain.value, ctx.currentTime);
    m.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
    setTimeout(() => m.disconnect(), 800);
  }
  music = null;
};

/** dip the music under a solve or a recap, then bring it back */
export const duckMusic = (seconds: number) => {
  if (!music || !ctx) return;
  const t = ctx.currentTime;
  music.gain.cancelScheduledValues(t);
  music.gain.setValueAtTime(music.gain.value, t);
  music.gain.linearRampToValueAtTime(musicLevel * 0.25, t + 0.3);
  music.gain.linearRampToValueAtTime(musicLevel, t + seconds);
};

export const isMusicOn = () => music !== null;

export const setMusicLevel = (v: number) => {
  musicLevel = v;
  if (music && ctx) music.gain.setTargetAtTime(v, ctx.currentTime, 0.3);
};

// --- the Quest game's recordings ---------------------------------------------------
//
// Dalang Quest's own recorded gamelan and stage sounds, compressed into
// public/audio. Each is fetched once and decoded; until it arrives (or if it
// cannot be fetched) the synthesised version above plays instead.

type Rec =
  | 'gamelan'
  | 'opening'
  | 'cempala'
  | 'gong'
  | 'kendang-roll'
  | 'miss'
  | 'pickup'
  | 'cheer'
  | 'saweran';

const recs = new Map<Rec, AudioBuffer | null>();
const loading = new Map<Rec, Promise<AudioBuffer | null>>();

const loadRec = (name: Rec): Promise<AudioBuffer | null> => {
  const a = ac();
  if (!a) return Promise.resolve(null);
  const have = loading.get(name);
  if (have) return have;
  const p = fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`)
    .then((r) =>
      r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))
    )
    .then((b) => a.decodeAudioData(b))
    .then((buf) => {
      recs.set(name, buf);
      return buf;
    })
    .catch(() => {
      recs.set(name, null);
      return null;
    });
  loading.set(name, p);
  return p;
};

/** fetch the short stage sounds early, so the first knock is already there */
const preloadSfx = () => {
  for (const n of [
    'cempala',
    'gong',
    'pickup',
    'miss',
    'kendang-roll',
  ] as Rec[])
    void loadRec(n);
};

/** plays a recording if it has arrived; false means use the synthesised one */
const playRec = (name: Rec, gain: number, at = 0): boolean => {
  const buf = recs.get(name);
  const a = ac();
  if (!buf || !a) {
    void loadRec(name);
    return false;
  }
  play(buf, at, gain);
  return true;
};

/** the cempala knock on every move: the real wooden knocker when loaded */
export const knock = () => {
  preloadSfx();
  if (!playRec('cempala', 0.5)) tick();
};

/** a puppet lifted from the chest onto the screen */
export const lift = () => {
  if (!playRec('pickup', 0.45)) keprak();
};

/** the big gong: the recorded one when loaded */
export const bigGong = (at = 0) => {
  if (!playRec('gong', 0.6, at)) gong(at);
};

export const kendangRoll = () => {
  if (!playRec('kendang-roll', 0.5)) {
    kendang(true);
    kendang(true, 0.12);
    kendang(false, 0.26);
  }
};

/** not quite: the Quest game's miss */
export const miss = () => {
  if (!playRec('miss', 0.5)) wrongPhrase();
};

/** the audience cheers a gold solve */
export const cheer = () => {
  void loadRec('cheer').then((b) => b && playRec('cheer', 0.35));
};

/** saweran: coins tossed to the dalang when a pusaka is won */
export const saweran = () => {
  void loadRec('saweran').then((b) => b && playRec('saweran', 0.45));
};

let opening: { src: AudioBufferSourceNode; g: GainNode } | null = null;

/**
 * The opening music for the recap. It starts quietly and is faded out when
 * the play begins. Browsers hold it until the first tap.
 */
export const startOpening = () => {
  const a = ac();
  if (!a || opening) return;
  void loadRec('opening').then((buf) => {
    const c = ac();
    if (!buf || !c || opening) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.55, c.currentTime + 1.5);
    src.connect(g).connect(c.destination);
    src.start();
    opening = { src, g };
    src.onended = () => {
      if (opening?.src === src) opening = null;
    };
  });
};

export const stopOpening = (fade = 1.5) => {
  const o = opening;
  opening = null;
  if (!o || !ctx) return;
  const t = ctx.currentTime;
  o.g.gain.cancelScheduledValues(t);
  o.g.gain.setValueAtTime(o.g.gain.value, t);
  o.g.gain.linearRampToValueAtTime(0, t + fade);
  try {
    o.src.stop(t + fade + 0.05);
  } catch {
    /* already stopped */
  }
};

/** wake the sound on a tap (browsers keep it asleep until one) */
export const wakeAudio = () => {
  ac();
};

// dev only: lets the browser checks see the sound state
if (import.meta.env.DEV)
  Object.assign(window, {
    __dalangAudio: { isMusicOn, hasBed: () => bedSrc !== null },
  });

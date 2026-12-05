import type { Poly } from './grid.ts';
import type { PuzzlePublic, Setting } from './puzzle.ts';
import type { PlacedPolys } from './shadow.ts';

/**
 * Ornaments: the set pieces a dalang plants in the banana trunk beside the
 * wayang (the gunungan, a gate, a throne, trees, banners). They cast real
 * shadows on the kelir, a little softer than the wayang because they stand
 * further from the lamp. They are scenery: fixed, never moved, and never
 * scored (the match only looks at the wayang).
 *
 * Coordinates are kelir cells (200 x 120), y up from the bottom, like the
 * puppets. Each ornament is drawn about a foot point (x, base).
 */

export type OrnamentKind =
  | 'gunungan'
  | 'gapura'
  | 'tree'
  | 'banner'
  | 'throne'
  | 'rock'
  | 'boat'
  | 'cloud'
  | 'tent'
  | 'house'
  | 'lotus'
  | 'fire'
  | 'spears';

export type Ornament = {
  kind: OrnamentKind;
  /** foot point in kelir cells */
  x: number;
  /** size, 1 = natural */
  s: number;
  /** mirrored */
  flip: boolean;
};

const BASE = 6;

/** a polygon from [x, y] pairs around (x0, y0), scaled and maybe mirrored */
const shape = (
  pts: [number, number][],
  x0: number,
  y0: number,
  s: number,
  flip: boolean
): Poly => pts.flatMap(([x, y]) => [x0 + (flip ? -x : x) * s, y0 + y * s]);

const ellipse = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n = 16
): [number, number][] =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number];
  });

const diamond = (cx: number, cy: number, r: number): [number, number][] => [
  [cx, cy - r],
  [cx + r * 0.7, cy],
  [cx, cy + r],
  [cx - r * 0.7, cy],
];

const rect = (
  x0: number,
  y0: number,
  x1: number,
  y1: number
): [number, number][] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

type Parts = { solids: [number, number][][]; holes: [number, number][][] };

/** each ornament, with its foot at (0, 0), in cells at size 1 */
const DRAW: Record<OrnamentKind, () => Parts> = {
  // the kayon: a leaf-shaped mountain with the gate of the world at its foot
  gunungan: () => {
    const left: [number, number][] = [
      [-11, 0],
      [-11, 6],
      [-13, 12],
      [-14, 20],
      [-12, 28],
      [-9, 35],
      [-5, 41],
      [0, 47],
    ];
    const right = left
      .slice(0, -1)
      .reverse()
      .map(([x, y]) => [-x, y] as [number, number]);
    return {
      solids: [[...left, ...right]],
      holes: [
        rect(-3, 1, 3, 8),
        diamond(0, 15, 3),
        diamond(-6, 21, 2.2),
        diamond(6, 21, 2.2),
        diamond(0, 27, 2.6),
        diamond(-4, 34, 1.8),
        diamond(4, 34, 1.8),
        diamond(0, 40, 1.6),
      ],
    };
  },
  // candi bentar: the split gate, two stepped towers
  gapura: () => {
    const tower = (d: number): [number, number][] => [
      [d * 3, 0],
      [d * 12, 0],
      [d * 12, 10],
      [d * 11, 10],
      [d * 11, 18],
      [d * 10, 18],
      [d * 10, 26],
      [d * 9, 26],
      [d * 9, 33],
      [d * 7, 38],
      [d * 5, 33],
      [d * 5, 26],
      [d * 4, 26],
      [d * 4, 18],
      [d * 3, 18],
    ];
    return {
      solids: [tower(1), tower(-1)],
      holes: [rect(6.5, 12, 8.5, 15), rect(-8.5, 12, -6.5, 15)],
    };
  },
  // a waringin: trunk and a round crown with light through the leaves
  tree: () => ({
    solids: [
      [
        [-2, 0],
        [2, 0],
        [1.5, 16],
        [5, 22],
        [3, 23],
        [0.5, 19],
        [-0.5, 19],
        [-3, 23],
        [-5, 22],
        [-1.5, 16],
      ],
      ellipse(0, 30, 13, 10),
      ellipse(-8, 24, 6, 5, 10),
      ellipse(8, 24, 6, 5, 10),
    ],
    holes: [
      diamond(-5, 31, 1.8),
      diamond(4, 34, 1.8),
      diamond(0, 27, 1.6),
      diamond(7, 28, 1.4),
      diamond(-8, 26, 1.3),
    ],
  }),
  // umbul-umbul: a tall bamboo pole with a long curving pennant
  banner: () => ({
    solids: [
      rect(-0.8, 0, 0.8, 52),
      [
        [0.8, 50],
        [7, 46],
        [11, 38],
        [12, 28],
        [14, 22],
        [10, 30],
        [8, 38],
        [4, 44],
        [0.8, 45],
      ],
      ellipse(0, 53, 1.6, 1.6, 8),
    ],
    holes: [],
  }),
  // dampar: the king's throne, a tall back and a stepped seat
  throne: () => ({
    solids: [
      [
        [-9, 0],
        [9, 0],
        [9, 3],
        [7, 3],
        [7, 12],
        [8, 12],
        [8, 15],
        [5, 15],
        [5, 28],
        [3, 32],
        [0, 34],
        [-3, 32],
        [-5, 28],
        [-5, 15],
        [-8, 15],
        [-8, 12],
        [-7, 12],
        [-7, 3],
        [-9, 3],
      ],
    ],
    holes: [
      rect(-5, 4, 5, 10),
      ellipse(0, 24, 2.5, 3.5, 10),
      diamond(0, 30, 1.2),
    ],
  }),
  rock: () => ({
    solids: [
      [
        [-12, 0],
        [12, 0],
        [11, 6],
        [7, 11],
        [3, 12],
        [0, 15],
        [-5, 13],
        [-9, 9],
        [-11, 5],
      ],
    ],
    holes: [],
  }),
  // a perahu on the waves, mast and sail
  boat: () => ({
    solids: [
      [
        [-15, 6],
        [-11, 0],
        [11, 0],
        [15, 6],
        [13, 7],
        [10, 4],
        [-10, 4],
        [-13, 7],
      ],
      rect(-0.7, 4, 0.7, 34),
      [
        [1, 32],
        [11, 10],
        [1, 8],
      ],
    ],
    holes: [],
  }),
  // mega mendung, hung high: the cloud of the heavens
  cloud: () => ({
    solids: [
      ellipse(0, 0, 9, 4.5, 14),
      ellipse(-8, -1, 6, 3.5, 12),
      ellipse(8, -1, 6, 3.5, 12),
      ellipse(-3, 3, 5, 3.5, 12),
    ],
    holes: [ellipse(0, 0, 4, 1.6, 10)],
  }),
  tent: () => ({
    solids: [
      [
        [-13, 0],
        [-3, 0],
        [0, 9],
        [3, 0],
        [13, 0],
        [0, 24],
      ],
      rect(-0.6, 23, 0.6, 32),
      [
        [0.6, 31],
        [7, 29],
        [0.6, 27],
      ],
    ],
    holes: [],
  }),
  // a village joglo: a peaked roof on posts, a door of light
  house: () => ({
    solids: [
      rect(-10, 0, 10, 14),
      [
        [-15, 14],
        [15, 14],
        [7, 20],
        [4, 27],
        [-4, 27],
        [-7, 20],
      ],
    ],
    holes: [rect(-2.5, 0, 2.5, 9), rect(5, 6, 8, 10), rect(-8, 6, -5, 10)],
  }),
  // a lotus in a stone urn
  lotus: () => ({
    solids: [
      [
        [-5, 0],
        [5, 0],
        [6, 6],
        [-6, 6],
      ],
      rect(-0.6, 6, 0.6, 15),
      [
        [0, 15],
        [3, 17],
        [6, 22],
        [3, 21],
        [0, 25],
        [-3, 21],
        [-6, 22],
        [-3, 17],
      ],
      [
        [0.5, 10],
        [6, 13],
        [3, 10],
      ],
    ],
    holes: [],
  }),
  // flames: Alengka burning
  fire: () => ({
    solids: [
      [
        [-10, 0],
        [10, 0],
        [9, 6],
        [11, 14],
        [7, 10],
        [6, 18],
        [3, 13],
        [1, 24],
        [-2, 14],
        [-5, 19],
        [-6, 10],
        [-10, 15],
        [-9, 6],
      ],
    ],
    holes: [diamond(0, 7, 2.2), diamond(-5, 6, 1.4), diamond(5, 6, 1.4)],
  }),
  // a weapons rack: spears and a cross bar
  spears: () => ({
    solids: [
      rect(-9, 12, 9, 14),
      ...[-6, -2, 2, 6].flatMap((x) => [
        rect(x - 0.5, 0, x + 0.5, 34),
        [
          [x - 1.5, 34],
          [x, 39],
          [x + 1.5, 34],
        ] as [number, number][],
      ]),
    ],
    holes: [],
  }),
};

/** how high above the ground an ornament hangs (clouds float) */
const LIFT: Partial<Record<OrnamentKind, number>> = { cloud: 98 };

/** the ornament's outline in kelir cells, shifted for a second lamp */
export const ornamentPolys = (o: Ornament, shift = 0): PlacedPolys => {
  const d = DRAW[o.kind]();
  const y0 = LIFT[o.kind] ?? BASE;
  const x0 = o.x + shift;
  return {
    solids: d.solids.map((p) => shape(p, x0, y0, o.s, o.flip)),
    holes: d.holes.map((p) => shape(p, x0, y0, o.s, o.flip)),
  };
};

/** which set pieces fit which place */
const POOLS: Record<Setting, OrnamentKind[]> = {
  palace: ['throne', 'banner', 'gapura', 'tree'],
  mountain: ['rock', 'tree', 'cloud', 'rock'],
  forest: ['tree', 'tree', 'rock', 'tree'],
  sea: ['boat', 'rock', 'cloud', 'boat'],
  camp: ['tent', 'banner', 'spears', 'tent'],
  village: ['house', 'tree', 'banner', 'house'],
  garden: ['lotus', 'tree', 'gapura', 'lotus'],
  city: ['gapura', 'fire', 'house', 'fire'],
  heaven: ['cloud', 'gapura', 'cloud', 'cloud'],
};

/** a small, steady random number from a string */
const hash = (s: string): number => {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) {
    h ^= s.charCodeAt(k);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/**
 * The day's ornaments: two on quiet days, three at the weekend, chosen from
 * the place, always the same for the same day. The gunungan stands at the
 * side when a lakon opens, as a dalang plants it to begin the play.
 */
export const ornamentsFor = (
  p: Pick<PuzzlePublic, 'id' | 'setting' | 'weekday' | 'continues'> & {
    opens?: boolean;
  }
): Ornament[] => {
  const pool = POOLS[p.setting] ?? POOLS.palace;
  const h = hash(p.id);
  const count = p.weekday >= 5 ? 3 : 2;
  // stand at the screen's edges and, for clouds, high in the middle
  const spots = [
    { x: 9, s: 1 },
    { x: 191, s: 1 },
    { x: 176, s: 0.75 },
  ];
  const out: Ornament[] = [];
  let spot = 0;
  if (p.opens) {
    out.push({ kind: 'gunungan', x: 9, s: 1, flip: false });
    spot = 1;
  }
  for (let k = 0; out.length < count + (p.opens ? 1 : 0) && k < 8; k++) {
    const kind = pool[(h >>> (k * 3)) % pool.length]!;
    if (kind === 'cloud') {
      const x = [40, 100, 160][(h >>> (k * 2 + 5)) % 3]!;
      if (out.some((o) => o.kind === 'cloud' && o.x === x)) continue;
      out.push({ kind, x, s: 1, flip: false });
      continue;
    }
    const at = spots[spot];
    if (!at) continue;
    spot++;
    out.push({
      kind,
      x: at.x,
      s: at.s,
      flip: at.x > 100,
    });
  }
  return out;
};

/** every ornament's shadow, doubled on two-lamp nights */
export const ornamentShapes = (orns: Ornament[], lamps = 1): PlacedPolys[] =>
  orns.flatMap((o) =>
    lamps === 2
      ? [ornamentPolys(o), { ...ornamentPolys(o, 4), lamp: 1 }]
      : [ornamentPolys(o)]
  );

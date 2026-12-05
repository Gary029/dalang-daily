import type { Poly } from './grid.ts';
import type { PuzzlePublic, Setting } from './puzzle.ts';
import type { PlacedPolys } from './shadow.ts';

/**
 * Ornaments: the ricikan, the set pieces a dalang plants in the banana trunk
 * beside the wayang. Javanese sets keep them in groups: the gunungan or
 * kayon (gapuran and blumbangan), vehicles such as the kereta, animals
 * (gajah, kuda, naga, garuda, the tiger), plants (the waringin, the lotus),
 * buildings and regalia, and the rampogan, ranks of soldiers. The kayon
 * opens and closes a play and is planted at the right of the screen; in a
 * scene it can stand for a mountain, a tree, fire, waves or a cave.
 *
 * Each scene is dressed from its own story: the words of the title and the
 * scene line pick the pieces (a burning hall, a chariot on the road, the sea
 * and its naga), then the place fills what the story leaves. A faint far
 * layer stands behind the wayang, so the cloth never looks empty.
 *
 * Pieces cast real shadows but are scenery: fixed, never moved, never
 * scored (the match looks only at the wayang). Coordinates are kelir cells
 * (200 x 120), y up from the bottom, like the puppets.
 */

export type OrnamentKind =
  | 'gunungan'
  | 'gapura'
  | 'tree'
  | 'banner'
  | 'throne'
  | 'payung'
  | 'hall'
  | 'rock'
  | 'cave'
  | 'mountains'
  | 'boat'
  | 'waves'
  | 'naga'
  | 'garuda'
  | 'cloud'
  | 'tent'
  | 'house'
  | 'lotus'
  | 'fire'
  | 'spears'
  | 'army'
  | 'chariot'
  | 'elephant'
  | 'tiger'
  | 'deer'
  | 'bridge'
  | 'moon';

export type Ornament = {
  kind: OrnamentKind;
  /** foot point in kelir cells */
  x: number;
  /** size, 1 = natural */
  s: number;
  /** mirrored (faces left) */
  flip: boolean;
  /** stands far behind: very faint and soft */
  far?: boolean;
};

type P = [number, number][];
/** one cut piece of leather: solids, minus its carved holes */
type Piece = { solids: P[]; holes: P[] };

// --- drawing helpers ------------------------------------------------------------

const ell = (cx: number, cy: number, rx: number, ry: number, n = 18): P =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number];
  });

const rect = (x0: number, y0: number, x1: number, y1: number): P => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

const diamond = (cx: number, cy: number, r: number): P => [
  [cx, cy - r],
  [cx + r * 0.7, cy],
  [cx, cy + r],
  [cx - r * 0.7, cy],
];

/** a straight rod of width w */
const bar = (x0: number, y0: number, x1: number, y1: number, w: number): P => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * (w / 2);
  const ny = (dx / l) * (w / 2);
  return [
    [x0 + nx, y0 + ny],
    [x1 + nx, y1 + ny],
    [x1 - nx, y1 - ny],
    [x0 - nx, y0 - ny],
  ];
};

/** a ribbon along a path, tapering from w0 to w1 (branches, tails, the naga) */
const ribbon = (pts: P, w0: number, w1: number): P => {
  const left: P = [];
  const right: P = [];
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)]!;
    const [bx, by] = pts[Math.min(pts.length - 1, i + 1)]!;
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const w = (w0 + ((w1 - w0) * i) / Math.max(1, pts.length - 1)) / 2;
    const nx = (-(by - ay) / l) * w;
    const ny = ((bx - ax) / l) * w;
    left.push([x + nx, y + ny]);
    right.push([x - nx, y - ny]);
  });
  return [...left, ...right.reverse()];
};

/** a lumpy outline: tree crowns, clouds, bushes */
const lumpy = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lobes: number,
  amp: number,
  n = 72
): P =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    const r = 1 + amp * Math.abs(Math.sin((lobes * a) / 2));
    return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r] as [
      number,
      number,
    ];
  });

/** a left half from bottom to top, mirrored into a whole outline */
const mirrored = (left: P): P => [
  ...left,
  ...left
    .slice(0, -1)
    .reverse()
    .map(([x, y]) => [-x, y] as [number, number]),
];

const inside = (x: number, y: number, poly: P): boolean => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      c = !c;
  }
  return c;
};

/**
 * Tatahan: rows of small punched holes filling a shape, kept clear of its
 * edge, the way the leather of a wayang is carved so light shows through.
 */
const tatah = (
  poly: P,
  step: number,
  r: number,
  keep: (x: number, y: number) => boolean = () => true
): P[] => {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const out: P[] = [];
  const m = r * 2.2;
  let row = 0;
  for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) {
    const off = row++ % 2 ? step / 2 : 0;
    for (let x = Math.min(...xs) + off; x < Math.max(...xs); x += step) {
      if (
        inside(x, y, poly) &&
        inside(x + m, y, poly) &&
        inside(x - m, y, poly) &&
        inside(x, y + m, poly) &&
        inside(x, y - m, poly) &&
        keep(x, y)
      )
        out.push(diamond(x, y, r));
    }
  }
  return out;
};

const flame = (x: number, h: number, w: number): P => [
  [x - w, 0],
  [x + w, 0],
  [x + w * 0.9, h * 0.35],
  [x + w * 0.35, h * 0.62],
  [x + w * 0.55, h * 0.8],
  [x, h],
  [x - w * 0.2, h * 0.72],
  [x - w * 0.6, h * 0.82],
  [x - w * 0.45, h * 0.55],
  [x - w * 0.95, h * 0.38],
];

/** move an outline */
const shift = (p: P, dx: number, dy = 0): P =>
  p.map(([x, y]) => [x + dx, y + dy] as [number, number]);

/** a leg with a knee, thick at the body, a hoof or paw at the foot */
const leg = (
  x: number,
  top: number,
  knee: number,
  foot: number,
  w: number
): P =>
  ribbon(
    [
      [x, top],
      [x + knee, top * 0.5],
      [x + foot, 0],
    ],
    w,
    w * 0.6
  );

/** a wayang horse, facing right, feet at y = 0 */
const horse = (): Piece => {
  const body = ell(0, 13, 8.5, 4.4, 22);
  const solids: P[] = [
    body,
    ell(6, 13.5, 3.8, 4.2, 14),
    ell(-6, 13.6, 3.8, 4.2, 14),
    leg(6.5, 11, 1, 0.5, 2.2),
    leg(4.2, 11, -0.4, 0.6, 2.2),
    leg(-6, 11, -1.5, -0.5, 2.3),
    leg(-3.8, 11, -0.6, 0.4, 2.2),
    ribbon(
      [
        [7, 15],
        [9.5, 19],
        [10.6, 23],
      ],
      5,
      3.2
    ),
    [
      [9, 21.5],
      [10.5, 24.5],
      [15.5, 21.8],
      [16.6, 20.3],
      [15, 19.4],
      [11, 20.2],
    ],
    [
      [10, 24],
      [10.4, 26.8],
      [11.5, 24.2],
    ],
    ribbon(
      [
        [10.4, 24.6],
        [9.2, 25.8],
        [7.6, 26],
      ],
      1.3,
      0.4
    ),
    ribbon(
      [
        [-9.5, 15.5],
        [-12.6, 13.4],
        [-13.6, 8.5],
        [-12.6, 4.2],
      ],
      2.6,
      0.8
    ),
  ];
  for (let k = 0; k < 4; k++) {
    const x = 7.2 + k * 0.9;
    const y = 16.5 + k * 1.8;
    solids.push([
      [x, y],
      [x - 2.2, y + 0.6],
      [x + 0.2, y + 1.6],
    ]);
  }
  return {
    solids,
    holes: [
      ell(13.6, 21.4, 0.45, 0.45, 6),
      bar(11.2, 20.6, 15.5, 20.4, 0.35),
      ...tatah(ell(-0.5, 14, 4.8, 2.8, 16), 1.9, 0.42),
    ],
  };
};

// --- the pieces, each with its foot at (0, 0) at size 1 -------------------------

const DRAW: Record<OrnamentKind, () => Piece[]> = {
  /** the kayon gapuran: a flame-edged leaf over the gate of the world, the
   * tree of life inside it with its branches, a bull and a tiger at its foot */
  gunungan: () => {
    const side: P = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44;
      const y = 10 + 56 * t;
      let w =
        17 *
        Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * t)), 0.72) *
        (1 - 0.2 * t);
      if (t > 0.08 && t < 0.94) w += 1.1 * Math.sin(t * 46);
      side.push([-Math.max(0, w), y]);
    }
    const leaf = mirrored(side);
    const holes: P[] = [
      // the gate: two doors, the kala head above them
      rect(-9, 4.5, -1.6, 9.2),
      rect(1.6, 4.5, 9, 9.2),
      ell(0, 12.6, 2.6, 1.5, 12),
      // the tree of life: trunk and branches carved out
      ribbon(
        [
          [0, 15],
          [0.4, 24],
          [-0.3, 34],
          [0.3, 44],
          [0, 54],
        ],
        2,
        0.7
      ),
    ];
    for (let k = 0; k < 5; k++) {
      const y0 = 20 + k * 7;
      const reach = 10.5 - k * 1.4;
      for (const d of [-1, 1])
        holes.push(
          ribbon(
            [
              [0, y0],
              [d * reach * 0.5, y0 + 3],
              [d * reach, y0 + 6.5],
            ],
            1.3,
            0.4
          )
        );
    }
    // the bull and the tiger who guard the gate
    holes.push(ell(-7.5, 16.5, 3.2, 1.5, 12), ell(-10.7, 17.8, 1.2, 1.1, 8));
    holes.push(ell(7.5, 16.5, 3.2, 1.5, 12), ell(10.7, 17.8, 1.2, 1.1, 8));
    holes.push(
      ...tatah(leaf, 3.1, 0.62, (x, y) => y > 21 && Math.abs(x) > 2.2)
    );
    return [
      {
        solids: [rect(-15, 0, 15, 4), rect(-12.5, 4, 12.5, 11), leaf],
        holes,
      },
    ];
  },

  /** candi bentar: the split gate, two stepped towers with a kala in each */
  gapura: () => {
    const tower = (d: number): P => [
      [d * 3, 0],
      [d * 13, 0],
      [d * 13, 10],
      [d * 12, 10],
      [d * 12, 18],
      [d * 11, 18],
      [d * 11, 26],
      [d * 10, 26],
      [d * 10, 33],
      [d * 8.5, 36],
      [d * 8, 41],
      [d * 7, 36],
      [d * 5, 33],
      [d * 5, 26],
      [d * 4, 26],
      [d * 4, 18],
      [d * 3, 18],
    ];
    return [-1, 1].map((d) => {
      const t = tower(d);
      return {
        solids: [t],
        holes: [
          ell(d * 8, 14, 1.6, 2, 10),
          rect(d * 6, 21, d * 10, 22),
          rect(d * 6.5, 29, d * 9, 30),
          ...tatah(t, 2.6, 0.5, (_, y) => y < 9 || (y > 23 && y < 27)),
        ],
      };
    });
  },

  /** a waringin: rooted trunk, a crown of lobes, leaves punched through */
  tree: () => {
    const crown = lumpy(0, 34, 18, 12, 9, 0.12);
    const left = lumpy(-12, 26, 8, 5.5, 6, 0.16, 40);
    const right = lumpy(12, 26, 8, 5.5, 6, 0.16, 40);
    const top = lumpy(0, 45, 10, 5.5, 6, 0.16, 40);
    const keep = (x: number, y: number) => Math.round(x * 3 + y * 7) % 5 !== 0;
    return [
      {
        solids: [
          [
            [-7, 0],
            [-3.5, 1.5],
            [-2.2, 12],
            [-6.5, 20],
            [-5.2, 21],
            [-1.2, 16.5],
            [-0.5, 23],
            [0.5, 23],
            [1.2, 16.5],
            [5.2, 21],
            [6.5, 20],
            [2.2, 12],
            [3.5, 1.5],
            [7, 0],
          ],
          crown,
          left,
          right,
          top,
        ],
        holes: [
          ...tatah(crown, 3.2, 0.75, keep),
          ...tatah(left, 3, 0.65, keep),
          ...tatah(right, 3, 0.65, keep),
          ...tatah(top, 3, 0.65, keep),
          ribbon(
            [
              [0, 24],
              [-4, 29],
              [-9, 32],
            ],
            1,
            0.4
          ),
          ribbon(
            [
              [0, 26],
              [4, 31],
              [9, 34],
            ],
            1,
            0.4
          ),
        ],
      },
    ];
  },

  /** umbul-umbul: a bamboo pole, a long pennant with a fringe */
  banner: () => {
    const flag: P = [
      [0.8, 50],
      [7, 47],
      [11, 40],
      [12.5, 30],
      [15, 22],
      [10.5, 28],
      [8.5, 37],
      [4.5, 44],
      [0.8, 45.5],
    ];
    return [
      {
        solids: [
          rect(-0.8, 0, 0.8, 52),
          flag,
          ell(0, 53, 1.6, 1.6, 10),
          ...[0, 1, 2, 3].map(
            (k) =>
              [
                [0.8, 45.5 - k * 0.2],
                [2 + k * 2.6, 44.6 - k * 1.8],
                [1.4 + k * 2.6, 42.5 - k * 1.8],
              ] as P
          ),
        ],
        holes: [bar(3, 47, 10, 38, 0.6), ...tatah(flag, 2.2, 0.45)],
      },
    ];
  },

  /** dampar: the king's throne with its flame crest and carved panels */
  throne: () => {
    const body: P = [
      [-10, 0],
      [10, 0],
      [10, 3],
      [8, 3],
      [8, 12],
      [9, 12],
      [9, 15],
      [5.5, 15],
      [5.5, 28],
      [4.5, 31],
      [6, 33],
      [3, 33.5],
      [1.5, 37],
      [0, 40],
      [-1.5, 37],
      [-3, 33.5],
      [-6, 33],
      [-4.5, 31],
      [-5.5, 28],
      [-5.5, 15],
      [-9, 15],
      [-9, 12],
      [-8, 12],
      [-8, 3],
      [-10, 3],
    ];
    return [
      {
        solids: [body],
        holes: [
          rect(-5.5, 4.5, 5.5, 10.5),
          ell(0, 23, 2.6, 4, 14),
          diamond(0, 30.5, 1.3),
          ...tatah(body, 2.2, 0.42, (_, y) => y > 15.5 && y < 19.5),
        ],
      },
      // a carved lattice standing in the panel
      {
        solids: [
          bar(-5.5, 4.5, 5.5, 10.5, 0.7),
          bar(-5.5, 10.5, 5.5, 4.5, 0.7),
        ],
        holes: [],
      },
    ];
  },

  /** songsong: the tiered royal parasol, fringed, on a tall staff */
  payung: () => {
    const solids: P[] = [rect(-0.6, 0, 0.6, 46), ell(0, 47, 1.2, 1.8, 10)];
    const holes: P[] = [];
    for (let k = 0; k < 3; k++) {
      const y = 45 - k * 5;
      const wt = 2.5 + k * 3;
      const wb = 6.5 + k * 3.8;
      const tier: P = [
        [-wb, y - 4],
        [wb, y - 4],
        [wt, y],
        [-wt, y],
      ];
      solids.push(tier);
      for (let x = -wb; x < wb - 0.5; x += 1.6)
        solids.push([
          [x, y - 4],
          [x + 1.6, y - 4],
          [x + 0.8, y - 5.6],
        ]);
      for (let x = -wb + 2; x < wb - 1.5; x += 2.2)
        holes.push(diamond(x, y - 2, 0.55));
    }
    return [{ solids, holes }];
  },

  /** a pendopo of the kraton: plinth, pillars, the three-tiered joglo roof */
  hall: () => {
    const roof1: P = [
      [-33, 20],
      [33, 20],
      [22, 27],
      [-22, 27],
    ];
    const roof2: P = [
      [-22, 27],
      [22, 27],
      [13, 33.5],
      [-13, 33.5],
    ];
    const roof3: P = [
      [-13, 33.5],
      [13, 33.5],
      [5, 42],
      [-5, 42],
    ];
    const solids: P[] = [
      rect(-30, 0, 30, 2),
      rect(-26, 2, 26, 3.5),
      roof1,
      roof2,
      roof3,
      ell(0, 43.5, 1.6, 2.2, 10),
    ];
    for (const x of [-24, -14, -5, 5, 14, 24])
      solids.push(rect(x - 1, 3.5, x + 1, 20));
    for (let x = -32; x < 32; x += 2.6)
      solids.push([
        [x, 20],
        [x + 2.6, 20],
        [x + 1.3, 18.6],
      ]);
    return [
      {
        solids,
        holes: [
          ...tatah(roof1, 2.4, 0.5),
          ...tatah(roof3, 2.2, 0.45),
          rect(-12, 29.5, 12, 30.5),
        ],
      },
    ];
  },

  rock: () => {
    const r: P = [
      [-12, 0],
      [12, 0],
      [11, 6],
      [7, 11],
      [3, 12],
      [0, 15],
      [-5, 13],
      [-9, 9],
      [-11, 5],
    ];
    return [
      {
        solids: [r],
        holes: [
          ribbon(
            [
              [-6, 4],
              [-3, 8],
              [-4, 11],
            ],
            0.8,
            0.3
          ),
          ribbon(
            [
              [4, 3],
              [6, 7],
            ],
            0.8,
            0.3
          ),
        ],
      },
    ];
  },

  /** a cave in the rock: a hermit's mouth of the mountain */
  cave: () => {
    const rock: P = [
      [-17, 0],
      [-16, 10],
      [-12, 19],
      [-4, 24],
      [5, 23],
      [12, 18],
      [16, 9],
      [17, 0],
    ];
    return [
      {
        solids: [rock],
        holes: [
          [
            [-6, -1],
            [-6, 7],
            [-3.5, 11],
            [0, 12.5],
            [3.5, 11],
            [6, 7],
            [6, -1],
          ],
          ribbon(
            [
              [-12, 6],
              [-10, 12],
              [-7, 16],
            ],
            0.9,
            0.3
          ),
          ribbon(
            [
              [10, 5],
              [11, 11],
            ],
            0.9,
            0.3
          ),
          ...tatah(rock, 3, 0.45, (x, y) => y > 14 && Math.abs(x) < 9),
        ],
      },
    ];
  },

  /** distant ridges, for the far layer */
  mountains: () => [
    {
      solids: [
        [
          [-110, 0],
          [-82, 22],
          [-68, 15],
          [-42, 44],
          [-24, 30],
          [-6, 52],
          [16, 30],
          [34, 40],
          [58, 18],
          [76, 28],
          [110, 0],
        ],
      ],
      holes: [],
    },
  ],

  /** a perahu: carved hull, mast, sail with its seams */
  boat: () => {
    const hull: P = [
      [-16, 6],
      [-12, 0],
      [12, 0],
      [16, 6],
      [14, 7.5],
      [11, 4.5],
      [-11, 4.5],
      [-14, 7.5],
    ];
    const sail: P = [
      [1, 33],
      [12, 10],
      [1, 8],
    ];
    return [
      {
        solids: [hull, rect(-0.7, 4, 0.7, 36), sail, ell(0, 37, 1, 1.4, 8)],
        holes: [
          ...tatah(rect(-10, 0.8, 10, 3.8), 2.2, 0.5),
          bar(2, 12, 8, 13, 0.4),
          bar(2, 19, 6, 21, 0.4),
          bar(2, 26, 4, 28, 0.4),
        ],
      },
    ];
  },

  /** the sea along the foot of the screen, curling waves */
  waves: () => {
    const band: P = [[-6, 0]];
    for (let x = -6; x <= 206; x += 2)
      band.push([x, 5.5 + 2.2 * Math.sin(x * 0.21) + 0.8 * Math.sin(x * 0.53)]);
    band.push([206, 0]);
    const holes: P[] = [];
    for (let x = 2; x < 200; x += 15) {
      const y = 5.5 + 2.2 * Math.sin(x * 0.21) + 0.8 * Math.sin(x * 0.53) - 2.2;
      holes.push(ell(x, y, 1.6, 1, 10), ell(x + 2.4, y - 1.4, 0.8, 0.6, 8));
    }
    return [{ solids: [band], holes }];
  },

  /** a naga: a sinuous crowned serpent, scales punched along its body */
  naga: () => {
    const spine: P = [];
    for (let i = 0; i <= 34; i++)
      spine.push([-34 + i * 2, 12 + 6 * Math.sin(i * 0.42)]);
    const head: P = [
      [32, 10],
      [38, 11],
      [42, 13],
      [40, 15],
      [37, 15.5],
      [38, 19],
      [36, 17.5],
      [35, 21],
      [33.5, 18],
      [31.5, 20],
      [31, 16],
    ];
    const holes: P[] = [ell(36.5, 13.6, 0.8, 0.6, 8)];
    spine.forEach(([x, y], i) => {
      if (i % 2 === 0 && i > 3 && i < 33)
        holes.push(diamond(x, y, 0.5 + (i / 34) * 0.6));
    });
    return [
      {
        solids: [ribbon(spine, 1, 5.5), head],
        holes,
      },
    ];
  },

  /** garuda with wings spread, feathers cut through */
  garuda: () => {
    const wing: P = [
      [-2, 11],
      [-8, 13],
      [-14, 15],
      [-20, 18],
      [-26, 22],
      [-23, 20],
      [-25, 18.5],
      [-21, 17],
      [-23, 15],
      [-18, 14.5],
      [-19, 12],
      [-14, 12],
      [-14, 9.5],
      [-9, 10],
      [-3, 7],
    ];
    const other = wing.map(([x, y]) => [-x, y] as [number, number]);
    const body = ell(0, 12, 3.2, 6.5, 16);
    const tail: P = [
      [-2, 7],
      [2, 7],
      [5, 0],
      [2, 2],
      [0, -1],
      [-2, 2],
      [-5, 0],
    ];
    const head: P = [
      [-2, 17],
      [2, 17],
      [2.6, 20],
      [5, 20.5],
      [2.4, 21.6],
      [1, 24],
      [-0.5, 23],
      [-2, 25],
      [-2.2, 21],
    ];
    return [
      {
        solids: [wing, other, body, tail, head],
        holes: [
          bar(-6, 11.5, -20, 17, 0.5),
          bar(-6, 10.5, -17, 13, 0.5),
          bar(6, 11.5, 20, 17, 0.5),
          bar(6, 10.5, 17, 13, 0.5),
          ell(1.4, 20.6, 0.5, 0.5, 6),
          diamond(0, 12, 1.2),
          diamond(0, 8.5, 0.8),
        ],
      },
    ];
  },

  /** mega mendung, the rain cloud, in concentric bands */
  cloud: () => [
    {
      solids: [lumpy(0, 0, 12, 4.5, 7, 0.2)],
      holes: [lumpy(0, 0, 8.6, 2.9, 7, 0.18)],
    },
    { solids: [lumpy(0, 0, 5.8, 1.6, 7, 0.16)], holes: [] },
  ],

  /** a pakuwon: an army's tent with its pennant */
  tent: () => {
    const t: P = [
      [-14, 0],
      [-3.5, 0],
      [0, 9],
      [3.5, 0],
      [14, 0],
      [0, 25],
    ];
    return [
      {
        solids: [
          t,
          rect(-0.6, 24, 0.6, 33),
          [
            [0.6, 32],
            [7.5, 30],
            [0.6, 28],
          ],
        ],
        holes: [
          bar(-10, 2, -1, 20, 0.5),
          bar(10, 2, 1, 20, 0.5),
          ...tatah(t, 2.4, 0.45, (_, y) => y > 11 && y < 18),
        ],
      },
    ];
  },

  /** a village joglo: peaked roof on posts, a door of light */
  house: () => {
    const roof: P = [
      [-16, 14],
      [16, 14],
      [7.5, 20],
      [4, 27],
      [-4, 27],
      [-7.5, 20],
    ];
    return [
      {
        solids: [rect(-11, 0, 11, 14), roof],
        holes: [
          rect(-2.5, 0, 2.5, 9),
          rect(5, 6, 8.5, 10),
          rect(-8.5, 6, -5, 10),
          ...tatah(roof, 2.2, 0.42),
        ],
      },
    ];
  },

  /** a blumbangan: a pond of lotus leaves and flowers */
  lotus: () => {
    const flower = (x: number, y: number, s: number): P => [
      [x, y],
      [x + 2 * s, y + 1.5 * s],
      [x + 4.2 * s, y + 5.5 * s],
      [x + 1.8 * s, y + 4.6 * s],
      [x, y + 8 * s],
      [x - 1.8 * s, y + 4.6 * s],
      [x - 4.2 * s, y + 5.5 * s],
      [x - 2 * s, y + 1.5 * s],
    ];
    return [
      {
        solids: [
          ell(0, 1.2, 15, 1.6, 20),
          ell(-8, 3.2, 5, 1.2, 14),
          ell(7, 3, 6, 1.3, 14),
          rect(-0.5, 2, 0.5, 13),
          flower(0, 12.5, 1),
          rect(-6.5, 2, -5.7, 8),
          flower(-6.1, 7.6, 0.7),
          rect(9.6, 2, 10.4, 6),
        ],
        holes: [diamond(0, 16.2, 1), bar(-12, 1.2, 12, 1.2, 0.35)],
      },
    ];
  },

  /** flames: a hall burning, many tongues with light inside */
  fire: () => {
    const tongues: P[] = [
      flame(-8, 15, 4.5),
      flame(-3, 22, 5),
      flame(3, 26, 5.5),
      flame(8.5, 18, 4.5),
      flame(0, 12, 9),
    ];
    return [
      {
        solids: tongues,
        holes: [
          flame(-3, 11, 1.8),
          flame(3, 13, 2),
          diamond(8.4, 7, 1.2),
          diamond(-8, 6, 1.1),
        ],
      },
    ];
  },

  /** a weapons rack */
  spears: () => [
    {
      solids: [
        rect(-10, 12, 10, 14),
        rect(-10, 24, 10, 25.5),
        ...[-7, -3.5, 0, 3.5, 7].flatMap((x) => [
          rect(x - 0.45, 0, x + 0.45, 34),
          [
            [x - 1.4, 34],
            [x, 39.5],
            [x + 1.4, 34],
          ] as P,
        ]),
      ],
      holes: [],
    },
  ],

  /** rampogan: a rank of foot soldiers with spears and round shields */
  army: () => {
    const solids: P[] = [];
    const holes: P[] = [];
    for (let k = 0; k < 6; k++) {
      const x = -15 + k * 6;
      const h = k % 2 ? 0 : 1.2;
      solids.push(
        ell(x, 17.5 + h, 1.7, 1.9, 10),
        [
          [x - 2.3, 7],
          [x + 2.3, 7],
          [x + 1.6, 15.8 + h],
          [x - 1.6, 15.8 + h],
        ],
        bar(x - 1, 7.5, x - 1.8, 0, 1.1),
        bar(x + 1, 7.5, x + 1.8, 0, 1.1),
        bar(x + 2.8, 3, x + 3.8, 32 + h, 0.55),
        [
          [x + 3.1, 32 + h],
          [x + 4.4, 36 + h],
          [x + 4.5, 32 + h],
        ],
        ell(x - 2.6, 11 + h * 0.3, 2, 3.2, 14)
      );
      holes.push(
        diamond(x - 2.6, 11 + h * 0.3, 1),
        ell(x + 0.6, 17.8 + h, 0.4, 0.4, 6)
      );
    }
    return [{ solids, holes }];
  },

  /** a kereta and its horse: spoked wheels, canopy, harness */
  chariot: () => {
    const wheel = (cx: number): Piece => ({
      solids: [ell(cx, 7, 7, 7, 28)],
      holes: [ell(cx, 7, 5.6, 5.6, 28)],
    });
    const spokes = (cx: number): Piece => ({
      solids: [
        ell(cx, 7, 1.4, 1.4, 10),
        ...[0, 1, 2, 3].map((k) => {
          const a = (k / 4) * Math.PI;
          return bar(
            cx - Math.cos(a) * 5.8,
            7 - Math.sin(a) * 5.8,
            cx + Math.cos(a) * 5.8,
            7 + Math.sin(a) * 5.8,
            0.7
          );
        }),
      ],
      holes: [],
    });
    const box: P = [
      [-9, 9],
      [15, 9],
      [19, 13],
      [17.5, 17.5],
      [15, 15.5],
      [-9, 15.5],
    ];
    const body: Piece = {
      solids: [
        box,
        bar(-7, 15.5, -7, 30, 0.9),
        bar(12, 15.5, 12, 30, 0.9),
        [
          [-11, 30],
          [16, 30],
          [11.5, 34],
          [-6.5, 34],
        ],
        ell(2.5, 35.5, 1.4, 2, 10),
        bar(17, 12.5, 24, 12.5, 0.7),
      ],
      holes: [
        ...tatah(rect(-8, 10, 14, 14.8), 2.2, 0.48),
        ...tatah(
          [
            [-10, 30.6],
            [15, 30.6],
            [11, 33.5],
            [-6, 33.5],
          ],
          2,
          0.42
        ),
      ],
    };
    const h = horse();
    return [
      wheel(0),
      spokes(0),
      body,
      {
        solids: h.solids.map((q) => shift(q, 33)),
        holes: h.holes.map((q) => shift(q, 33)),
      },
    ];
  },

  /** a war elephant with its howdah */
  elephant: () => {
    const howdah: P = [
      [-8, 20],
      [6, 20],
      [6, 25],
      [8.5, 25],
      [5, 29],
      [1, 31],
      [-3, 29],
      [-10.5, 25],
      [-8, 25],
    ];
    return [
      {
        solids: [
          ell(0, 13, 13, 8, 24),
          ell(12, 15.5, 6.2, 6.8, 18),
          ribbon(
            [
              [16, 13],
              [19, 8.5],
              [19.6, 3.5],
              [18, 1],
            ],
            3.6,
            1.4
          ),
          rect(-11, 0, -7, 9),
          rect(-5, 0, -1, 8),
          rect(4, 0, 8, 8),
          rect(9, 0, 13, 10),
          ribbon(
            [
              [-13, 14],
              [-15, 10],
              [-15.4, 6.5],
            ],
            0.9,
            0.5
          ),
          howdah,
          ell(-1, 32, 0.9, 1.4, 8),
        ],
        holes: [
          ell(14.4, 18, 0.7, 0.7, 8),
          ribbon(
            [
              [8.5, 21],
              [6.6, 16],
              [9, 11.5],
            ],
            0.7,
            0.5
          ),
          ...tatah(howdah, 2, 0.42),
          ...tatah(ell(0, 13, 9, 4.5, 18), 3, 0.45, (_, y) => y > 13),
        ],
      },
      // the tusk, pale ivory: a piece of its own so it reads in the shadow
      {
        solids: [
          ribbon(
            [
              [15, 10.5],
              [18, 8.6],
              [20.5, 9.8],
            ],
            1.2,
            0.4
          ),
        ],
        holes: [],
      },
    ];
  },

  /** a forest tiger, stripes cut through */
  tiger: () => {
    const body = ell(0, 7.6, 8.6, 3.7, 22);
    return [
      {
        solids: [
          body,
          ell(6, 7.8, 3.2, 3.8, 14),
          ell(-6, 7.6, 3, 3.6, 14),
          leg(6, 6, 0.8, 1.2, 2.1),
          leg(3.8, 6, -0.2, 0.4, 2),
          leg(-6, 6, -1.2, -0.4, 2.2),
          leg(-3.8, 6, -0.4, 0.6, 2),
          ell(7.2, 0.6, 1.5, 0.7, 8),
          ell(4.4, 0.6, 1.4, 0.7, 8),
          ell(-6.4, 0.6, 1.5, 0.7, 8),
          ell(-3.2, 0.6, 1.4, 0.7, 8),
          ell(10.4, 9.8, 3.5, 3.1, 16),
          ell(13.3, 8.8, 1.7, 1.4, 10),
          [
            [8.6, 12],
            [9.1, 14.4],
            [10.4, 12.6],
          ],
          [
            [11.2, 12.6],
            [12.4, 14.4],
            [12.6, 12],
          ],
          ribbon(
            [
              [-8.4, 9],
              [-11.4, 11.4],
              [-12.4, 14.8],
              [-11, 17.2],
              [-9, 16.8],
            ],
            1.8,
            0.7
          ),
        ],
        holes: [
          ...[-6, -3.6, -1.2, 1.2, 3.6, 6].map((x) =>
            ribbon(
              [
                [x, 4.6],
                [x + 0.6, 7.6],
                [x + 0.1, 10.6],
              ],
              0.8,
              0.3
            )
          ),
          ell(11.6, 10.6, 0.55, 0.45, 6),
          bar(13.2, 8.2, 14.6, 7.8, 0.3),
        ],
      },
    ];
  },

  /** a kijang, a deer with branching antlers and a spotted coat */
  deer: () => {
    const body = ell(0, 10, 7, 3.2, 20);
    return [
      {
        solids: [
          body,
          ell(4.8, 10.2, 2.8, 3.1, 12),
          leg(5, 8, 0.6, 0.2, 1.3),
          leg(3.4, 8, -0.4, 0.4, 1.3),
          leg(-5, 8, -1.2, -0.2, 1.4),
          leg(-3.2, 8, -0.4, 0.4, 1.3),
          ribbon(
            [
              [5.2, 11.5],
              [6.9, 15],
              [7.8, 17.6],
            ],
            2.8,
            1.7
          ),
          [
            [6.6, 17],
            [11.4, 17.6],
            [12, 16.3],
            [8.2, 15.2],
          ],
          [
            [7.8, 18],
            [6.4, 20],
            [8.6, 18.6],
          ],
          ribbon(
            [
              [8.2, 18.4],
              [8.6, 21.4],
              [7.6, 24.4],
              [5.6, 26.4],
            ],
            0.7,
            0.35
          ),
          ribbon(
            [
              [8.5, 21],
              [10.4, 23],
            ],
            0.55,
            0.3
          ),
          ribbon(
            [
              [8, 23.4],
              [9.8, 25.8],
            ],
            0.5,
            0.3
          ),
          ribbon(
            [
              [6.8, 25.2],
              [5.6, 27.8],
            ],
            0.45,
            0.25
          ),
          [
            [-6.6, 11],
            [-8.6, 12.6],
            [-7, 9.8],
          ],
        ],
        holes: [
          ...tatah(body, 2.2, 0.5, (_, y) => y > 9.6),
          ell(9.6, 16.8, 0.38, 0.38, 6),
        ],
      },
    ];
  },

  /** the moon and a few stars, for night scenes */
  moon: () => {
    const outer = ell(0, 0, 6, 6, 28);
    return [
      {
        solids: [
          outer,
          ...[
            [-16, -4, 1],
            [-11, 5, 0.8],
            [12, 6, 0.9],
            [18, -2, 1.1],
            [-22, 3, 0.7],
          ].map(([x, y, r]) => diamond(x!, y!, r! * 1.6)),
        ],
        holes: [ell(2.6, 1.6, 5.2, 5.2, 28)],
      },
    ];
  },

  /** Situbanda: the causeway of stones laid across the sea */
  bridge: () => {
    const solids: P[] = [];
    for (let k = 0; k < 13; k++) {
      const x = -36 + k * 6;
      const y = 6 + 4 * Math.sin((k / 12) * Math.PI);
      solids.push(lumpy(x, y, 3.6, 2.4, 5, 0.12, 24));
    }
    solids.push(rect(-38, 0, -33, 6), rect(33, 0, 38, 6));
    return [{ solids, holes: [] }];
  },
};

/** how high above the ground a piece hangs (clouds float, birds fly) */
const LIFT: Partial<Record<OrnamentKind, number>> = {
  cloud: 100,
  garuda: 78,
  moon: 104,
};

const area = (p: P) => {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    a += (p[j]![0] - p[i]![0]) * (p[j]![1] + p[i]![1]);
  return a;
};

/** all outlines wound one way, so overlapping pieces fill instead of cancel */
const wound = (p: P): P => (area(p) < 0 ? [...p].reverse() : p);

const place = (p: P, o: Ornament, y0: number, shift: number): Poly =>
  wound(p).flatMap(([x, y]) => [
    o.x + shift + (o.flip ? -x : x) * o.s,
    y0 + y * o.s,
  ]);

/** one ornament's outline pieces in kelir cells, shifted for a second lamp */
export const ornamentPolys = (o: Ornament, shift = 0): PlacedPolys[] => {
  const y0 = LIFT[o.kind] ?? (o.kind === 'waves' ? 0 : 6);
  return DRAW[o.kind]().map((piece) => ({
    solids: piece.solids.map((p) => place(p, o, y0, shift)),
    holes: piece.holes.map((p) => place(p, o, y0, shift)),
    ...(o.far ? { far: true } : {}),
  }));
};

// --- dressing a scene from its story --------------------------------------------

/** what the words of a scene ask for (Indonesian names included) */
const CUES: [RegExp, OrnamentKind[]][] = [
  [
    /\b(fire|burn|burns|burning|flame|flames|blaze|alight|ash|ashes)\b/,
    ['fire'],
  ],
  [/\b(hall|bale|pendopo|pavilion)\b/, ['hall']],
  [
    /\b(chariot|chariots|kereta|horse|horses|ride|rides|road|journey|sets? out|set off)\b/,
    ['chariot'],
  ],
  [/\b(elephant|elephants|gajah)\b/, ['elephant']],
  [
    /\b(army|armies|troops|soldiers?|war|battle|battlefield|march|siege|camp|kurusetra|bharatayuda)\b/,
    ['army'],
  ],
  [/\b(dragon|naga|serpent|snake|snakes)\b/, ['naga']],
  [/\b(garuda|bird|birds|eagle|jatayu|wings?|flies|flew)\b/, ['garuda']],
  [/\b(deer|kijang|golden deer|kidang)\b/, ['deer']],
  [/\b(tiger|tigers|macan|beast|beasts|wild)\b/, ['tiger']],
  [
    /\b(cave|tunnel|underground|gua|hermit|hermitage|pertapan|meditates?|meditation)\b/,
    ['cave'],
  ],
  [/\b(bridge|causeway|situbanda|stones across)\b/, ['bridge']],
  [
    /\b(throne|king|queen|court|audience|jejer|kraton|crown|crowned|prabu|raja)\b/,
    ['throne', 'payung'],
  ],
  [
    /\b(sea|ocean|waves?|samudra|shore|island|bathes?|river)\b/,
    ['waves', 'boat'],
  ],
  [/\b(forest|woods?|jungle|alas|trees?|hunt|hunting)\b/, ['tree']],
  [/\b(garden|taman|lotus|pond|flower|flowers)\b/, ['lotus']],
  [/\b(village|house|home|farm|desa|hut)\b/, ['house']],
  [/\b(night|nights|stars?|moon|moonlight|bulan|dark|darkness)\b/, ['moon']],
  [
    /\b(gods?|heaven|heavens|kahyangan|guru|narada|dewa|sky|clouds?)\b/,
    ['cloud'],
  ],
  [/\b(gate|gates|gapura|enter|enters)\b/, ['gapura']],
  [/\b(banner|banners|flag|flags|standard)\b/, ['banner']],
];

/** what each place has when the story leaves room */
const PLACE: Record<
  Setting,
  { far: OrnamentKind; near: OrnamentKind[]; ground?: OrnamentKind }
> = {
  palace: { far: 'hall', near: ['throne', 'payung', 'banner'] },
  mountain: { far: 'mountains', near: ['cave', 'tree', 'rock'] },
  forest: { far: 'tree', near: ['tree', 'tiger', 'deer'] },
  sea: { far: 'naga', near: ['boat', 'rock'], ground: 'waves' },
  camp: { far: 'tent', near: ['army', 'banner', 'tent', 'spears'] },
  village: { far: 'house', near: ['house', 'tree', 'banner'] },
  garden: { far: 'gapura', near: ['lotus', 'tree', 'gapura'] },
  city: { far: 'hall', near: ['gapura', 'house', 'banner'] },
  heaven: { far: 'cloud', near: ['gapura', 'cloud'] },
};

/** pieces that go only in one band, never at the screen's sides */
const BANDS: Partial<Record<OrnamentKind, 'ground' | 'top'>> = {
  waves: 'ground',
  bridge: 'ground',
  cloud: 'top',
  garuda: 'top',
  moon: 'top',
};
/** big pieces that read best far behind the wayang */
const FAR_ONLY: OrnamentKind[] = ['hall', 'mountains', 'naga'];

/** a small, steady random number from a string */
const hash = (s: string): number => {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) {
    h ^= s.charCodeAt(k);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** the pieces a scene's words call for, in the order they matter */
export const cuesOf = (text: string): OrnamentKind[] => {
  const t = text.toLowerCase();
  const out: OrnamentKind[] = [];
  for (const [re, kinds] of CUES)
    if (re.test(t)) for (const k of kinds) if (!out.includes(k)) out.push(k);
  return out;
};

/**
 * The day's scene dressing: a far piece behind everything, a piece at each
 * side of the screen, and the sea, a bridge, clouds or a garuda when the
 * story has them. Always the same for the same day. When a lakon opens, the
 * gunungan stands at the right, where a dalang plants it.
 */
export const ornamentsFor = (
  p: Pick<PuzzlePublic, 'id' | 'setting' | 'weekday'> &
    Partial<Pick<PuzzlePublic, 'title' | 'scene'>> & { opens?: boolean }
): Ornament[] => {
  const place = PLACE[p.setting] ?? PLACE.palace;
  const h = hash(p.id);
  const cues = cuesOf(`${p.title ?? ''} ${p.scene ?? ''}`);
  const out: Ornament[] = [];

  // far behind: what the story names if it is big, else the place's own
  const far = cues.find((c) => FAR_ONLY.includes(c)) ?? place.far;
  out.push(
    far === 'tree'
      ? { kind: 'tree', x: 70, s: 1.3, flip: false, far: true }
      : far === 'tent'
        ? { kind: 'tent', x: 100, s: 1.6, flip: false, far: true }
        : far === 'cloud'
          ? { kind: 'cloud', x: 100, s: 2.2, flip: false, far: true }
          : {
              kind: far,
              x: 100,
              s: far === 'mountains' ? 1 : far === 'naga' ? 1.5 : 1.45,
              flip: (h & 1) === 1,
              far: true,
            }
  );
  if (far === 'tree')
    out.push({ kind: 'tree', x: 132, s: 1.1, flip: true, far: true });

  // the bands: ground and sky
  const ground =
    cues.find((c) => BANDS[c] === 'ground') ?? place.ground ?? null;
  if (ground)
    out.push(
      ground === 'waves'
        ? { kind: 'waves', x: 0, s: 1, flip: false }
        : { kind: ground, x: 100, s: 1.2, flip: false }
    );
  const sky = cues.find((c) => BANDS[c] === 'top');
  if (sky === 'moon')
    out.push({ kind: 'moon', x: 150 - (h % 3) * 46, s: 1, flip: false });
  else if (sky === 'garuda')
    out.push({ kind: 'garuda', x: 150 - (h % 3) * 50, s: 1, flip: false });
  else if (sky === 'cloud' || p.setting === 'heaven') {
    out.push({ kind: 'cloud', x: 46, s: 1, flip: false });
    out.push({ kind: 'cloud', x: 154, s: 0.85, flip: true });
  }

  // the sides: the story first, then the place
  const sides = [
    ...cues.filter((c) => !BANDS[c] && !FAR_ONLY.includes(c)),
    ...place.near.filter((_, k) => k !== h % 2).concat(place.near),
  ].filter((c, k, all) => all.indexOf(c) === k && !BANDS[c]);
  const wide: OrnamentKind[] = ['chariot', 'elephant', 'army', 'tiger', 'deer'];
  const at = (kind: OrnamentKind, right: boolean): Ornament => {
    const big = wide.includes(kind);
    return {
      kind,
      // wide pieces stand further in and face the middle
      x: right ? (big ? 178 : 189) : big ? 16 : 11,
      s: kind === 'chariot' ? 0.85 : kind === 'army' ? 0.9 : 1,
      flip: right,
    };
  };
  if (p.opens) {
    out.push({ kind: 'gunungan', x: 186, s: 1, flip: false });
    if (sides[0]) out.push(at(sides[0], false));
  } else {
    if (sides[0]) out.push(at(sides[0], false));
    if (sides[1]) out.push(at(sides[1], true));
  }
  return out;
};

/** every ornament's shadow, doubled on two-lamp nights */
export const ornamentShapes = (orns: Ornament[], lamps = 1): PlacedPolys[] =>
  orns.flatMap((o) =>
    lamps === 2 && !o.far
      ? [
          ...ornamentPolys(o),
          ...ornamentPolys(o, 4).map((q) => ({ ...q, lamp: 1 })),
        ]
      : ornamentPolys(o)
  );

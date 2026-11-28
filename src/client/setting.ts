import type { Setting } from '../shared/puzzle.ts';

/**
 * The scene's setting, painted very faintly into the cloth behind the
 * shadows, the way a lit kelir hints at a place. It is decoration only: the
 * match is scored on the shadow grid and never sees it.
 */

const cache = new Map<string, HTMLCanvasElement>();

const INK = '#6b4a2a';

export const settingLayer = (
  w: number,
  h: number,
  setting: Setting
): HTMLCanvasElement => {
  const key = `${w}x${h}:${setting}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = INK;
  g.strokeStyle = INK;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // fractions of the cloth, y measured from the top
  const X = (f: number) => f * w;
  const Y = (f: number) => f * h;
  const blob = (x: number, y: number, r: number) => {
    g.beginPath();
    g.ellipse(X(x), Y(y), X(r), X(r) * 0.8, 0, 0, Math.PI * 2);
    g.fill();
  };
  const tree = (x: number, s: number) => {
    g.fillRect(X(x - 0.012 * s), Y(0.45), X(0.024 * s), Y(0.55));
    blob(x, 0.32, 0.07 * s);
    blob(x - 0.05 * s, 0.4, 0.055 * s);
    blob(x + 0.05 * s, 0.4, 0.055 * s);
    blob(x, 0.18, 0.05 * s);
  };
  const house = (x: number, wd: number, ht: number) => {
    g.fillRect(X(x - wd / 2), Y(1 - ht), X(wd), Y(ht));
    g.beginPath();
    g.moveTo(X(x - wd * 0.7), Y(1 - ht));
    g.lineTo(X(x), Y(1 - ht - 0.16));
    g.lineTo(X(x + wd * 0.7), Y(1 - ht));
    g.closePath();
    g.fill();
  };
  const tent = (x: number, wd: number) => {
    g.beginPath();
    g.moveTo(X(x - wd / 2), Y(1));
    g.lineTo(X(x), Y(0.55));
    g.lineTo(X(x + wd / 2), Y(1));
    g.closePath();
    g.fill();
    g.lineWidth = X(0.004);
    g.beginPath();
    g.moveTo(X(x), Y(0.55));
    g.lineTo(X(x), Y(0.42));
    g.lineTo(X(x + 0.04), Y(0.45));
    g.stroke();
  };

  switch (setting) {
    case 'palace': {
      // a joglo roof across the top and the pendopo's pillars at the sides
      g.beginPath();
      g.moveTo(X(0.22), Y(0.2));
      g.lineTo(X(0.38), Y(0.07));
      g.lineTo(X(0.62), Y(0.07));
      g.lineTo(X(0.78), Y(0.2));
      g.closePath();
      g.fill();
      g.fillRect(X(0.3), Y(0.2), X(0.4), Y(0.025));
      for (const x of [0.05, 0.14, 0.86, 0.95])
        g.fillRect(X(x), Y(0.22), X(0.018), Y(0.78));
      break;
    }
    case 'mountain': {
      g.globalAlpha = 0.7;
      g.beginPath();
      g.moveTo(X(-0.05), Y(1));
      g.lineTo(X(0.22), Y(0.3));
      g.lineTo(X(0.38), Y(0.55));
      g.lineTo(X(0.55), Y(0.22));
      g.lineTo(X(0.8), Y(0.62));
      g.lineTo(X(0.92), Y(0.45));
      g.lineTo(X(1.05), Y(1));
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
      break;
    }
    case 'forest':
      tree(0.07, 1.2);
      tree(0.2, 0.8);
      tree(0.82, 0.9);
      tree(0.94, 1.25);
      break;
    case 'sea': {
      g.lineWidth = X(0.006);
      for (let row = 0; row < 4; row++) {
        const y = 0.72 + row * 0.08;
        g.beginPath();
        for (let x = -0.05; x < 1.05; x += 0.08) {
          g.moveTo(X(x), Y(y));
          g.quadraticCurveTo(X(x + 0.02), Y(y - 0.04), X(x + 0.04), Y(y));
          g.quadraticCurveTo(X(x + 0.06), Y(y + 0.03), X(x + 0.08), Y(y));
        }
        g.stroke();
      }
      break;
    }
    case 'camp':
      tent(0.09, 0.16);
      tent(0.9, 0.18);
      break;
    case 'village':
      house(0.08, 0.12, 0.3);
      house(0.92, 0.12, 0.34);
      g.fillRect(X(0.18), Y(0.62), X(0.01), Y(0.38));
      g.fillRect(X(0.16), Y(0.6), X(0.05), Y(0.06));
      break;
    case 'garden': {
      tree(0.08, 1.1);
      for (const x of [0.78, 0.86, 0.94]) {
        g.fillRect(X(x), Y(0.82), X(0.006), Y(0.18));
        blob(x, 0.8, 0.018);
      }
      break;
    }
    case 'city': {
      house(0.07, 0.11, 0.42);
      house(0.18, 0.08, 0.3);
      house(0.86, 0.09, 0.36);
      house(0.95, 0.1, 0.46);
      // Alengka burning: flames over the roofs
      g.fillStyle = '#a8461b';
      for (const [x, y] of [
        [0.07, 0.4],
        [0.18, 0.54],
        [0.95, 0.36],
      ] as const) {
        g.beginPath();
        g.moveTo(X(x - 0.03), Y(y));
        g.quadraticCurveTo(X(x - 0.03), Y(y - 0.12), X(x), Y(y - 0.2));
        g.quadraticCurveTo(X(x + 0.03), Y(y - 0.1), X(x + 0.03), Y(y));
        g.closePath();
        g.fill();
      }
      break;
    }
    case 'heaven': {
      for (const [x, y, r] of [
        [0.1, 0.12, 0.05],
        [0.17, 0.1, 0.06],
        [0.24, 0.13, 0.045],
        [0.78, 0.1, 0.05],
        [0.86, 0.08, 0.065],
        [0.93, 0.12, 0.045],
      ] as const)
        blob(x, y, r);
      g.lineWidth = X(0.003);
      for (let k = 0; k < 7; k++) {
        g.beginPath();
        g.moveTo(X(0.5), Y(-0.05));
        g.lineTo(X(0.2 + k * 0.1), Y(0.35));
        g.stroke();
      }
      break;
    }
  }
  cache.set(key, c);
  return c;
};

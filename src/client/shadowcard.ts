import type { PlacedPolys } from '../shared/shadow.ts';
import type { Setting } from '../shared/puzzle.ts';
import { drawKelir } from './kelir.ts';

/**
 * A picture of your solved scene to keep or send: the lit kelir with your
 * shadow and the day's ornaments, the title, and how it went. Only your own
 * answer is drawn, and only after the solve.
 */
export const shadowCard = async (a: {
  shadow: PlacedPolys[];
  ornaments: PlacedPolys[] | undefined;
  setting: Setting;
  title: string;
  lakon: string;
  line: string;
  where: string;
}): Promise<Blob | null> => {
  const W = 1080;
  const KH = Math.round((W * 120) / 200);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = KH + 260;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#1b1220';
  g.fillRect(0, 0, c.width, c.height);
  const k = document.createElement('canvas');
  k.width = W;
  k.height = KH;
  drawKelir(k, {
    shadow: a.shadow,
    target: null,
    selected: null,
    glow: 1,
    setting: a.setting,
    ornaments: a.ornaments,
  });
  g.drawImage(k, 0, 0);
  g.fillStyle = '#e9b44c';
  g.font = '600 30px Nunito, sans-serif';
  g.fillText(`Dalang · ${a.lakon}`, 48, KH + 62);
  g.fillStyle = '#f6ead2';
  g.font = '700 54px Lora, serif';
  g.fillText(a.title.slice(0, 34), 48, KH + 130);
  g.font = '500 34px Nunito, sans-serif';
  g.fillText(a.line, 48, KH + 186);
  g.fillStyle = '#b9a6c4';
  g.font = '500 28px Nunito, sans-serif';
  g.fillText(a.where, 48, KH + 234);
  return new Promise((done) => c.toBlob((b) => done(b), 'image/png'));
};

/** share the picture where the browser can, else download it */
export const saveCard = async (blob: Blob, name: string): Promise<string> => {
  const file = new File([blob], name, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return 'Picture shared';
    }
  } catch {
    /* cancelled or blocked: fall back to a download */
  }
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'Picture saved';
  } catch {
    return 'This app cannot save pictures here. Take a screenshot instead.';
  }
};

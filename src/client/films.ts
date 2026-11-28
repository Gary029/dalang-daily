import type { SceneShot } from '../shared/api.ts';
import { monthOf } from '../shared/puzzle.ts';
import tales from '../shared/tales.json';

/** which of your saved scenes go into which film */

const TALES = tales as { id: string; lakon: string }[];

/** your latest scene for each chapter of a lakon, in story order */
export const lakonScenes = (scenes: SceneShot[], lakon: string): SceneShot[] =>
  TALES.filter((t) => t.lakon === lakon).flatMap((t) => {
    const mine = scenes.filter((q) => q.id === t.id);
    return mine.length ? [mine[mine.length - 1]!] : [];
  });

/** a film per calendar month you have scenes in, newest first */
export const monthFilms = (scenes: SceneShot[], today: number) => {
  const months = new Map<string, { label: string; scenes: SceneShot[] }>();
  for (const q of scenes) {
    const m = monthOf(q.day);
    const entry = months.get(m.key) ?? { label: m.label, scenes: [] };
    entry.scenes.push(q);
    months.set(m.key, entry);
  }
  const now = monthOf(today).key;
  return [...months.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 3)
    .map(([key, v]) => ({
      key,
      label: v.label,
      current: key === now,
      scenes: [...v.scenes].sort((a, b) => a.day - b.day),
    }));
};

export { applyTool, closeness, type Side, type Tool } from '../shared/moves.ts';
import type { Tool } from '../shared/moves.ts';

export type ToolButton = { tool: Tool; label: string; icon: string };

/**
 * The pad for a puzzle's joint level: 0 front shoulder, 1 + elbow,
 * 2 + back arm (the side switch appears), 3 + head.
 */
export const toolsFor = (level: number): ToolButton[] => [
  { tool: 'left', label: 'Left', icon: 'left' },
  { tool: 'right', label: 'Right', icon: 'right' },
  { tool: 'far', label: 'Farther', icon: 'far' },
  { tool: 'near', label: 'Closer', icon: 'near' },
  { tool: 'tiltL', label: 'Tilt', icon: 'tiltL' },
  { tool: 'tiltR', label: 'Tilt', icon: 'tiltR' },
  { tool: 'flip', label: 'Flip', icon: 'flip' },
  ...(level >= 3
    ? [{ tool: 'head' as const, label: 'Head', icon: 'head' }]
    : []),
  { tool: 'shoulder', label: level >= 1 ? 'Shoulder' : 'Arm', icon: 'arm' },
  ...(level >= 1
    ? [{ tool: 'elbow' as const, label: 'Elbow', icon: 'elbow' }]
    : []),
];

/** from Thursday the meter is gone; at the weekend so is the red overflow */
export const showsMeter = (weekday: number) => weekday < 3;
export const showsOverflow = (weekday: number) => weekday < 5;

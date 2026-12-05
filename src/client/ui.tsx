import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { drawPuppet, type ArtStyle } from './art.ts';

/** the Blender-rendered card art (tools/blender/build_wayang.py) */
const artUrl = (id: string, arm: number) =>
  `${import.meta.env.BASE_URL}art/${id}-${arm}.webp`;

/** a faint warm edge so dark puppets read on the dark chest */
const EDGE: CSSProperties = {
  filter: 'drop-shadow(0 0 1px rgba(255, 228, 180, 0.85))',
};
const GOLD_LEAF: CSSProperties = {
  filter:
    'drop-shadow(0 0 5px rgba(255, 205, 90, 0.9)) saturate(1.15) brightness(1.08)',
};

/** a puppet: the 3D card art, or drawn on a canvas when locked or offline */
export const PuppetArt = (props: {
  id: string;
  style?: ArtStyle;
  arm?: number;
  className?: string;
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { id, style = 'painted', arm = 0 } = props;
  const src = artUrl(id, Math.min(2, Math.max(0, arm)));
  const [failed, setFailed] = useState<string | null>(null);
  const useImage = style !== 'locked' && failed !== src;
  useEffect(() => {
    const c = ref.current;
    if (useImage || !c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.max(8, Math.round(r.width * dpr));
    c.height = Math.max(8, Math.round(r.height * dpr));
    drawPuppet(c, id, style, arm);
  }, [id, style, arm, useImage]);
  if (useImage)
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={props.className ?? 'puppet-art'}
        style={{
          objectFit: 'contain',
          objectPosition: '50% 100%',
          minWidth: 0,
          ...(style === 'gold' ? GOLD_LEAF : EDGE),
        }}
        onError={() => setFailed(src)}
      />
    );
  return (
    <canvas
      ref={ref}
      className={props.className ?? 'puppet-art'}
      aria-hidden="true"
    />
  );
};

export type IconName =
  | 'left'
  | 'right'
  | 'near'
  | 'far'
  | 'tiltL'
  | 'tiltR'
  | 'arm'
  | 'flip'
  | 'chest'
  | 'album'
  | 'hint'
  | 'sound'
  | 'mute'
  | 'back'
  | 'reset'
  | 'close'
  | 'elbow'
  | 'head'
  | 'swap'
  | 'undo'
  | 'book'
  | 'trophy'
  | 'image';

const PATHS: Record<IconName, string> = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  near: 'M12 4v16M4 12h16',
  far: 'M4 12h16',
  tiltL: 'M8 7H4V3M4.6 7.4A8 8 0 1 1 4 13',
  tiltR: 'M16 7h4V3M19.4 7.4A8 8 0 1 0 20 13',
  arm: 'M6 20l4-8 3-6m0 0l4 2m-4-2l-1 4',
  flip: 'M12 3v18M9 7l-5 5 5 5M15 7l5 5-5 5',
  chest: 'M4 10h16v9H4zM4 10l2-5h12l2 5M10 14h4',
  album: 'M5 4h10v16H5zM15 6l4 1-3 13',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16 8a5 5 0 0 1 0 8',
  mute: 'M4 9v6h4l5 4V5L8 9H4zM16 9l5 6M21 9l-5 6',
  back: 'M15 5l-7 7 7 7',
  reset: 'M4 4v6h6M5.5 15a8 8 0 1 0 1.9-8.3L4 10',
  close: 'M6 6l12 12M18 6L6 18',
  elbow: 'M5 20l7-7 7 3M12 13l-1-7',
  head: 'M12 4a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM8 20c0-4 8-4 8 0M7 7l-3-2M17 7l3-2',
  swap: 'M7 7h11l-3-3M17 17H6l3 3',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  book: 'M4 5c3-1 5-1 8 1c3-2 5-2 8-1v14c-3-1-5-1-8 1c-3-2-5-2-8-1zM12 6v14',
  trophy:
    'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
};

export const Icon = (props: { name: IconName; size?: number }) => (
  <svg
    width={props.size ?? 20}
    height={props.size ?? 20}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[props.name]} />
  </svg>
);

export const Modal = (props: {
  children: ReactNode;
  onClose?: () => void;
  className?: string;
}) => (
  <div className="modal-back" onClick={props.onClose}>
    <div
      className={`modal ${props.className ?? ''}`}
      onClick={(e) => e.stopPropagation()}
      role="dialog"
    >
      {props.children}
    </div>
  </div>
);

/** kawung batik as a CSS background, drawn as SVG */
export const KAWUNG = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36"><g fill="none" stroke="#d8a84a" stroke-opacity="0.09" stroke-width="1.2"><ellipse cx="18" cy="9" rx="5" ry="8"/><ellipse cx="18" cy="27" rx="5" ry="8"/><ellipse cx="9" cy="18" rx="8" ry="5"/><ellipse cx="27" cy="18" rx="8" ry="5"/><circle cx="18" cy="18" r="1.5"/></g></svg>'
)}")`;

/** a pusaka's picture: a dark silhouette until found, gold leaf at par */
export const PusakaArt = (props: {
  id: string;
  grade?: 'card' | 'gold' | undefined;
  className?: string;
}) => (
  <img
    src={`${import.meta.env.BASE_URL}pusaka/${props.id}.webp`}
    alt=""
    aria-hidden="true"
    draggable={false}
    className={props.className ?? 'puppet-art'}
    style={{
      objectFit: 'contain',
      minWidth: 0,
      ...(props.grade === 'gold'
        ? GOLD_LEAF
        : props.grade
          ? {}
          : { filter: 'brightness(0) opacity(0.55)' }),
    }}
  />
);

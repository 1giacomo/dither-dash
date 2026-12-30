import './select.css';
import { COLOR } from '../design/palette';
import { ditherRect } from '../design/dither';
import { beside, slide, wayTo } from '../design/ring';
import { drawText } from '../design/text';
import { H, paintMap, W } from './picture';
import { mapById, MAPS } from '.';

export interface MapSelectOptions {
  /** The map to begin with. null = "Surprise me". */
  current: string | null;
  /** Another one is in the middle now. null = any map. */
  onPick(mapId: string | null): void;
  /** The one in the middle was pressed: off to it. */
  onGo(): void;
}
export interface MapSelect {
  /** The one before (−1) or after (1), from wherever the focus is. */
  step(by: 1 | -1): void;
  /** What the one in the middle is called. */
  readonly name: string;
  /** CSS pixels for a pixel of the pictures. Also after the window has changed. */
  fit(scale: number): void;
  destroy(): void;
}

/** The pictures that are painted already. */
const pictures = new Map<string, CanvasImageSource>();

/** "Surprise me" shows slices of these, with a question mark in front. */
const SLICES = MAPS.slice(1, 5);
function drawSurprise(g: CanvasRenderingContext2D, x: number, y: number): void {
  const wide = W / SLICES.length;
  SLICES.forEach((map, i) => {
    const done = pictures.get(map.id);
    if (done) g.drawImage(done, i * wide, 0, wide, H, x + i * wide, y, wide, H);
    g.fillStyle = COLOR.night;
    if (i) g.fillRect(x + i * wide - 1, y, 2, H);
  });
  g.fillStyle = COLOR.night;
  g.fillRect(x + W / 2 - 32, y + H / 2 - 40, 64, 80);
  drawText(g, '?', x + W / 2, y + H / 2 - 25, COLOR.gold, 10, 'center');
}

/** In pixels of the pictures: the frame around one, the gap to the next, and how much of that can be seen. */
const RIM = 1, GAP = 6, PEEK = 40, PITCH = W + 2 * RIM + GAP;
/** How much of the ones at the side is dark. */
const DIM = 0.55;
/** CSS pixels a finger has to go for the next one, and ms between two steps of a wheel. */
const SWIPE = 30, WHEEL = 180;

/**
 * The worlds, one huge picture at a time. The ones before and after peek in at
 * the sides, and it goes round without an end, beginning at "Surprise me".
 * Click one at the side, swipe, or use a wheel to move it, see also `step`.
 * Whoever shows it writes the name. Needs `fit` once.
 */
export function mountMapSelect(root: HTMLElement, options: MapSelectOptions): MapSelect {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const strip = document.createElement('div'), g = document.createElement('canvas').getContext('2d')!;
  g.canvas.height = H + 2 * RIM;
  strip.className = 'map-select';
  strip.setAttribute('role', 'radiogroup');
  strip.setAttribute('aria-label', 'Map');
  g.canvas.setAttribute('aria-hidden', 'true');
  strip.append(g.canvas);

  const choices = [{ id: null, name: 'Surprise me' }, ...MAPS].map(({ id, name }, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', name);
    button.addEventListener('click', () => { if (i === chosen) options.onGo(); else pick(i, true); });
    strip.append(button);
    return { id, name, button };
  });
  const count = choices.length;
  let chosen = Math.max(0, choices.findIndex(c => c.id === options.current)), at = chosen, scale = 1, stale = true;

  const show = () => choices.forEach(({ button }, i) => {
    button.setAttribute('aria-checked', String(i === chosen));
    button.tabIndex = i === chosen ? 0 : -1;
  });
  const pick = (index: number, focus = false) => {
    const had = focus || choices.some(c => c.button === document.activeElement);
    chosen = index;
    show();
    if (had) { choices[chosen]!.button.hidden = false; choices[chosen]!.button.focus({ preventScroll: true }); }
    options.onPick(choices[chosen]!.id);
  };
  const step = (by: 1 | -1) => pick(beside(count, chosen, by));

  // ── Mouse and fingers ───────────────────────────────────────────────────
  let from: number | null = null, swiped = false, wheeled = 0, turned = -Infinity;
  strip.addEventListener('pointerdown', e => { from = e.clientX; swiped = false; });
  strip.addEventListener('pointermove', e => {
    if (from === null || !e.buttons || Math.abs(e.clientX - from) < SWIPE) return;
    step(e.clientX < from ? 1 : -1);
    from = null; swiped = true;
  });
  // a swipe is not also a click on whatever it ends on
  strip.addEventListener('click', e => { if (swiped) { e.stopPropagation(); swiped = false; } }, true);
  strip.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.timeStamp - turned < WHEEL) return;
    wheeled += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheeled) < 20) return;
    step(wheeled > 0 ? 1 : -1);
    wheeled = 0; turned = e.timeStamp;
  }, { passive: false });

  // ── Drawing ─────────────────────────────────────────────────────────────
  /** The pictures that are needed and not there yet: first what is in the middle, then what peeks in, then what comes after that. */
  const missing = () => [0, 1, -1, 2, -2].map(by => choices[beside(count, chosen, by)]!.id)
    .flatMap(id => (id === null ? SLICES.map(map => map.id) : [id])).filter(id => !pictures.has(id) && !asked.has(id));
  /** Paints them, so that nothing ever stutters. null = there can't be one here. */
  let painter: Worker | null | undefined;
  const asked = new Set<string>();
  const arrived = (id: string, picture: CanvasImageSource) => { pictures.set(id, picture); stale = true; };
  function ask(): void {
    const ids = missing();
    if (!ids.length) return;
    if (painter === undefined) {
      try {
        painter = new Worker(new URL('./picture-worker.ts', import.meta.url), { type: 'module' });
        painter.onmessage = ({ data }) => arrived(data.id, data.picture);
        painter.onerror = () => { painter = null; asked.clear(); };
      } catch { painter = null; }
    }
    if (painter) for (const id of ids) { asked.add(id); painter.postMessage(id); }
    // one after the other then, and none while it slides
    else if (at === chosen) arrived(ids[0]!, paintMap(mapById(ids[0]!)));
  }

  function draw(): void {
    const wide = g.canvas.width;
    g.clearRect(0, 0, wide, g.canvas.height);
    choices.forEach(({ id, button }, i) => {
      const away = wayTo(count, at, i), x = Math.round(wide / 2 - W / 2 + away * PITCH);
      button.hidden = x > wide || x + W < 0;
      if (button.hidden) return;
      button.style.left = `${(x - RIM) * scale}px`;
      g.fillStyle = i === chosen ? COLOR.gold : COLOR.line;
      g.fillRect(x - RIM, 0, W + 2 * RIM, H + 2 * RIM);
      g.fillStyle = COLOR.night;
      g.fillRect(x, RIM, W, H);
      const picture = id === null ? null : pictures.get(id);
      if (id === null) drawSurprise(g, x, RIM); else if (picture) g.drawImage(picture, x, RIM);
      ditherRect(g, { x, y: RIM, w: W, h: H }, COLOR.night, Math.min(1, Math.abs(away)) * DIM);
    });
  }

  show();
  root.append(strip);
  let last = performance.now(), request = requestAnimationFrame(function frame(now) {
    request = requestAnimationFrame(frame);
    const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (at !== chosen) { at = slide(count, at, chosen, passed, calm.matches); stale = true; }
    if (stale) { stale = false; draw(); }
    ask();
  });
  return {
    step,
    get name() { return choices[chosen]!.name; },
    fit(size) {
      scale = size;
      const wide = Math.min(Math.floor((strip.parentElement?.clientWidth || W) / scale), W + 2 * (RIM + GAP + PEEK));
      g.canvas.width = wide;
      strip.style.width = `${wide * scale}px`; strip.style.height = `${(H + 2 * RIM) * scale}px`;
      strip.style.setProperty('--wide', `${(W + 2 * RIM) * scale}px`);
      stale = true;
    },
    destroy() { cancelAnimationFrame(request); painter?.terminate(); strip.remove(); },
  };
}

/** A picture of a whole gamepad, in the same pixels as everything else. Buttons are the caps of caps.ts, at their real places. */
import type { Vec } from '../core/types';
import { capArt, CROSS_SIZE, drawCap, drawCross, type PadKind, type PadPart } from './caps';
import { bayer } from './dither';
import { COLOR } from './palette';

type G = CanvasRenderingContext2D;

export const PAD_SIZE = { w: 152, h: 104 } as const;
const MID = PAD_SIZE.w / 2;

/** Middle of each button. PlayStation has the cross on top and both sticks below, the others have a stick on top. */
export function padSpot(kind: PadKind, part: PadPart): Vec {
  const sony = kind === 'dualsense' || kind === 'dualshock', at = (x: number, y: number): Vec => ({ x, y });
  const face = at(MID + 39, 41), high = at(MID - 39, 41), low = at(MID - 20, 63);
  switch (part) {
    case 'l2': return at(MID - 41, 4);
    case 'r2': return at(MID + 41, 4);
    case 'l1': return at(MID - 41, 16);
    case 'r1': return at(MID + 41, 16);
    case 'top': return at(face.x, face.y - 12);
    case 'bottom': return at(face.x, face.y + 12);
    case 'left': return at(face.x - 12, face.y);
    case 'right': return at(face.x + 12, face.y);
    case 'select': return sony ? at(MID - 17, 30) : at(MID - 10, 40);
    case 'start': return sony ? at(MID + 17, 30) : at(MID + 10, 40);
    case 'right stick': case 'right stick up': case 'r3': return at(MID + 20, 63);
    case 'dpad': case 'up': case 'down': case 'west': case 'east': return sony ? high : low;
    default: return sony ? low : high;
  }
}

// ── The body ──────────────────────────────────────────────────────────────

const smooth = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
/** How far (x, y) is from the edge of the body, negative inside. It is the same on both sides. */
function depth(x: number, y: number): number {
  const sx = Math.abs(x + 0.5 - MID), box = (cx: number, cy: number, w: number, h: number, r: number): number => {
    const qx = Math.abs(sx - cx) - w + r, qy = Math.abs(y + 0.5 - cy) - h + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  // the grip: from the shoulder down and outwards
  const ax = 42, ay = 43, bx = 57, by = 85, t = Math.max(0, Math.min(1, ((sx - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  const grip = Math.hypot(sx - ax - (bx - ax) * t, y - ay - (by - ay) * t) - (22 - 8 * t);
  return smooth(box(0, 47, 52, 27, 14), grip, 9);
}

let body: Uint8Array | null = null;
/** 1 outline, 2 light edge, 3 lit, 4 plain, 5 shadow. */
function shape(): Uint8Array {
  if (body) return body;
  const { w, h } = PAD_SIZE, out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = depth(x, y);
    if (d > 0) continue;
    const up = depth(x, y - 2) > d + 1.2, dark = bayer(x, y);
    out[y * w + x] = d > -1.1 ? 1 : d > -2.2 && up ? 2 : (52 - y) / 60 > dark ? 3 : (y - 52) / 60 > dark ? 5 : 4;
  }
  return body = out;
}

/** The gamepad. `lit`: the buttons somebody needs. The others are only hinted at. */
export function drawGamepad(g: G, kind: PadKind, lit: readonly PadPart[], x: number, y: number): void {
  const { w, h } = PAD_SIZE, cells = shape(), paints = ['', COLOR.dim, COLOR.dim, COLOR.plum, COLOR.line, COLOR.panel];
  const cap = (part: PadPart) => {
    const { x: cx, y: cy } = padSpot(kind, part), name = `${kind} ${part}`, art = capArt(name);
    drawCap(g, name, x + Math.round(cx - art.w / 2), y + Math.round(cy - art.h / 2), lit.includes(part) ? false : 'quiet');
  };
  // the shoulders stick out behind it
  for (const part of ['l2', 'r2', 'l1', 'r1'] as const) cap(part);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const value = cells[py * w + px]!;
    if (!value) continue;
    g.fillStyle = paints[value]!;
    g.fillRect(x + px, y + py, 1, 1);
  }
  const at = padSpot(kind, 'dpad'), arms = lit.filter(p => p === 'up' || p === 'down' || p === 'west' || p === 'east');
  drawCross(g, x + Math.round(at.x - CROSS_SIZE.w / 2), y + Math.round(at.y - CROSS_SIZE.h / 2), [], !lit.includes('dpad') && !arms.length);
  for (const part of ['stick', 'right stick', 'select', 'start', 'left', 'top', 'right', 'bottom'] as const) cap(part);
}

import type { Piece, PieceDef, Rect } from '../../core/types';
import { PLAYER_H, PLAYER_W, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { box, param } from '../kit';
import { airColors, brightSky, centerOf, drawCase, drawChevron, drawEdge, loop, POINTS, rim, turnTo } from './parts';

/** How quickly the player takes on the speed of the wind, per second. */
const CATCH = 12;

const range = (p: Piece): number => param(p, 'range', 6) * TILE;
const strength = (p: Piece): number => param(p, 'strength', 14) * TILE;

/** The air in front of the fan. */
export function airColumn(p: Piece): Rect {
  const r = pieceRect(p), d = POINTS[p.rot]!, long = range(p);
  if (d.x) return { x: d.x > 0 ? r.x + r.w : r.x - long, y: r.y, w: long, h: r.h };
  return { x: r.x, y: d.y > 0 ? r.y + r.h : r.y - long, w: r.w, h: long };
}

/**
 * Wind, not a rocket: it pushes towards its own speed and dies down with the
 * distance. Pointing up it lifts the player to about two thirds of its range,
 * where they hover.
 */
export const fan: PieceDef = {
  type: 'gadget.fan', name: 'Fan', role: 'gadget', danger: 0.2,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  rotations: [0, 1, 2, 3],
  params: [
    { key: 'range', label: 'Range', min: 3, max: 12, step: 1, default: 6, unit: 'tiles' },
    { key: 'strength', label: 'Wind speed', min: 8, max: 24, step: 1, default: 14, unit: 'tiles/s' },
  ],
  reach: p => {
    const r = pieceRect(p), a = airColumn(p), x = Math.min(r.x, a.x), y = Math.min(r.y, a.y);
    return { x, y, w: Math.max(r.x + r.w, a.x + a.w) - x, h: Math.max(r.y + r.h, a.y + a.h) - y };
  },
  occupies: p => [pieceRect(p)], // things may stand in the wind
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid')],
  force: (rt, player) => {
    const a = airColumn(rt.piece), d = POINTS[rt.piece.rot]!, long = range(rt.piece), c = centerOf(player);
    // half in the wind, half the push
    const inside = d.x
      ? (Math.min(player.y + PLAYER_H, a.y + a.h) - Math.max(player.y, a.y)) / PLAYER_H
      : (Math.min(player.x + PLAYER_W, a.x + a.w) - Math.max(player.x, a.x)) / PLAYER_W;
    const away = d.x > 0 ? c.x - a.x : d.x < 0 ? a.x + a.w - c.x : d.y > 0 ? c.y - a.y : a.y + a.h - c.y;
    if (inside <= 0 || away < 0 || away >= long) return null;
    const wind = strength(rt.piece) * (1 - (away / long) ** 2);
    const speed = player.vx * d.x + player.vy * d.y;
    const push = Math.min(wind * 1.25, Math.max(0, wind - speed)) * CATCH * inside;
    return { x: d.x * push, y: d.y * push };
  },

  draw: (g, rt, view) => {
    const p = rt.piece, r = pieceRect(p), long = range(p), time = view.time * (view.calm ? 0.5 : 1);
    drawCase(g, r);
    g.save();
    const { across, along } = turnTo(g, p), left = -across / 2, mouth = -along / 2, air = airColors();

    // air: a haze that thins out, and streaks as fast as the wind that cool down on the way
    for (let i = 0; i < 6; i++) {
      ditherRect(g, { x: left, y: mouth - Math.round(((i + 1) * long) / 6), w: across, h: Math.ceil(long / 6) }, air[3], (brightSky() ? 0.3 : 0.4) - i * 0.05);
    }
    for (let x = 1; x < across; x += 3) for (let i = 0; i < 2; i++) {
      const id = p.id * 57 + x * 3 + i;
      const way = loop((time * strength(p) * (0.55 + noise(id) * 0.35)) / long + noise(id, 1));
      const y = Math.round(mouth - way * long), tall = Math.round((6 + noise(id, 2) * 10) * (1 - way * 0.6));
      const bottom = Math.min(y + tall, mouth);
      g.fillStyle = air[way < 0.3 ? 0 : way < 0.6 ? 1 : way < 0.85 ? 2 : 3];
      g.fillRect(left + x, y, 1, bottom - y);
    }

    // rotor behind a grille: two blades seen from the side, one after the other
    const turn = time * 18, reach = across / 2 - 3;
    for (const [blade, color] of [[Math.cos(turn), COLOR.gold], [Math.sin(turn), COLOR.ink]] as const) {
      const wide = Math.round(Math.abs(blade) * reach), tilt = blade > 0 ? 0 : 1;
      g.fillStyle = color;
      g.fillRect(-wide, mouth + 4 + tilt, wide, 2);
      g.fillRect(0, mouth + 5 - tilt, wide, 2);
    }
    g.fillStyle = COLOR.ink;
    g.fillRect(-1, mouth + 3, 2, 7);
    g.fillStyle = rim();
    for (let x = left + 3; x < -left; x += 5) g.fillRect(x, mouth, 2, 3);
    g.fillRect(left, mouth, across, 1);
    for (let x = left + 8; x < -left; x += 16) drawChevron(g, x, mouth + along - 4, 2, 0, COLOR.gold);
    g.restore();
    if (p.rot) drawEdge(g, r); // the wind keeps you off the top of one that blows up
  },
};

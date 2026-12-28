import { PLAYER_H, PLAYER_W } from '../core/constants';
import type { CharacterDef } from '../core/types';
import { COLOR } from '../design/palette';

/** Placeholder look: a box with eyes. */
const boxy = (id: string, name: string, color: string, shade: string): CharacterDef => ({
  id, name, color, shade,
  draw(g, p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    g.fillStyle = shade;
    g.fillRect(x, y, PLAYER_W, PLAYER_H);
    g.fillStyle = color;
    g.fillRect(x, y, PLAYER_W, PLAYER_H - 3);
    g.fillStyle = COLOR.night;
    g.fillRect(x + (p.facing > 0 ? 5 : 1), y + 4, 1, 3);
    g.fillRect(x + (p.facing > 0 ? 8 : 4), y + 4, 1, 3);
  },
});

export const CHARACTERS: readonly CharacterDef[] = [
  boxy('blip', 'Blip', COLOR.blue, COLOR.blueShade),
  boxy('moss', 'Moss', COLOR.mint, COLOR.mintShade),
  boxy('hex', 'Hex', COLOR.violet, COLOR.violetShade),
];

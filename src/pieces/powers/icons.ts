import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { AIR_JUMP, BLINK, DASH, FREEZE, GLIDER, JETPACK, SAVE, SHIELD, SLOW, STAR } from './kinds';

/** 10 × 10 pictures. w = near-white, p = the color of power-ups, s = its shade, g and o = fire. */
export const ICONS: Record<number, readonly string[]> = {
  [JETPACK]: [
    '.ww....ww.',
    'wpps..wpps',
    'wpps..wpps',
    'wppswwwpps',
    'wppswwwpps',
    'wpps..wpps',
    '.ss....ss.',
    '.gg....gg.',
    '.og....go.',
    '..o....o..'],
  [GLIDER]: [
    '...wwww...',
    '.wwppppww.',
    'wppppppppw',
    'wpsswwsspw',
    'w...ww...w',
    '.w..ww..w.',
    '..w.ww.w..',
    '...wwww...',
    '...pppp...',
    '...p..p...'],
  [AIR_JUMP]: [
    '....ww....',
    'w..wppw..w',
    'ww.wppw.ww',
    'wpwppppwpw',
    'wppppppppw',
    '.wppssppw.',
    '..wwppww..',
    '....pp....',
    '...s..s...',
    '..s....s..'],
  [DASH]: [
    '....ww....',
    '....wpw...',
    'ss..wppw..',
    '..wwwpppw.',
    'ss.wppppww',
    'ss.wppppww',
    '..wwwpppw.',
    'ss..wppw..',
    '....wpw...',
    '....ww....'],
  [BLINK]: [
    's.s.s.wwww',
    '......wppw',
    's...s.wppw',
    '..w...wppw',
    's..w.swppw',
    '....w.wppw',
    's..w.swppw',
    '..w...wppw',
    's...s.wppw',
    '.s.s..wwww'],
  [STAR]: [
    '....ww....',
    '....ww....',
    '...wppw...',
    'wwwwppwwww',
    '.wppppppw.',
    '..wppppw..',
    '..wppppw..',
    '.wppwwppw.',
    '.wpw..wpw.',
    '.ww....ww.'],
  [SHIELD]: [
    'wwwwwwwwww',
    'wppppssssw',
    'wppppssssw',
    'wppppssssw',
    'wppppssssw',
    'wppppssssw',
    '.wpppsssw.',
    '..wppssw..',
    '...wpsw...',
    '....ww....'],
  [SAVE]: [
    'ppsssssp..',
    'ppswwsspp.',
    'ppswwssppp',
    'ppsssssppp',
    'pppppppppp',
    'pwwwwwwwwp',
    'pwsssssswp',
    'pwwwwwwwwp',
    'pwsssssswp',
    'pwwwwwwwwp'],
  [FREEZE]: [
    '....ww....',
    '.w..ww..w.',
    '..w.pp.w..',
    '...wppw...',
    'wwpp..ppww',
    'wwpp..ppww',
    '...wppw...',
    '..w.pp.w..',
    '.w..ww..w.',
    '....ww....'],
  [SLOW]: [
    'wwwwwwwwww',
    '.w......w.',
    '.wppppppw.',
    '..wppppw..',
    '...wppw...',
    '...w.pw...',
    '..w..p.w..',
    '.w..pp..w.',
    '.wppppppw.',
    'wwwwwwwwww'],
};

const PAINT: Record<string, string> = { w: COLOR.ink, p: COLOR.power, s: COLOR.powerShade, g: COLOR.gold, o: COLOR.orange };

export function drawIcon(g: CanvasRenderingContext2D, power: number, x: number, y: number): void {
  ICONS[power]?.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const color = PAINT[row[i]!];
      if (!color) continue;
      let wide = 1;
      while (row[i + wide] === row[i]) wide++;
      g.fillStyle = color;
      g.fillRect(x + i, y + j, wide, 1);
      i += wide - 1;
    }
  });
}

/** The box every power-up comes in: 16 × 16 with cut corners, so it can be told from gadgets at a glance. (x, y) = top left. */
export function drawCapsule(g: CanvasRenderingContext2D, power: number, x: number, y: number, glow: number): void {
  if (glow > 0) for (let i = 2; i > 0; i--) {
    const out = i * 2;
    ditherRect(g, { x: x - out + 2, y: y - out, w: 12 + out * 2, h: 16 + out * 2 }, COLOR.power, glow * 0.16);
    ditherRect(g, { x: x - out, y: y - out + 2, w: 16 + out * 2, h: 12 + out * 2 }, COLOR.power, glow * 0.16);
  }
  const box = (inset: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x + inset + 1, y + inset, 14 - inset * 2, 16 - inset * 2);
    g.fillRect(x + inset, y + inset + 1, 16 - inset * 2, 14 - inset * 2);
  };
  box(0, T.outline);
  box(1, COLOR.power);
  box(2, COLOR.night);
  // light comes from above, as on everything else
  g.fillStyle = COLOR.powerShade;
  g.fillRect(x + 2, y + 14, 12, 1);
  drawIcon(g, power, x + 3, y + 3);
}

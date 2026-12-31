import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { along, dots, down, ease, paint, pass, px, room, slip, soft, trouble, wrap, type G } from './paint';

/** T.sky: black, ink blue, night blue, foam, ship's lamp, star. */
type Sky = [string, string, string, string, string, string];
const HORIZON = 206;

export function backdrop(g: G): void {
  const [black, ink, night, foam, , star] = T.sky as readonly string[] as Sky;
  // heavy clouds, and hardly any light behind them
  paint(g, [black, ink, night], (x, y) => 0.15 + 1.25 * ease(20, HORIZON, y) * (0.35 + 0.75 * soft(x / 70, y / 20)) - 0.3 * soft(x / 24, y / 8 + 9));
  for (const i of along(32)) if (soft(noise(i, 1) * 8, 3) > 0.3) px(g, star, i * 32 + noise(i, 1) * 32, room.y + noise(i, 2) * (96 - room.y));
  paint(g, [black, ink, night], (x, y) => {
    const near = (y - HORIZON) / 82, wave = Math.sin(y * (1.6 - near) + soft(x / (18 + near * 40), y / 9) * 7);
    return 0.35 + (wave > 0.55 ? 0.9 : 0) * (1 - near * 0.5);
  }, down(HORIZON));
  px(g, night, room.x, HORIZON, room.w, 1);
  // cliffs on both sides, and foam at their feet
  paint(g, [black, ink], (x, y) => (y > 228 + soft(x / 9, 5) * 10 - ease(90, 0, Math.min(x + 64, 575 - x)) * 60 ? 0.3 + soft(x / 6, y / 4) * 0.5 : null));
  for (const i of along(13)) dots(g, foam, 0.4, i * 13 + noise(i, 8) * 13, 250 + noise(i, 9) * 14, 4 + noise(i, 10) * 14, 1);
}

/** Waves, rain far away, and a ship that looks for the way in. */
export function scene(g: G, { time, calm }: View): void {
  const [black, , night, foam, lamp, star] = T.sky as readonly string[] as Sky;
  const t = calm ? 0 : time;
  for (let i = 0; i < 24; i++) {
    const y = HORIZON + 4 + (i / 24) ** 1.4 * 46, x = pass(noise(i, 3) * 800 + t * (3 + i * 0.5), 30);
    px(g, i % 5 ? night : foam, x, y + Math.sin(t * 1.3 + i) * 1.2, 5 + i * 0.6, 1);
  }
  const x = Math.round(pass(300 + t * 2.5, 50)), y = HORIZON - 7 + Math.round(Math.sin(t * 0.9));
  px(g, black, x, y + 3, 26, 5); px(g, black, x + 6, y - 2, 10, 5); px(g, black, x + 19, y - 8, 1, 11);
  px(g, lamp, x + 8, y, 2, 2); px(g, lamp, x + 12, y, 2, 2);
  if (calm || wrap(t, 1.6) < 0.8) px(g, star, x + 19, y - 9, 2, 2);
  if (calm) return;
  const flash = wrap(t, 11);
  if (flash < 0.25 && Math.floor(t * 20) % 2) dots(g, night, 0.4, room.x, room.y, room.w, HORIZON - room.y);
  const bad = trouble(t, 7.5, 0.35, 4);
  if (bad !== null) for (let i = 0; i < 4; i++) slip(g, room.x, HORIZON + Math.floor(noise(bad, i) * 40), room.w, 2, (noise(bad, i + 5) - 0.5) * 50);
}

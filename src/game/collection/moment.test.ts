import { afterEach, describe, expect, it, vi } from 'vitest';
import { STARTERS, STRANGERS } from '../../characters';
import { COLLECTIONS } from '../../characters/collections';
import { ditherPattern } from '../../design/dither';
import { textWidth } from '../../design/text';
import { pieceDef } from '../../pieces';
import { FIRST_PIECES, PIECE_SETS } from '../stock';
import type { Part } from './groups';
import { AT, JOY, Moment, newsOf, placesOf } from './moment';
import { unitFor } from './sheet';
import { fakePage } from './testing';

/** Words in caps need a real canvas. Here nobody reads them. */
vi.mock('../../design/caps', () => ({ capTextSize: () => ({ w: 20, h: 13 }), drawCapText: () => {} }));
vi.mock('../../design/dither', async original => { const real = await original<{ ditherPattern: object }>(); return { ...real, ditherPattern: vi.fn(real.ditherPattern as never) }; });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const FIRST: Record<Part, string[]> = { people: STARTERS.map(c => c.id), pieces: [...FIRST_PIECES] };
const FAN = 'gadget.fan';

function setup({ calm = false } = {}) {
  const page = fakePage(), mine: Record<Part, string[]> = { people: [...FIRST.people], pieces: [...FIRST.pieces] }, log: string[] = [], state = { dim: 0 };
  const moment = new Moment(page.root, {
    mine: part => mine[part], onPlay: id => log.push(`play ${id}`), calm: () => calm, dim: amount => { state.dim = amount; }, onOpen: () => log.push('stop'), onClose: () => log.push('go on'),
  });
  const win = (part: Part, id: string) => { mine[part].push(id); moment.add(part, id); };
  /** … and it is on the screen. */
  const show = (part: Part, id: string) => { win(part, id); moment.look(false, 0); };
  const ids = () => page.box.children.map((b: any) => b.dataset.id);
  return { ...page, moment, log, state, win, show, ids };
}

describe('the picture of somebody or something new', () => {
  it('lets the level enjoy the win first, and then the game stands still', () => {
    const { moment, win, log, box, state, run } = setup();
    moment.look(true, 4);
    win('people', 'bug');
    moment.look(true, 5);
    moment.look(true, 5 + JOY / 2);
    expect([moment.open, log]).toEqual([false, []]);
    moment.look(true, 5 + JOY);
    expect([moment.open, box.hidden, log, box.ariaLabel]).toEqual([true, false, ['stop'], 'Bug joins you. New collection: Cold blood']);
    run(1);
    expect(state.dim).toBeGreaterThan(0.8);
  });
  it('comes at once when something else has begun already, before anybody has to jump there', () => {
    const { moment, win } = setup();
    win('people', 'bug');
    moment.look(false, 5);
    expect(moment.open).toBe(true);
  });
  it('takes no press before the buttons are there', () => {
    const { moment, show, log, ids, at, run, state } = setup();
    show('people', 'bug');
    run(AT.buttons - 0.1);
    for (const what of ['ok', 'back', 'start'] as const) moment.press(what);
    expect([moment.open, ids(), log]).toEqual([true, [], ['stop']]);
    run(0.2);
    expect([ids(), at()]).toEqual([['@ok', '@back'], '@ok']);
    for (const what of ['again', 'shuffle', 'left', 'yes'] as const) moment.press(what);
    expect(moment.open).toBe(true);
    moment.press('ok');
    expect([moment.open, log, state.dim]).toEqual([false, ['stop', 'play bug', 'go on'], 0]);
  });
  it('goes on without playing as them, too: by B, Esc or Start, by a click, or by itself', () => {
    for (const how of ['back', 'start', 'click', 'wait'] as const) {
      const { moment, show, log, button, run } = setup();
      show('people', 'bug');
      run(2);
      if (how === 'click') button('@back').click(); else if (how === 'wait') { run(AT.over - 2.1); expect(moment.open).toBe(true); run(0.2); } else moment.press(how);
      expect([how, moment.open, log]).toEqual([how, false, ['stop', 'go on']]);
    }
  });
  it('has only one button for a piece, and nobody plays as that', () => {
    const { moment, show, log, ids, button, run } = setup();
    show('pieces', FAN);
    run(2);
    expect([ids(), button('@ok').ariaLabel]).toEqual([['@ok'], 'Go on']);
    moment.press('ok');
    expect(log).toEqual(['stop', 'go on']);
  });
  it('shows two that were won at once one after the other, and the game stands still for both', () => {
    const { moment, win, log, ids, box, at, run } = setup();
    win('pieces', FAN);
    win('people', 'bug');
    moment.look(false, 0);
    run(2);
    expect(box.ariaLabel).toBe('Fan is yours. Next one at level 10');
    moment.press('ok');
    expect([moment.open, box.ariaLabel]).toEqual([true, 'Bug joins you. New collection: Cold blood']);
    run(0.1);
    moment.press('ok'); // the same press, a little too long
    expect([ids(), log]).toEqual([[], ['stop']]);
    run(2);
    expect(at()).toBe('@ok');
    moment.press('ok');
    expect([moment.open, log]).toEqual([false, ['stop', 'play bug', 'go on']]);
  });
  it('can be put away without going on, when something more important comes in front', () => {
    const { moment, show, log, state } = setup();
    show('people', 'bug');
    moment.hide();
    expect([moment.open, log, state.dim]).toEqual([false, ['stop'], 0]);
  });
  it('is there at once for whoever wants less motion', () => {
    const { show, state } = setup({ calm: true });
    vi.mocked(ditherPattern).mockClear();
    show('people', 'bug');
    expect(state.dim).toBeGreaterThan(0.8);
  });
  it('never draws with an empty pattern, because that makes a canvas slow for good', () => {
    const { show, run } = setup();
    vi.mocked(ditherPattern).mockClear();
    show('people', 'bug');
    run(1);
    const amounts = vi.mocked(ditherPattern).mock.calls.map(([, , amount]) => amount);
    expect(amounts.length).toBeGreaterThan(20);
    expect(Math.min(...amounts.map(a => Math.round(a * 64)))).toBeGreaterThan(0);
  });
});

describe('what it says', () => {
  const say = (part: Part, id: string, name: string, more: string[] = []) => { const { title, line, special, full } = newsOf(part, { id, name }, [...FIRST[part], ...more, id]); return [title, line, special, full]; };
  it('names the collection, and says when it is new or complete', () => {
    const { who } = COLLECTIONS.find(c => c.who.includes('bug'))!, others = who.filter(id => id !== 'bug');
    expect(say('people', 'bug', 'Bug')).toEqual(['Bug joins you', 'New collection: Cold blood', true, false]);
    expect(say('people', 'bug', 'Bug', others.slice(0, 1))).toEqual(['Bug joins you', 'Cold blood', false, false]);
    expect(say('people', 'bug', 'Bug', others)).toEqual(['Bug joins you', 'Collection complete: Cold blood', true, true]);
  });
  it('says for a piece when the next one comes, or that all of its kind are there', () => {
    expect(say('pieces', 'platform.plain', 'Platform')).toEqual(['Platform is yours', 'Next one at level 20', false, false]);
    expect(say('pieces', 'block.crate', 'Crate', ['platform.plain', 'block.steps', 'block.wall'])).toEqual(['Crate is yours', 'Collection complete: Blocks', true, true]);
  });
  it('speaks of several pieces like that', () => {
    const title = (id: string) => say('pieces', id, pieceDef(id).name)[0];
    expect([title(FAN), title('block.steps'), title('platform.wheel')]).toEqual(['Fan is yours', 'Steps are yours', 'Rotating platforms are yours']);
  });
});

describe('where everything goes', () => {
  const titles: [Part, string][] = [
    ...Object.values(STRANGERS).flat().map((c): [Part, string] => ['people', newsOf('people', c, [c.id]).title]),
    ...PIECE_SETS.flatMap(s => s.types).filter(t => !FIRST_PIECES.includes(t)).map((id): [Part, string] => ['pieces', newsOf('pieces', { id, name: pieceDef(id).name }, [id]).title]),
  ];
  it('fits into every window, one below the other', () => {
    for (const [ww, wh] of [[1280, 760], [2560, 1440], [3440, 1440], [1170, 2532], [390, 844], [844, 390], [768, 1024], [1000, 1000], [400, 226], [200, 330]] as const) {
      const unit = unitFor(ww, wh), w = Math.ceil(ww / unit), h = Math.ceil(wh / unit);
      for (const [part, title] of titles) {
        const { k, floor, name, line, row, buttons, size } = placesOf(w, h, part, title), at = `${title} in ${ww} × ${wh}`;
        expect(k, at).toBeGreaterThanOrEqual(2);
        expect(floor - 34 * k, at).toBeGreaterThanOrEqual(0);
        expect([name > floor + 16, line > name + 5 * size, row > line + 30, buttons > row], at).toEqual([true, true, true, true]);
        expect(textWidth(title, size), at).toBeLessThanOrEqual(w);
      }
    }
  });
});

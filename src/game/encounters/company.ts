import type { CharacterDef } from '../../core/types';
import type { GameApi } from '../api';
import { roster } from '../roster';
import { load, save } from '../storage';
import { Card } from './card';
import { Encounters, type Host, type Plan } from '.';

/**
 * Puts it all together for the page: strangers turn up while one plays, whoever
 * joins goes into the roster, and the card offers to play as them.
 */
export function mountCompany(game: GameApi & Host & { readonly paused: boolean }, root: HTMLElement, play: (character: CharacterDef) => void): { encounters: Encounters; card: Card } {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), { meeting } = load();
  const card = new Card(root, {
    onPlay: who => play(roster.all.find(c => c.id === who.id)!),
    paused: () => game.paused || game.mode !== 'play',
    calm: () => calm.matches,
  });
  const encounters = new Encounters(game, {
    has: id => roster.has(id),
    onJoin: who => { roster.unlock(who.id); card.show(who); },
    plan: meeting && typeof meeting === 'object' ? meeting as Plan : {},
    keep: plan => save({ meeting: plan }),
  });
  roster.onChange(() => card.hide());
  // For trying it out in the browser console: meet('package'), meet('carry', 'bug')
  Object.assign(window, { meet: encounters.meet.bind(encounters) });
  return { encounters, card };
}

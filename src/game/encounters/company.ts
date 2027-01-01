import type { GameApi } from '../api';
import { roster } from '../roster';
import { load, save } from '../storage';
import { Encounters, type Host, type Plan } from '.';

/**
 * Puts it all together for the page: somebody sleeps in a level now and then, and
 * whoever joins goes into the roster. `onJoin` gets their id then.
 */
export function mountCompany(game: GameApi & Host, onJoin: (id: string) => void): Encounters {
  const { meeting } = load();
  const encounters = new Encounters(game, {
    has: id => roster.has(id),
    onJoin: who => { roster.unlock(who.id); onJoin(who.id); },
    plan: meeting && typeof meeting === 'object' ? meeting as Plan : {},
    keep: plan => save({ meeting: plan }),
  });
  // For trying it out in the browser console: meet(), meet('bug')
  Object.assign(window, { meet: encounters.meet.bind(encounters) });
  return encounters;
}

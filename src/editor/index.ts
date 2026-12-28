import type { GameApi } from '../game/api';

/** Debug mode. Placeholder: says so in the corner. */
export function mountEditor(game: GameApi, root: HTMLElement): void {
  const note = document.createElement('p');
  note.className = 'hint';
  note.textContent = 'Debug mode is not built yet.';
  note.hidden = true;
  root.append(note);
  game.on('mode', mode => { note.hidden = mode !== 'edit'; });
}

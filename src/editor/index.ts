import './editor.css';
import { HEIGHT, WIDTH } from '../core/constants';
import type { GameApi } from '../game/api';
import { Editor } from './editor';
import { shortcut } from './keys';
import { drawGrid, drawOverlay } from './overlay';
import { buildPanel } from './panel';
import { mountPointer } from './pointer';

/** Debug mode: change the level while it runs, and look inside. */
export function mountEditor(game: GameApi, root: HTMLElement): void {
  const ed = new Editor(game), pointer = mountPointer(ed), panel = buildPanel(ed);
  root.append(panel.el);
  game.underlay(g => { if (game.mode === 'edit') drawGrid(g); });
  game.overlay((g, view) => { drawOverlay(g, ed, view); panel.frame(view); });

  // ── Room for the panel ──────────────────────────────────────────────────
  let width = -1;
  function dock(): void {
    const room = (panelWidth: number) => Math.floor(Math.min((innerWidth - panelWidth) / WIDTH, innerHeight / HEIGHT) * devicePixelRatio);
    const next = panel.docked() ? [320, 288].find(w => room(w) === room(256)) ?? 256 : 0;
    if (next === width) return;
    width = next;
    document.body.classList.toggle('editor-docked', width > 0);
    document.body.style.setProperty('--editor-width', `${width}px`);
    dispatchEvent(new Event('resize')); // the canvas fits itself again
  }
  addEventListener('resize', dock);
  ed.onChange(dock);
  dock();

  // ── Keyboard ────────────────────────────────────────────────────────────
  // not :focus-visible, which already changes when the key goes down
  root.addEventListener('pointerdown', () => { ed.byMouse = true; }, true);
  // before anyone else, so keys used here never reach the game
  addEventListener('keydown', e => {
    if (game.mode !== 'edit') return;
    const target = e.target instanceof HTMLElement ? e.target : document.body, inPanel = root.contains(target);
    const use = shortcut(e, {
      field: target.matches('textarea, select, [contenteditable]') || (target instanceof HTMLInputElement && target.type !== 'range'),
      slider: target instanceof HTMLInputElement && target.type === 'range',
      button: inPanel && target.matches('button, summary'),
      inPanel, byMouse: ed.byMouse,
    });
    if (!use) return;
    e.stopImmediatePropagation();
    if (e.key === 'Tab') ed.byMouse = false;
    if (use === 'browser') return;
    e.preventDefault();
    if (use === 'play') game.mode = 'play';
    else if (use === 'panel') (root.querySelector('button:not(:disabled):not([hidden] *)') as HTMLElement | null)?.focus();
    else if (use === 'level') game.canvas.focus({ preventScroll: true });
    else if (use === 'undo') ed.undo();
    else if (use === 'redo') ed.redo();
    else if (use === 'escape') { if (!pointer.cancel()) { if (ed.adding) ed.startAdding(null); else ed.select(null); } }
    else if (use === 'delete') ed.remove();
    else if (use === 'duplicate') { if (!e.repeat) ed.duplicate(); }
    else if (use === 'left' || use === 'right') ed.rotate(use === 'left' ? -1 : 1);
    else if (typeof use === 'object') ed.nudge(use.x, use.y);
  }, true);
  // holding an arrow key is one undo step
  addEventListener('keyup', e => { if (game.mode === 'edit' && e.code.startsWith('Arrow')) ed.settle(); }, true);
}

import { HEIGHT, TILE, WIDTH } from '../core/constants';
import type { Tile, Vec } from '../core/types';
import { standable } from './check';
import { moved, nearest, resized, withMarker, type Marker, type Side } from './edit';
import type { Editor } from './editor';
import { handleAt, hit } from './hit';

type Drag =
  | { kind: 'move'; id: number; grab: Vec; moved: boolean; isNew: boolean }
  | { kind: 'resize'; id: number; side: Side }
  | { kind: 'marker'; which: Marker; spots: Tile[] };

const inside = (p: Vec): boolean => p.x >= 0 && p.y >= 0 && p.x < WIDTH && p.y < HEIGHT;

/** Selecting, dragging, resizing and placing with the mouse. Returns a way to stop a drag. */
export function mountPointer(ed: Editor): { cancel(): boolean } {
  const { canvas } = ed.game;
  let drag: Drag | null = null, begun = ed.level;

  canvas.addEventListener('pointerdown', e => {
    if (ed.game.mode !== 'edit' || e.button) return;
    const at = ed.game.toLevel(e.clientX, e.clientY), { piece } = ed;
    canvas.setPointerCapture(e.pointerId);
    begun = ed.level;
    if (ed.adding) {
      ed.add(ed.adding, at, 'drag');
      if (!e.shiftKey) ed.startAdding(null);
      begin(at, true);
      return;
    }
    const handle = piece && handleAt(piece, at);
    if (piece && handle) { drag = { kind: 'resize', id: piece.id, side: handle.side }; return; }
    ed.select(hit(ed.level, at, ed.selection, ed.game.world));
    begin(at, false);
  });

  /** Drag whatever is selected now. */
  function begin(at: Vec, isNew: boolean): void {
    const { piece, selection } = ed;
    if (piece) drag = { kind: 'move', id: piece.id, grab: { x: at.x - piece.col * TILE, y: at.y - piece.row * TILE }, moved: false, isNew };
    else if (selection === 'start' || selection === 'goal') drag = { kind: 'marker', which: selection, spots: standable(ed.level, selection) };
    point(at);
  }

  function follow(at: Vec): void {
    if (drag?.kind === 'move') {
      const next = moved(ed.level, drag.id, Math.round((at.x - drag.grab.x) / TILE), Math.round((at.y - drag.grab.y) / TILE));
      if (ed.edit(next, 'drag')) drag.moved = true;
    } else if (drag?.kind === 'resize') {
      ed.edit(resized(ed.level, drag.id, drag.side, at), 'drag');
    } else if (drag?.kind === 'marker') {
      const spot = nearest(drag.spots, at);
      if (spot) ed.edit(withMarker(ed.level, drag.which, spot), 'drag');
    }
  }

  /** What is under the mouse, and the cursor that says what a click would do. */
  function point(at: Vec): void {
    const { piece } = ed, handle = !drag && !ed.adding && piece ? handleAt(piece, at) : null;
    ed.mouse = inside(at) ? at : null;
    ed.hover = drag || handle || ed.adding || !ed.mouse ? null : hit(ed.level, at, ed.selection, ed.game.world);
    const side = drag?.kind === 'resize' ? drag.side : handle?.side;
    canvas.style.cursor = side ? (!side.y ? 'ew-resize' : !side.x ? 'ns-resize' : side.x === side.y ? 'nwse-resize' : 'nesw-resize')
      : ed.adding ? 'copy' : drag ? 'grabbing' : ed.hover ? 'grab' : 'default';
  }

  canvas.addEventListener('pointermove', e => {
    if (ed.game.mode !== 'edit') return;
    const at = ed.game.toLevel(e.clientX, e.clientY);
    follow(at);
    point(at);
  });
  const stop = () => { drag = null; ed.settle(); };
  canvas.addEventListener('pointerup', e => {
    if (ed.game.mode !== 'edit') return;
    // a click opens the settings, a drag does not get in the way
    const clicked = drag?.kind === 'marker' ? ed.level === begun : drag?.kind === 'move' && !drag.moved && !drag.isNew;
    stop();
    if (clicked) ed.open('piece');
    point(ed.game.toLevel(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', () => { if (!drag) ed.mouse = ed.hover = null; });
  ed.game.on('mode', mode => {
    drag = null;
    canvas.style.cursor = '';
    canvas.style.touchAction = mode === 'edit' ? 'none' : '';
  });

  return {
    cancel() {
      if (!drag) return false;
      drag = null;
      ed.edit(begun, 'drag');
      ed.settle();
      return true;
    },
  };
}

/** Let a piece be dragged out of the panel. A plain click is left to the button. */
export function dragOut(ed: Editor, card: HTMLElement, type: string): void {
  let from: Vec | null = null, dragging = false;
  card.addEventListener('pointerdown', e => {
    if (e.button || e.pointerType === 'touch') return;
    from = { x: e.clientX, y: e.clientY };
    dragging = false;
    card.setPointerCapture(e.pointerId);
  });
  card.addEventListener('pointermove', e => {
    if (!from) return;
    if (!dragging && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5) { dragging = true; ed.startAdding(type); }
    if (!dragging) return;
    const at = ed.game.toLevel(e.clientX, e.clientY);
    ed.mouse = inside(at) ? at : null;
  });
  const end = (place: boolean) => {
    if (dragging) {
      if (place && ed.adding && ed.mouse) ed.add(ed.adding, ed.mouse);
      ed.mouse = null;
      ed.startAdding(null);
    }
    from = null;
    // the click that follows a drag is part of the drag
    setTimeout(() => { dragging = false; });
  };
  card.addEventListener('pointerup', () => end(true));
  card.addEventListener('pointercancel', () => end(false));
  card.addEventListener('click', e => { if (dragging) e.stopImmediatePropagation(); }, true);
}

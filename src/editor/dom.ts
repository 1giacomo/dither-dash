/** Small helpers for building the panel. Text always goes in as text, never as HTML. */
type Child = Node | string | null | false | undefined;

/** An element. Props starting with "on" are listeners, known properties are set, the rest become attributes. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'function') el.addEventListener(key.slice(2), value as EventListener);
    else if (key === 'class') el.className = String(value);
    else if (key in el) (el as unknown as Record<string, unknown>)[key] = value;
    else el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

export const button = (text: string, onclick: (e: MouseEvent) => void, props: Record<string, unknown> = {}): HTMLButtonElement =>
  h('button', { class: 'button', type: 'button', ...props, onclick }, text);

/** A part of the panel that can be brought up to date without building it again. */
export interface Part { el: HTMLElement; sync(): void }

/** A button that stays pressed while something is on. */
export function toggle(text: string, read: () => boolean, set: (on: boolean) => void, props: Record<string, unknown> = {}): Part {
  const el = button(text, () => set(!read()), props);
  return { el, sync: () => el.setAttribute('aria-pressed', String(read())) };
}

export interface SliderOptions {
  label: string; min: number; max: number; step: number;
  read(): number;
  format?(value: number): string;
  /** While dragging. */
  input?(value: number): void;
  /** When let go. */
  done?(value: number): void;
}
export function slider(o: SliderOptions): Part {
  const input = h('input', { class: 'slider', type: 'range', min: o.min, max: o.max, step: o.step, 'aria-label': o.label }), output = h('output');
  const show = (value: number) => {
    output.textContent = o.format ? o.format(value) : tidy(value);
    input.setAttribute('aria-valuetext', output.textContent);
    input.style.setProperty('--fill', `${o.max > o.min ? ((value - o.min) / (o.max - o.min)) * 100 : 100}%`);
  };
  input.addEventListener('input', () => { show(+input.value); o.input?.(+input.value); });
  input.addEventListener('change', () => o.done?.(+input.value));
  return {
    el: h('label', { class: 'field' }, h('span', {}, o.label), input, output),
    sync() { const value = o.read(); input.value = String(value); show(value); },
  };
}

/** At most two decimals, no trailing zeros. */
export const tidy = (n: number): string => String(+n.toFixed(2));

/** Put text on the clipboard. False when the browser does not allow it. */
export async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* not allowed here: try the old way */ }
  const focused = document.activeElement, box = h('textarea', { value: text, style: 'position:fixed;top:0;opacity:0', 'aria-hidden': 'true' });
  document.body.append(box);
  box.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch { /* then not */ }
  box.remove();
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  return done;
}

import { vi } from 'vitest';

/** Just enough page for a sheet: a canvas that takes every drawing, buttons that can have the focus, and pictures that come when a test says so. */
export function fakePage() {
  let focused: any = null, next: ((now: number) => void) | null = null, now = 0;
  const element = (kind: string): any => {
    const heard = new Map<string, ((e: any) => void)[]>(), children: any[] = [];
    let pen: any = null;
    const el: any = {
      kind, children, dataset: {}, style: {}, hidden: true, clientWidth: 1280, clientHeight: 760, width: 1, height: 1, parent: null,
      append(child: any) { children.push(child); child.parent = el; }, remove() { el.parent.children.splice(el.parent.children.indexOf(el), 1); },
      addEventListener(type: string, f: (e: any) => void) { heard.set(type, [...(heard.get(type) ?? []), f]); },
      /** Like in a browser, whatever is around it hears it as well. */
      say(type: string, e: any = {}) { e = { target: el, preventDefault() { e.prevented = true; }, ...e }; for (let at = el; at; at = at.parent) for (const f of at.heard(type)) f(e); return e; },
      heard: (type: string) => heard.get(type) ?? [], click() { el.say('click'); }, focus() { focused = el; el.say('focusin'); },
      getContext: () => (pen ??= new Proxy({ canvas: el, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createPattern: () => ({}) } as any, { get: (all, name) => all[name] ?? (() => {}), set: () => true })),
    };
    return el;
  };
  vi.stubGlobal('document', { createElement: element, get activeElement() { return focused; } });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('requestAnimationFrame', (f: typeof next) => { next = f; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { next = null; });
  vi.spyOn(performance, 'now').mockImplementation(() => now);

  const box = element('div'), canvas = element('canvas');
  return {
    root: { innerHTML: '', querySelector: (s: string) => (s === 'canvas' ? canvas : box) } as unknown as HTMLElement,
    box,
    /** The id of whatever has the focus. */
    at: () => focused.dataset.id as string,
    button: (id: string) => box.children.find((b: any) => b.dataset.id === id),
    key: (code: string, more = {}) => focused.say('keydown', { code, key: code, ...more }),
    /** Seconds go by, in pictures. */
    run: (seconds: number) => { for (let i = Math.round(seconds * 50); i > 0 && next; i--) { const f = next; next = null; now += 20; f(now); } },
  };
}

/** A worker has no page, but everything that draws makes canvases of its own. Import this before all that. */
Object.assign(globalThis, { document: { createElement: () => new OffscreenCanvas(1, 1) } });

export {};

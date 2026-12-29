import { buildDay, type Day } from './daily';

const scope = globalThis as unknown as { onmessage: (e: MessageEvent<Day>) => void; postMessage(stage: unknown): void };
scope.onmessage = ({ data }) => scope.postMessage(buildDay(data));

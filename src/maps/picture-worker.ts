import './no-page';
import { mapById } from '.';
import { paintMap } from './picture';

/** Gets the id of a map, answers with its picture. */
self.onmessage = (e: MessageEvent<string>) => {
  const picture = (paintMap(mapById(e.data)) as unknown as OffscreenCanvas).transferToImageBitmap();
  (self as unknown as Worker).postMessage({ id: e.data, picture }, [picture]);
};

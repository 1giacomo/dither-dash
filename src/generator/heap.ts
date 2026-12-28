/** Gives back the cheapest thing first. */
export class Heap<T> {
  private items: T[] = [];
  private cost: number[] = [];
  push(item: T, cost: number): void {
    const { items, cost: c } = this;
    let i = items.length;
    items.push(item); c.push(cost);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (c[up]! <= cost) break;
      items[i] = items[up]!; c[i] = c[up]!;
      i = up;
    }
    items[i] = item; c[i] = cost;
  }
  first(): T | undefined { return this.items[0]; }
  pop(): T | undefined {
    const { items, cost: c } = this;
    const top = items[0], item = items.pop(), cost = c.pop();
    if (!items.length || item === undefined || cost === undefined) return top;
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= items.length) break;
      if (k + 1 < items.length && c[k + 1]! < c[k]!) k++;
      if (c[k]! >= cost) break;
      items[i] = items[k]!; c[i] = c[k]!;
      i = k;
    }
    items[i] = item; c[i] = cost;
    return top;
  }
}

import { immutableSnapshot } from '../shared/snapshot.js';

export function generationKey(item) {
  return `${item.draft_id}/${item.request_id}`;
}

/** Immutable page collection; transport and DOM state belong to the controller. */
export class GalleryState {
  #items;
  constructor(items = [], cursor = null) {
    this.#items = immutableSnapshot(items);
    this.cursor = cursor;
    Object.freeze(this);
  }
  get size() {
    return this.#items.length;
  }
  get entries() {
    return [...this.#items].sort((a, b) =>
      (b.created || '').localeCompare(a.created || ''),
    );
  }
  append(page) {
    const items = new Map(this.#items.map((item) => [generationKey(item), item]));
    for (const item of page.generations) items.set(generationKey(item), item);
    return new GalleryState([...items.values()], page.next_cursor);
  }
  remove(item) {
    const key = generationKey(item);
    return new GalleryState(
      this.#items.filter((item) => generationKey(item) !== key),
      this.cursor,
    );
  }
  get notice() {
    return this.size
      ? `${this.size} generation${this.size === 1 ? '' : 's'} shown${this.cursor ? ' · more available' : ''}`
      : this.cursor
        ? 'No generations on this page. Load more to continue.'
        : 'No saved generations yet.';
  }
}

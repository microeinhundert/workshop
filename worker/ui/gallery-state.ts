import { immutableSnapshot } from '../shared/snapshot.ts';
import type { GenerationCard, GalleryPage } from '../shared/view-models.ts';
export const generationKey = (item: Pick<GenerationCard, 'draft_id' | 'request_id'>) =>
  `${item.draft_id}/${item.request_id}`;
export class GalleryState {
  readonly #items: readonly GenerationCard[];
  readonly cursor: string | null;
  constructor(items: readonly GenerationCard[] = [], cursor: string | null = null) {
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
  append(page: GalleryPage) {
    const items = new Map(this.#items.map((item) => [generationKey(item), item]));
    for (const item of page.generations) items.set(generationKey(item), item);
    return new GalleryState([...items.values()], page.next_cursor);
  }
  remove(item: Pick<GenerationCard, 'draft_id' | 'request_id'>) {
    return new GalleryState(
      this.#items.filter((entry) => generationKey(entry) !== generationKey(item)),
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

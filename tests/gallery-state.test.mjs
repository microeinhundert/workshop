import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GalleryState } from '../worker/ui/gallery-state.js';

const item = (id = 'first') => ({ draft_id: 'draft', request_id: id, status: 'Ready' });
const page = (generations, next_cursor = null) => ({ generations, next_cursor });

describe('Gallery collection state', () => {
  it('keeps previous pages unchanged after adding a page', () => {
    const before = new GalleryState([item()]);
    before.append(page([item('second')]));
    assert.equal(before.size, 1);
  });
  it('merges overlapping pages without duplicate entries', () => {
    const state = new GalleryState([item()]).append(page([item(), item('second')]));
    assert.equal(state.size, 2);
  });
  it('replaces an existing entry with its latest server state', () => {
    const state = new GalleryState([{ ...item(), status: 'Pending' }]).append(
      page([item()]),
    );
    assert.equal(state.entries[0].status, 'Ready');
  });
  it('owns response data independently', () => {
    const response = page([item()]);
    const state = new GalleryState().append(response);
    response.generations[0].status = 'Deleted';
    assert.equal(state.entries[0].status, 'Ready');
  });
  it('removes only the selected draft and request pair', () => {
    const state = new GalleryState([item(), { ...item(), draft_id: 'other' }]);
    assert.deepEqual(
      state.remove(item()).entries.map((entry) => entry.draft_id),
      ['other'],
    );
  });
  it('keeps the earlier collection intact after deletion', () => {
    const before = new GalleryState([item()]);
    before.remove(item());
    assert.equal(before.size, 1);
  });
  it('retains pagination through deletion', () => {
    const state = new GalleryState([item()], 'next');
    assert.equal(state.remove(item()).cursor, 'next');
  });
  it('distinguishes an empty page with more results from an empty library', () => {
    assert.equal(
      new GalleryState([], 'next').notice,
      'No generations on this page. Load more to continue.',
    );
  });
  it('sorts newest entries first without modifying the input order', () => {
    const state = new GalleryState([
      { ...item(), created: '2026-11-15' },
      { ...item('second'), created: '2026-11-17' },
    ]);
    assert.deepEqual(
      state.entries.map((entry) => entry.request_id),
      ['second', 'first'],
    );
  });
});

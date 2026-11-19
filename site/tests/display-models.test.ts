import { describe, it } from '@effect/vitest';
import { Option } from 'effect';
import { expect } from 'vite-plus/test';

import { submitLabel } from '@/features/connections/model/connection-display';
import { deletionTitle } from '@/features/generations/model/deletion-target';
import { collectionNotice } from '@/features/generations/model/gallery-display';
import { formatSize } from '@/features/results/model/result-display';

describe('Display models', () => {
  it('says when more generations exist beyond the shown page', () => {
    expect(collectionNotice(1, Option.some('next'))).toBe('1 generation shown · more available');
  });

  it('names the group size in the deletion title', () => {
    expect(deletionTitle({ count: 4, draft_id: 'draft', kind: 'bulk', request_id: 'job' })).toBe('Delete this 4-image group?');
  });

  it('labels the key form as verifying while a request runs', () => {
    expect(submitLabel({ busy: true, connected: true, failed: false, message: '' })).toBe('Verifying…');
  });

  it.each([
    [512, '1 KB'],
    [2_621_440, '2.5 MB'],
  ])('labels a download of %d bytes as %s', (bytes, label) => {
    expect(formatSize(bytes)).toBe(label);
  });
});

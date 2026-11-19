import { describe, it } from '@effect/vitest';
import { Option } from 'effect';
import { expect } from 'vite-plus/test';

import { changeFailed, changeSucceeded, keyRejected, submitLabel } from '@/features/connections/model/connection-display';
import { deletionTitle } from '@/features/generations/model/deletion-target';
import { collectionNotice } from '@/features/generations/model/gallery-display';
import { formatSize, previewSizes } from '@/features/results/model/result-display';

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

  it('keeps whether a key is saved when a connection change fails', () => {
    expect(changeFailed({ busy: true, connected: true, failed: false, message: '' }, 'BFL rejected the key.')).toStrictEqual({ busy: false, connected: true, failed: true, message: 'BFL rejected the key.' });
  });

  it('clears an earlier failure once a connection change succeeds', () => {
    expect(changeSucceeded(false, 'Saved key removed.')).toStrictEqual({ busy: false, connected: false, failed: false, message: 'Saved key removed.' });
  });

  it('rejects a malformed key without starting a change', () => {
    expect(keyRejected({ busy: false, connected: false, failed: false, message: '' })).toStrictEqual({ busy: false, connected: false, failed: true, message: 'Enter a valid BFL API key.' });
  });

  it('caps the phone preview by the viewport height at the image aspect ratio and by its native width', () => {
    expect(previewSizes(1000, 500)).toMatch(/^\(max-width: 760px\) min\(calc\(100vw - 70px\), 130\.000vh, 1000px\), /u);
  });

  it.each([
    [512, '1 KB'],
    [2_621_440, '2.5 MB'],
  ])('labels a download of %d bytes as %s', (bytes, label) => {
    expect(formatSize(bytes)).toBe(label);
  });
});

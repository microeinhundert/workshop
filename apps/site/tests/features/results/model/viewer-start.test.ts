import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { viewerStart } from '#src/features/results/model/viewer-start.ts';

describe('Viewer start', () => {
  it('opens at the image the viewer was opened at', () => {
    assert.deepStrictEqual(viewerStart(Option.some(2), 5), Option.some(2));
  });

  it('shows the last image when the list ends before the opened one', () => {
    assert.deepStrictEqual(viewerStart(Option.some(4), 4), Option.some(3));
  });

  it('stays closed when no images are left', () => {
    assert.deepStrictEqual(viewerStart(Option.some(0), 0), Option.none());
  });

  it('stays closed while it was not opened', () => {
    assert.deepStrictEqual(viewerStart(Option.none(), 3), Option.none());
  });
});

import { assert, describe, it } from '@effect/vitest';
import { Predicate } from 'effect';

import { previewUnavailable } from '#src/features/drafts/model/reference-preview.ts';

describe('Reference preview failure', () => {
  it('carries no cause key when nothing stopped the preview', () => {
    assert.isFalse(Predicate.hasProperty(previewUnavailable(), 'cause'));
  });

  it('keeps the cause that stopped the preview', () => {
    const cause = new Error('The renderer failed');

    assert.strictEqual(previewUnavailable(cause).cause, cause);
  });
});

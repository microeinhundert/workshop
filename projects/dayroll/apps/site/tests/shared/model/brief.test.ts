import { assert, describe, it } from '@effect/vitest';

import { brief } from '#src/shared/model/brief.ts';

describe('photo brief', () => {
  it('omits empty locks and blank notes', () => {
    assert.strictEqual(
      brief('Keep', {
        locks: [],
        mode: 'Surprise me',
        notes: '',
      }),
      'Dayroll\nSurprise me',
    );
  });
});

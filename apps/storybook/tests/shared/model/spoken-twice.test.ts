import { assert, describe, it } from '@effect/vitest';

import { spokenTwice } from '#src/shared/model/spoken-twice.ts';

describe('spokenTwice', () => {
  it('names each message once that was said again, right away or later', () => {
    assert.deepStrictEqual(spokenTwice(['Saved', 'Saved', 'Closed', 'Saved', 'Open', 'Closed']), ['"Saved" is read out more than once', '"Closed" is read out more than once']);
  });

  it('finds nothing where each is said once', () => {
    assert.deepStrictEqual(spokenTwice(['Saved', 'Closed']), []);
  });
});

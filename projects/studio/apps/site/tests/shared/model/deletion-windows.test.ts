import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { CLIENT_DELETION_TIMEOUT, DELETION_TIMEOUT } from '#src/shared/model/deletion-windows.ts';

describe('Deletion windows', () => {
  it('lets a client wait longer than the server may take to remove an image', () => {
    assert.isTrue(Duration.isGreaterThan(CLIENT_DELETION_TIMEOUT, DELETION_TIMEOUT));
  });
});

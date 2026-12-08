import { assert, describe, it } from '@effect/vitest';
import { Result, Schema, String } from 'effect';

import { LibrarySearchSchema, MAX_LIBRARY_SEARCH_LENGTH } from '#src/shared/model/library-search.ts';

/**
 * Decodes the text of a `?search=` parameter, as a result.
 */
const decoded = Schema.decodeUnknownResult(LibrarySearchSchema);

describe('Library search', () => {
  it('trims the words a person typed around the text', () => {
    assert.deepStrictEqual(decoded('  red coat  '), Result.succeed(LibrarySearchSchema.make('red coat')));
  });

  it('refuses a search of blanks', () => {
    assert.isTrue(Result.isFailure(decoded('   ')));
  });

  it('refuses a search longer than the limit', () => {
    assert.isTrue(Result.isSuccess(decoded(String.repeat('a', MAX_LIBRARY_SEARCH_LENGTH))));
    assert.isTrue(Result.isFailure(decoded(String.repeat('a', MAX_LIBRARY_SEARCH_LENGTH + 1))));
  });
});

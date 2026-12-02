import { assert, describe, it } from '@effect/vitest';

import { countryNameOf } from '#src/shared/model/geography/country-names.ts';

describe('Country names', () => {
  it('names a country by its code', () => {
    assert.strictEqual(countryNameOf('GB'), 'United Kingdom');
  });
});

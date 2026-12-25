import { assert, describe, it } from '@effect/vitest';

import { counted } from '#src/shared/model/counted.ts';

describe('Counted', () => {
  it('words one in the singular, and none or many in the plural', () => {
    assert.deepStrictEqual([counted(0, 'file'), counted(1, 'file'), counted(2, 'file')], ['0 files', '1 file', '2 files']);
  });

  it('takes a plural that is not the singular and an s', () => {
    assert.deepStrictEqual([counted(1, 'translation unit'), counted(3, 'translation unit')], ['1 translation unit', '3 translation units']);
    assert.strictEqual(counted(2, 'match', 'matches'), '2 matches');
  });
});

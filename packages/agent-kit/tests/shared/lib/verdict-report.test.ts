import { assert, describe, it } from '@effect/vitest';

import { verdictReport } from '#src/shared/lib/verdict-report.ts';

describe('the report of a command', () => {
  it('says passed in one line', () => {
    assert.strictEqual(verdictReport('merge-gate', []), 'merge-gate: passed');
  });

  it('lists every reason on a line of its own', () => {
    assert.strictEqual(verdictReport('merge-gate', ['a', 'b']), 'merge-gate: refused\n- a\n- b');
  });
});

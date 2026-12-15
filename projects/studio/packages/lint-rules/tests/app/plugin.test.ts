import { assert, describe, it } from '@effect/vitest';
import { Record } from 'effect';

import studioPlugin from '#src/app/plugin.ts';

describe('studioPlugin', () => {
  it('names the plugin `studio` and holds the Studio rules', () => {
    assert.strictEqual(studioPlugin.meta?.name, 'studio');
    assert.deepStrictEqual(Record.keys(studioPlugin.rules), [
      'no-bare-ignore-in-client-module',
      'no-boolean-literal-in-message',
      'no-discarded-save-outcome',
      'no-status-literal-in-sql',
      'prefer-studio-select',
      'require-settle-call',
      'require-user-scoped-sql',
    ]);
  });
});

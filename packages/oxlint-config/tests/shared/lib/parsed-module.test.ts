import { assert, describe, it } from '@effect/vitest';

import { type ModuleFile, scopeOf } from '#src/shared/lib/parsed-module.ts';

describe('The scope of a parsed module', () => {
  it('is parsed once for a file object that is asked for again', () => {
    const file: ModuleFile = {
      path: 'module.ts',
      text: 'export const first = 1;',
    };

    const scope = scopeOf(file);

    assert.strictEqual(scopeOf(file), scope);
    assert.hasAllKeys(scope.declarations, ['first']);
  });
});

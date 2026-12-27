import { assert, describe, it } from '@effect/vitest';

import { unknownEffectMembers } from '#src/shared/lib/effect/effect-member-names.ts';

describe('unknownEffectMembers', () => {
  it('names a quoted member that its Effect module does not export', () => {
    assert.deepStrictEqual(unknownEffectMembers("const NAMES = ['Effect.timeoutTo', 'Effect.timeout', 'Array.map'];"), ['Effect.timeoutTo']);
  });

  it('leaves the names that are no member on purpose, and quoted text that is no Effect name', () => {
    assert.deepStrictEqual(unknownEffectMembers("const NAMES = ['Effect.run', 'Array.from', 'Object.keys', 'Foo.bar', 'effect.timeoutTo'];"), []);
  });
});

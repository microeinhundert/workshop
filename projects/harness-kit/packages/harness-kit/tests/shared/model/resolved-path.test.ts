import { assert, describe, it } from '@effect/vitest';

import { resolvedPath } from '#src/shared/model/resolved-path.ts';

describe('resolvedPath', () => {
  it('joins a relative path onto its folder and normalises . and ..', () => {
    assert.strictEqual(resolvedPath('/work/sub', '../x/y/z'), '/work/x/y/z');
    assert.strictEqual(resolvedPath('/work', '/etc/hosts'), '/etc/hosts');
    assert.strictEqual(resolvedPath('/work', '/x/../y'), '/y');
  });

  it('collapses doubled slashes and a `.`, and climbs no higher than the root', () => {
    assert.strictEqual(resolvedPath('/work', './a//b/.'), '/work/a/b');
    assert.strictEqual(resolvedPath('/', '../../etc'), '/etc');
    assert.strictEqual(resolvedPath('/', '..'), '/');
  });
});

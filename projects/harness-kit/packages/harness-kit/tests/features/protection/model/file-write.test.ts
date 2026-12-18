import { assert, describe, it } from '@effect/vitest';

import { resolvePath } from '#src/features/protection/model/file-write.ts';

describe('resolvePath', () => {
  it('joins a relative path onto its folder and normalises . and ..', () => {
    assert.strictEqual(resolvePath('/work/sub', '../x/y/z'), '/work/x/y/z');
    assert.strictEqual(resolvePath('/work', '/etc/hosts'), '/etc/hosts');
  });

  it('collapses doubled slashes and a `.`, and climbs no higher than the root', () => {
    assert.strictEqual(resolvePath('/work', './a//b/.'), '/work/a/b');
    assert.strictEqual(resolvePath('/', '../../etc'), '/etc');
  });
});

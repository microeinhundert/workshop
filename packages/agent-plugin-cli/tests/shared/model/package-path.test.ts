import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { folderOf, resolvePath } from '#src/shared/model/package-path.ts';

describe('package paths', () => {
  it('resolves paths, dropping dots and empty segments and climbing', () => {
    assert.deepStrictEqual(resolvePath('', './a//b/./c'), Option.some('a/b/c'));
    assert.deepStrictEqual(resolvePath('a/b', '../c.png'), Option.some('a/c.png'));
    assert.deepStrictEqual(resolvePath('', ''), Option.some(''));
  });

  it('resolves to none when the path leaves the package', () => {
    assert.deepStrictEqual(resolvePath('', '../x'), Option.none());
    assert.deepStrictEqual(resolvePath('a', '../../x'), Option.none());
  });

  it('gives the folder of a path and nothing for a root file', () => {
    assert.strictEqual(folderOf('a/b/c.md'), 'a/b');
    assert.strictEqual(folderOf('c.md'), '');
  });
});

import { assert, describe, it } from '@effect/vitest';
import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Schema } from 'effect';

import { GlobSchema, matchesGlob } from '#src/shared/model/glob-match.ts';

/**
 * Which of the given paths a glob matches.
 */
const matched = (glob: string, paths: readonly string[]) => {
  return Array.filter(paths, matchesGlob(glob));
};

describe('glob matching of paths', () => {
  it('matches a double star across folders, none included, and through dot folders', () => {
    assert.deepStrictEqual(matched('**/kustomization.yaml', ['kustomization.yaml', 'a/b/kustomization.yaml', '.config/kustomization.yaml', 'kustomization.yaml.bak']), ['kustomization.yaml', 'a/b/kustomization.yaml', '.config/kustomization.yaml']);
  });

  it('keeps a single star and a question mark within one segment', () => {
    assert.deepStrictEqual(matched('bum-*/?.yaml', ['bum-west/a.yaml', 'bum-west/ab.yaml', 'bum-west/x/a.yaml', 'bumblebee/a.yaml']), ['bum-west/a.yaml']);
  });

  it('matches either alternative of a brace list, nested ones too', () => {
    assert.deepStrictEqual(matched('config/{master,{dev,test}}.key', ['config/master.key', 'config/dev.key', 'config/test.key', 'config/prod.key']), ['config/master.key', 'config/dev.key', 'config/test.key']);
  });

  it('matches a stray brace as itself instead of failing', () => {
    assert.deepStrictEqual(matched('config/{master.key', ['config/{master.key', 'config/master.key']), ['config/{master.key']);
  });

  it('matches a path any of the globs matches', () => {
    const allowed = matchesAnyGlob(['ayedo/**', 'bases/**']);

    assert.deepStrictEqual(Array.filter(['ayedo/a.yaml', 'bases/x/b.yaml', 'basesx/b.yaml'], allowed), ['ayedo/a.yaml', 'bases/x/b.yaml']);
  });

  it('decodes a relative glob and refuses one that starts at / or holds a . or .. segment', () => {
    const decodes = Schema.is(GlobSchema);

    assert.deepStrictEqual(Array.map(['ayedo/**', 'config/{master.key', '/etc/hosts', 'a/../b', './a', ''], decodes), [true, true, false, false, false, false]);
  });
});

import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { unmatchedEntriesMessage, unmatchedLiteralEntries } from '#tests/helpers/unmatched-entries.ts';

layer(NodeServices.layer)('Entries of a configuration that match no file', (it) => {
  it.effect('names a literal path of a file that is gone, as a renamed file leaves it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'src/app/github.ts': 'export {};\n',
      });

      const unmatched = yield* unmatchedLiteralEntries(root, ['src/app/github.ts', 'src/app/github-adapter.ts']);

      assert.deepStrictEqual(unmatched, ['src/app/github-adapter.ts']);
      assert.include(unmatchedEntriesMessage(unmatched), 'src/app/github-adapter.ts');
    });
  });

  it.effect('leaves globs alone, whether or not they match a file', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'src/app/a.ts': 'export {};\n',
      });

      const unmatched = yield* unmatchedLiteralEntries(root, ['src/*/*-command.ts', 'src/**/missing.ts', 'src/{a,b}.ts', 'src/[ab].ts', 'src/?.ts']);

      assert.deepStrictEqual(unmatched, []);
    });
  });

  it.effect('counts a literal folder as matched, since a pathspec names its files', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'docs/bin.md': '# Bin\n',
      });

      const unmatched = yield* unmatchedLiteralEntries(root, ['docs']);

      assert.deepStrictEqual(unmatched, []);
    });
  });
});

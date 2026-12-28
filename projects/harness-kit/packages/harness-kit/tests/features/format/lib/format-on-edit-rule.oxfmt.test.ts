import { assert, layer } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { afterEdit, formatConfig } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The entry that names the preset.
 */
const OXFMT = {
  preset: 'oxfmt',
};

/**
 * A formatter written out for a Vite+ project, whose format settings `vp` reads from its `vite.config.ts`.
 */
const VITE_PLUS = {
  glob: '**/*.ts',
  run: ['node_modules/.bin/vp', 'fmt', '{file}'],
  whenFile: 'vite.config.ts',
};

/**
 * What the project's Policies did after an edit of `app.ts` under the given formatters, in a project that has oxfmt and
 * `vp` installed and holds the given files.
 */
const afterEditWith = (formatters: Parameters<typeof formatConfig>[0], files: FileTree) => {
  return afterEdit(
    formatConfig(formatters),
    {
      files: {
        'app.ts': '',
        ...files,
      },
      inRepository: ['node_modules/.bin/oxfmt', 'node_modules/.bin/vp'],
    },
    'app.ts',
  );
};

layer(SESSION_STATE_LAYER)('format-on-edit with oxfmt', (it) => {
  it.effect('the oxfmt preset leaves a file alone without a word where the project does not configure oxfmt', () => {
    return Effect.gen(function* () {
      const { calls, stderr, verdict } = yield* afterEditWith([OXFMT], {});

      assert.deepStrictEqual([calls, stderr], [[], []]);
      assertNone(verdict.context);
    });
  });

  it.effect('the oxfmt preset runs where any of the files oxfmt reads its configuration from is', () => {
    return Effect.gen(function* () {
      const outcomes = yield* Effect.forEach(
        ['.oxfmtrc.json', '.oxfmtrc.jsonc', 'oxfmt.config.ts', 'oxfmt.config.mts'],
        (marker) => {
          return afterEditWith([OXFMT], {
            [marker]: '',
          });
        },
        {
          concurrency: 1,
        },
      );

      const calls = Array.map(outcomes, (outcome) => {
        return outcome.calls;
      });

      const expected = Array.map(outcomes, ({ root }) => {
        return [`oxfmt in ${root}: --write --no-error-on-unmatched-pattern ${root}/app.ts`];
      });

      assert.deepStrictEqual(calls, expected);
    });
  });

  it.effect('the oxfmt preset leaves a project configured in vite.config.ts alone to the formatter that runs vp, until an oxfmt.config.ts beside it has oxfmt read the same settings', () => {
    return Effect.gen(function* () {
      const viteConfig = {
        'vite.config.ts': '',
      };

      const throughVp = yield* afterEditWith([OXFMT, VITE_PLUS], viteConfig);

      const throughOxfmt = yield* afterEditWith([OXFMT, VITE_PLUS], {
        ...viteConfig,
        'oxfmt.config.ts': '',
      });

      assert.deepStrictEqual(throughVp.calls, [`vp in ${throughVp.root}: fmt ${throughVp.root}/app.ts`]);
      assert.deepStrictEqual(throughOxfmt.calls, [`oxfmt in ${throughOxfmt.root}: --write --no-error-on-unmatched-pattern ${throughOxfmt.root}/app.ts`]);
    });
  });
});

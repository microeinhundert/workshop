import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { builtInRun, foundSubjects } from '#tests/helpers/built-in-runs.ts';

layer(NodeServices.layer)('the options of the broken-link Check', (it) => {
  it.effect('reads the files of the endings its options name', () => {
    return Effect.gen(function* () {
      const files = {
        'docs/page.mdx': '[gone](missing.png)\n',
        'package.json': {
          name: 'root',
          workspaces: [],
        },
        'README.md': '[gone](missing.md)\n',
      };

      const report = yield* builtInRun(
        {
          checks: [
            {
              id: 'links',
              options: {
                extensions: ['.mdx'],
              },
              use: 'broken-link',
            },
          ],
        },
        files,
      );

      assert.deepStrictEqual(foundSubjects(report), ['links: docs/page.mdx links missing.png']);
    });
  });
});

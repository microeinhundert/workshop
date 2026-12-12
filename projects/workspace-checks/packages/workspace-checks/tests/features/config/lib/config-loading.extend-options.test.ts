import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { runConfig } from '#src/features/testing/lib/check-runs.ts';
import { temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

layer(NodeServices.layer)('the loosening comparison of an extended configuration', (it) => {
  it.effect('names the extended file when its entry options do not decode', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'config/central.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: 5,
              },
              use: 'broken-link',
            },
          ],
        },
        'package.json': {
          name: 'root',
          workspaces: [],
        },
        'workspace-checks.config.json': {
          checks: [
            {
              id: 'links',
              options: {
                skip: ['docs'],
              },
              use: 'broken-link',
            },
          ],
          extend: './config/central.json',
        },
      });

      const failure = yield* Effect.flip(runConfig(root));

      assert.include(failure.message, 'config/central.json');
      assert.include(failure.message, 'the options of links do not decode');
    });
  });
});

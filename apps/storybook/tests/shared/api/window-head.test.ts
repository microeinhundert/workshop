import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { windowHead } from '#src/shared/api/window-head.ts';
import { FIXTURE_REPOSITORY } from '#tests/helpers/fixture-storybook.ts';

layer(NodeServices.layer)('windowHead', (it) => {
  it.effect('names the repository, and the way up where the Storybook is a part of the site', () => {
    return Effect.gen(function* () {
      const head = yield* windowHead(`${FIXTURE_REPOSITORY}/packages/plain`, true);

      assert.match(head, /^<meta name="application-name" content="fixture-repository"><link rel="up" href="\.\.\/">/u);
    });
  });

  it.effect('knows no way up from a Storybook at work', () => {
    return Effect.gen(function* () {
      const head = yield* windowHead(`${FIXTURE_REPOSITORY}/packages/plain`, false);

      assert.match(head, /^<meta name="application-name" content="fixture-repository"><link rel="stylesheet"/u);
    });
  });
});

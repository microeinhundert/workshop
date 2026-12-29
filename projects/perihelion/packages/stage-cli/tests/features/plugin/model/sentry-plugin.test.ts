import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { SENTRY_PLUGIN } from '#src/features/plugin/model/sentry-plugin.ts';
import { stageFile } from '#tests/helpers/stage-workspace.ts';

layer(NodeServices.layer)('Sentry’s plugin', (it) => {
  it.effect('loses by its patch the editor’s module, which is not kept, the step after a build, which uploads symbols, and the engine version, which would stop a start with a question', () => {
    return Effect.gen(function* () {
      const file = yield* Effect.fromOption(SENTRY_PLUGIN.patch);
      const patch = yield* stageFile(file);

      assert.match(patch, /^-\s+"Name": "SentryEditor"/mu);
      assert.match(patch, /^-\s+"PostBuildSteps":/mu);
      assert.match(patch, /^-\s+"EngineVersion" :/mu);
    });
  });
});

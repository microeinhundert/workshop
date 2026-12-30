import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { sentryPlugin } from '#src/features/plugin/model/sentry-plugin.ts';
import { LINUX, MAC } from '#src/shared/model/engine-platform.ts';
import { stageFile } from '#tests/helpers/stage-workspace.ts';

layer(NodeServices.layer)('Sentry’s plugin', (it) => {
  it('keeps the SDK of the system it is fetched on alone', () => {
    assert.include(sentryPlugin(LINUX).entries, 'Source/ThirdParty/Linux/Native/*');
    assert.notInclude(sentryPlugin(LINUX).entries, 'Source/ThirdParty/Mac/Native/*');
    assert.include(sentryPlugin(MAC).entries, 'Source/ThirdParty/Mac/Native/*');
  });

  it.effect('loses by its patch the editor’s module, which is not kept, the step after a build, which uploads symbols, and the engine version, which would stop a start with a question', () => {
    return Effect.gen(function* () {
      const file = yield* Effect.fromOption(sentryPlugin(MAC).patch);
      const patch = yield* stageFile(file);

      assert.match(patch, /^-\s+"Name": "SentryEditor"/mu);
      assert.match(patch, /^-\s+"PostBuildSteps":/mu);
      assert.match(patch, /^-\s+"EngineVersion" :/mu);
    });
  });
});

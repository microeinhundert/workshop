import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Context, Effect, FileSystem, Path } from 'effect';

import { builtBefore, CUES_RESPONSE, LASERS_RESPONSE, rewrittenByBuildTool, textsAndTimes } from '#tests/helpers/build-folder.ts';
import { lintChanging, lintedStage } from '#tests/helpers/changed-lint.ts';
import { findingNothing } from '#tests/helpers/lint-runs.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Lint command and the build', (it) => {
  it.effect("leaves the build's response files as they were, which the build tool writes anew for its database, so that the next build compiles only what changed", () => {
    return Effect.gen(function* () {
      const files = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));
      const root = yield* lintedStage();
      const folder = `${root}/Intermediate/Build`;

      yield* builtBefore(folder);

      const before = yield* textsAndTimes(folder, [CUES_RESPONSE, LASERS_RESPONSE]);

      const { result } = yield* lintChanging(root, {
        answer: findingNothing,
        flags: [],
        meanwhile: rewrittenByBuildTool(folder, [CUES_RESPONSE, LASERS_RESPONSE], '-include "Definitions.h"').pipe(Effect.provideContext(files), Effect.orDie),
      });

      const after = yield* textsAndTimes(folder, [CUES_RESPONSE, LASERS_RESPONSE]);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(after, before);
    });
  });
});

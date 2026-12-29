import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, Path, String } from 'effect';

import { ContentUnreadable } from '#src/features/generator/model/content-failures.ts';
import { CLEAN_RESULT_TEXT, withEngineResult } from '#tests/helpers/agent-runs.ts';
import { GENERATOR_SWITCH } from '#tests/helpers/generated-content.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';
import { withStuck } from '#tests/helpers/stuck-output.ts';

layer(NodeServices.layer)('Generate command, where an earlier run’s list is stuck', (it) => {
  it.effect('generate fails with ContentUnreadable, naming the list and the cause, before the engine starts', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { lines, project, result } = yield* runStage(['generate'], (effect) => {
        return withEngineResult(CLEAN_RESULT_TEXT)(withStuck('Saved/Generated.txt')(effect));
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const list = path.join(project, 'Saved/Generated.txt');

      deepStrictEqual(
        failure,
        ContentUnreadable.make({
          message: `An earlier run's list of the files it saved, ${list}, could not be removed before the run: PermissionDenied: FileSystem.remove (${list}): it is locked`,
        }),
      );
      deepStrictEqual(Array.filter(lines, String.includes(GENERATOR_SWITCH)), []);
    });
  });
});

import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { generatorSteps } from '#src/features/generator/api/generator-steps.ts';
import { stageWorkspace } from '#tests/helpers/stage-workspace.ts';

layer(NodeServices.layer)('The Generator steps', (it) => {
  it.effect("reads the steps the stage's own C++ registers, among them those the documents' example of --only names", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const workspace = yield* stageWorkspace;
      const steps = yield* generatorSteps(path.join(workspace, 'Source'));

      // `EffectMaterials` is registered on an indented line.
      assert.includeMembers(steps, ['EffectMaterials', 'Materials', 'ShowCollection', 'StageMap']);
      assert.notInclude(steps, 'Map');
    });
  });
});

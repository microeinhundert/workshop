import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Effect, HashMap, Result } from 'effect';

import { requireSameContent, requireSavedContent } from '#src/shared/model/content-digests.ts';

describe('Content digests', () => {
  it.effect('requireSameContent names, sorted by path, the files whose digest changed and those only one run has', () => {
    return Effect.gen(function* () {
      const first = HashMap.make(['Meshes/SM_Truss.uasset', 'a1'], ['Meshes/SM_Steel.uasset', 'b1'], ['Textures/T_Old.uasset', 'c1']);
      const second = HashMap.make(['Meshes/SM_Truss.uasset', 'a2'], ['Meshes/SM_Steel.uasset', 'b1'], ['Maps/Stage.umap', 'd1']);
      const failure = yield* Effect.flip(Effect.fromResult(requireSameContent(first, second)));

      assert.strictEqual(failure.message, 'A second run of the Generator saved 3 files of Content/ otherwise than the first (ADR 0034): Maps/Stage.umap, Meshes/SM_Truss.uasset, Textures/T_Old.uasset');
    });
  });

  it('requireSameContent passes two runs that saved the same bytes', () => {
    const run = HashMap.make(['Maps/Stage.umap', 'd1']);

    assertSuccess(requireSameContent(run, HashMap.make(['Maps/Stage.umap', 'd1'])), undefined);
  });

  it('requireSavedContent refuses a run that saved no file, and passes one that saved some', () => {
    const run = HashMap.make(['Maps/Stage.umap', 'd1']);

    assert.isTrue(Result.isFailure(requireSavedContent('/stage/Content', HashMap.empty())));
    assertSuccess(requireSavedContent('/stage/Content', run), run);
  });
});

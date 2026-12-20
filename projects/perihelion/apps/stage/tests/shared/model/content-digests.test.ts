import { assert, describe, it } from '@effect/vitest';
import { HashMap } from 'effect';

import { changedFiles } from '#src/shared/model/content-digests.ts';

describe('Content digests', () => {
  it('changedFiles names, sorted by path, the files whose digest changed and those only one run has', () => {
    const first = HashMap.make(['Meshes/SM_Truss.uasset', 'a1'], ['Meshes/SM_Steel.uasset', 'b1'], ['Textures/T_Old.uasset', 'c1']);
    const second = HashMap.make(['Meshes/SM_Truss.uasset', 'a2'], ['Meshes/SM_Steel.uasset', 'b1'], ['Maps/Stage.umap', 'd1']);

    assert.deepStrictEqual(changedFiles(first, second), ['Maps/Stage.umap', 'Meshes/SM_Truss.uasset', 'Textures/T_Old.uasset']);
  });

  it('changedFiles names nothing for two runs that saved the same bytes', () => {
    const run = HashMap.make(['Maps/Stage.umap', 'd1']);

    assert.deepStrictEqual(changedFiles(run, HashMap.make(['Maps/Stage.umap', 'd1'])), []);
  });
});

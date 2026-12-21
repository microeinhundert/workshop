import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { HashMap } from 'effect';

import { requireSameContent, requireSavedContent } from '#src/shared/model/content-digests.ts';
import { ContentNotReproducible, ContentNotSaved } from '#src/shared/model/content-failures.ts';

/**
 * Where the command keeps the first run's content, which a failure names.
 */
const KEPT = '/stage/Saved/Generator/FirstRun';

describe('Content digests', () => {
  it('requireSameContent names, sorted by path, the files whose digest changed and those only one run has', () => {
    const first = HashMap.make(['Meshes/SM_Truss.uasset', 'a1'], ['Meshes/SM_Steel.uasset', 'b1'], ['Textures/T_Old.uasset', 'c1']);
    const second = HashMap.make(['Meshes/SM_Truss.uasset', 'a2'], ['Meshes/SM_Steel.uasset', 'b1'], ['Maps/Stage.umap', 'd1']);

    assertFailure(
      requireSameContent(first, second, KEPT),
      ContentNotReproducible.make({
        message: "A second run of the Generator saved 3 files of Content/ otherwise than the first (ADR 0034): Maps/Stage.umap, Meshes/SM_Truss.uasset, Textures/T_Old.uasset; the first run's Content/ is kept in /stage/Saved/Generator/FirstRun",
      }),
    );
  });

  it('requireSameContent names, as only the first run saved them, every file of a first run where the second saved none', () => {
    const first = HashMap.make(['Meshes/SM_Truss.uasset', 'a1'], ['Maps/Stage.umap', 'd1']);

    assertFailure(
      requireSameContent(first, HashMap.empty(), KEPT),
      ContentNotReproducible.make({
        message: "A second run of the Generator saved no file of Content/, where the first saved 2 files (ADR 0034): only the first run saved Maps/Stage.umap, Meshes/SM_Truss.uasset; the first run's Content/ is kept in /stage/Saved/Generator/FirstRun",
      }),
    );
  });

  it('requireSameContent refuses two runs that both saved no file, which would pass as the same though neither saved anything', () => {
    assertFailure(
      requireSameContent(HashMap.empty(), HashMap.empty(), KEPT),
      ContentNotSaved.make({
        message: "Neither run of the Generator saved a file of Content/ (ADR 0034): two runs that save nothing would pass as two that save the same, so read the runs' logs for why they saved nothing.",
      }),
    );
  });

  it('requireSameContent passes two runs that saved the same bytes', () => {
    const run = HashMap.make(['Maps/Stage.umap', 'd1']);

    assertSuccess(requireSameContent(run, HashMap.make(['Maps/Stage.umap', 'd1']), KEPT), undefined);
  });

  it('requireSavedContent refuses a run that saved no file, naming the folder, and passes one that saved some', () => {
    const run = HashMap.make(['Maps/Stage.umap', 'd1']);

    assertFailure(
      requireSavedContent('/stage/Content', HashMap.empty()),
      ContentNotSaved.make({
        message: "The Generator saved no file into /stage/Content to set beside a second run's: a run that saves nothing would pass as one that saves the same twice, so read the run's log for why it saved nothing.",
      }),
    );
    assertSuccess(requireSavedContent('/stage/Content', run), run);
  });
});

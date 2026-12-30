import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';

import { StageProject } from '#src/shared/api/stage-project.ts';

/**
 * The files of a stage project that is not built yet.
 */
const PROJECT_FILES = {
  'Perihelion.uproject': {
    FileVersion: 3,
  },
};

/**
 * A temporary stage project whose editor modules are not built.
 */
export const unbuiltStageRoot = temporaryDirectory(PROJECT_FILES);

/**
 * A temporary stage project whose editor modules are built.
 */
export const builtStageRoot = temporaryDirectory({
  ...PROJECT_FILES,
  'Binaries/Mac/UnrealEditor.modules': {
    BuildId: '61469031',
    Modules: {},
  },
});

/**
 * Runs an effect with the stage project at a folder.
 */
export const inStage = (root: string) => {
  return provideBuilt(StageProject.layerAt(root));
};

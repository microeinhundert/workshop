import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Layer } from 'effect';

import { HostPlatform } from '#src/shared/api/host-platform.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { type EnginePlatform, MAC } from '#src/shared/model/engine-platform.ts';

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
 * Runs an effect with the stage project at a folder, on a Mac where no other system is named.
 */
export const inStage = (root: string, platform: EnginePlatform = MAC) => {
  return provideBuilt(StageProject.layerAt(root).pipe(Layer.provideMerge(Layer.succeed(HostPlatform, platform))));
};

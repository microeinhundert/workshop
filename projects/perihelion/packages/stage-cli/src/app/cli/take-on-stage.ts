import { provideBuilt } from '@microeinhundert/effect-kit';
import { StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Layer } from 'effect';

import { stageConnection } from '#src/app/cli/remote-connection.ts';
import { takePictures } from '#src/features/sitting/lib/take-pictures.ts';
import type { Sitting } from '#src/features/sitting/model/sitting.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * Takes the pictures of a sitting with the stage reached over HTTP: the
 * stage's client and, beside it, the connection for the requests sent as they are.
 */
export const takeOnStage = (engine: UnrealEngine, stage: ProjectLayout, sitting: Sitting) => {
  return takePictures(engine, stage, sitting).pipe(provideBuilt(StageRemote.layerNoDeps.pipe(Layer.provideMerge(stageConnection(false)))));
};

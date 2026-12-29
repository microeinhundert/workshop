import { DrawingName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Removes the drawing `Lamp` from the stage.
 */
export const removeTheLamp = StageRemote.use((stageRemote) => {
  return stageRemote.removeScreenDrawings({
    names: [DrawingName.make('Lamp')],
  });
});

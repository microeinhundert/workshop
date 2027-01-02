import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The flashes of the Score that the Stage leaves out.
 */
export const findTheLostFlashes = StageRemote.use((stageRemote) => {
  return stageRemote.flashesLeftOut;
});

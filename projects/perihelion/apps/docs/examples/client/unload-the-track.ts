import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Goes back to the built-in Show, without a sound.
 */
export const unloadTheTrack = StageRemote.use((stageRemote) => {
  return stageRemote.unloadTrack;
});

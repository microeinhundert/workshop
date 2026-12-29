import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Hands every channel back to Playback.
 */
export const releaseEverything = StageRemote.use((stageRemote) => {
  return stageRemote.release({});
});

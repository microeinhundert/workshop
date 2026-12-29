import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Pauses whatever plays, the Opening or the Show, where it is.
 */
export const pauseWhatPlays = StageRemote.use((stageRemote) => {
  return stageRemote.setTransport({
    isPlaying: false,
  });
});

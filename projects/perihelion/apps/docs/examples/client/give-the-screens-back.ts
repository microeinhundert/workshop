import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Hands the screens back to Playback.
 */
export const giveTheScreensBack = StageRemote.use((stageRemote) => {
  return stageRemote.release({
    channels: ['screens'],
  });
});

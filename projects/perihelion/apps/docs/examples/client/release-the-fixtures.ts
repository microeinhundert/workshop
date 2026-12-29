import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Hands the Fixtures back to Playback, which plays them again from the transport's moment.
 */
export const releaseTheFixtures = StageRemote.use((stageRemote) => {
  return stageRemote.release({
    channels: ['fixtures'],
  });
});

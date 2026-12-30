import { StageRemote, TransportSeconds } from '@microeinhundert/perihelion-remote-control';

/**
 * Jumps to 16.25 seconds into the Show and stays there.
 */
export const holdAMoment = StageRemote.use((stageRemote) => {
  return stageRemote.setTransport({
    isPlaying: false,
    seconds: TransportSeconds.make(16.25),
  });
});

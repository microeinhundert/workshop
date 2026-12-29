import { StageRemote, TransportSeconds } from '@microeinhundert/perihelion-remote-control';

/**
 * Plays the Show from the start, at the rate it has.
 */
export const playFromTheStart = StageRemote.use((stageRemote) => {
  return stageRemote.setTransport({
    isPlaying: true,
    seconds: TransportSeconds.make(0),
  });
});

import { Rate, StageRemote, TransportSeconds } from '@microeinhundert/perihelion-remote-control';

/**
 * Plays the Show from the start, in real time.
 */
export const playFromTheStart = StageRemote.use((stageRemote) => {
  return stageRemote.setTransport({
    isPlaying: true,
    rate: Rate.make(1),
    seconds: TransportSeconds.make(0),
  });
});

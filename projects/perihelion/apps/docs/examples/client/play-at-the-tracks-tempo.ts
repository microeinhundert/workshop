import { Rate, StageRemote, TransportSeconds } from '@microeinhundert/perihelion-remote-control';

/**
 * Plays the Show from the start at 120 BPM: 120/128 of its own tempo.
 */
export const playAtTheTracksTempo = StageRemote.use((stageRemote) => {
  return stageRemote.setTransport({
    isPlaying: true,
    rate: Rate.make(0.9375),
    seconds: TransportSeconds.make(0),
  });
});

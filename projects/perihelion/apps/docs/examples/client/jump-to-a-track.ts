import { StageRemote, TrackIndex, TransportSeconds } from '@microeinhundert/perihelion-remote-control';

/**
 * Jumps to 8 seconds into the second Track of the Show and plays on from there.
 */
export const jumpToATrack = StageRemote.use((stageRemote) => {
  return stageRemote.setTransport({
    isPlaying: true,
    seconds: TransportSeconds.make(8),
    trackIndex: TrackIndex.make(1),
  });
});

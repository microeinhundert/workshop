import { Beat, ClockTempo, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Puts the Stage on the beat your player is on. Send it once a frame.
 */
export const followATrack = (beat: number, tempo: number) => {
  return StageRemote.use((stageRemote) => {
    return stageRemote.setShow({
      clock: {
        beat: Beat.make(beat),
        tempo: ClockTempo.make(tempo),
      },
    });
  });
};

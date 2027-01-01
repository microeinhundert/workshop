import { ScoreSeconds, Seconds, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Fires the flames 61.25 seconds into the Show, for 1.9 seconds.
 */
export const fireTheFlames = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    effects: {
      flames: {
        durationSeconds: Seconds.make(1.9),
        startSeconds: ScoreSeconds.make(61.25),
      },
    },
  });
});

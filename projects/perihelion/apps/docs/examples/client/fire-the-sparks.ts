import { ScoreSeconds, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Fires the sparks 12 seconds into the Show.
 */
export const fireTheSparks = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    effects: {
      sparks: {
        startSeconds: ScoreSeconds.make(12),
      },
    },
  });
});

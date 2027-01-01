import { ScoreSeconds, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Starts all the smoke machines 20 seconds into the Show: the columns along the Stage's lip and the bed over the deck.
 */
export const blowTheSmoke = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    effects: {
      smokeBed: {
        startSeconds: ScoreSeconds.make(20),
      },
      smokeColumns: {
        startSeconds: ScoreSeconds.make(20),
      },
    },
  });
});

import { JetMask, ScoreSeconds, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Fires all six CO2 jets 65 seconds into the Show.
 */
export const fireTheJets = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    effects: {
      jetMask: JetMask.make(63),
      jets: {
        startSeconds: ScoreSeconds.make(65),
      },
    },
  });
});

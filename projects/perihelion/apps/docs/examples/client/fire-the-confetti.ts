import { ConfettiPieces, ScoreSeconds, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The confetti cannons fire 250,000 pieces at 12 seconds of the Show.
 */
export const fireTheConfetti = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    effects: {
      confetti: {
        startSeconds: ScoreSeconds.make(12),
      },
      confettiPieces: ConfettiPieces.make(250_000),
    },
  });
});

import { Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The rings on the screens, with a ripple over them and the rings dimmed under it.
 */
export const rippleTheRings = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    screens: {
      backdropLevel: Level.make(0.3),
      look: 'rings',
      motif: 'ripple',
      motifLevel: Level.make(0.8),
    },
  });
});

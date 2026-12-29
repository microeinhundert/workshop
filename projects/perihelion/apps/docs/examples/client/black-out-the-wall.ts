import { Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Blacks out every LED surface.
 */
export const blackOutTheWall = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    screens: {
      wallLevel: Level.make(0),
    },
  });
});

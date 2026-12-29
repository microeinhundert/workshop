import { ActIndex, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The Looks of the fifth Act, in a red of your own.
 */
export const playTheFifthAct = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    clock: {
      act: ActIndex.make(4),
    },
    palette: {
      primary: {
        blue: Level.make(0.05),
        green: Level.make(0.1),
        red: Level.make(1),
      },
    },
  });
});

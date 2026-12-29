import { Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The pixel lines carry the LED wall's picture over the hall, at 0.2.
 */
export const carryTheScreens = StageRemote.use((stageRemote) => {
  return stageRemote.setPixelLines({
    lines: [
      {
        parameters: {
          level: Level.make(0.2),
          source: 'screens',
        },
      },
    ],
  });
});

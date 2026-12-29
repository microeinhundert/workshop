import { Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The strobes' plates hold a dim red.
 */
export const glowInColour = StageRemote.use((stageRemote) => {
  return stageRemote.setStrobes({
    strobes: [
      {
        parameters: {
          color: {
            blue: Level.make(0),
            green: Level.make(0.1),
            red: Level.make(1),
          },
          mode: 'steady',
          plates: Level.make(0.2),
        },
      },
    ],
  });
});

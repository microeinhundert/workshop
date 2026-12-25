import { Level, PatternMetres, RunnerSpacing, RunnerSpeed, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Blue runners of 8 m on every pixel line under the roof, one every 24 m, toward the stage.
 */
export const runAlongTheRoof = StageRemote.use((stageRemote) => {
  return stageRemote.setPixelLines({
    lines: [
      {
        parameters: {
          color: {
            blue: Level.make(1),
            green: Level.make(0.4),
            red: Level.make(0),
          },
          length: PatternMetres.make(8),
          level: Level.make(0.2),
          secondColor: {
            blue: Level.make(0),
            green: Level.make(0),
            red: Level.make(0),
          },
          source: 'runner',
          spacing: RunnerSpacing.make(24),
          speed: RunnerSpeed.make(-25),
          tail: Level.make(0.7),
        },
      },
    ],
  });
});

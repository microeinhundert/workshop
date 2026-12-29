import { Level, PatternMetres, RunnerSpeed, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * A slow wave from red to deep blue along every pixel line, dim.
 */
export const drawASlowWave = StageRemote.use((stageRemote) => {
  return stageRemote.setPixelLines({
    lines: [
      {
        parameters: {
          color: {
            blue: Level.make(0),
            green: Level.make(0.1),
            red: Level.make(1),
          },
          length: PatternMetres.make(40),
          level: Level.make(0.05),
          secondColor: {
            blue: Level.make(0.4),
            green: Level.make(0),
            red: Level.make(0.1),
          },
          source: 'wave',
          speed: RunnerSpeed.make(5),
        },
      },
    ],
  });
});

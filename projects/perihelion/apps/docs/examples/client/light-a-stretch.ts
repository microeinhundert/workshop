import { Level, LineMetres, PixelLineIndex, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Blue on the middle line, from 20 to 40 metres from the Stage.
 */
export const lightAStretch = StageRemote.use((stageRemote) => {
  return stageRemote.setPixelLines({
    lines: [
      {
        from: LineMetres.make(20),
        line: PixelLineIndex.make(3),
        parameters: {
          color: {
            blue: Level.make(1),
            green: Level.make(0.4),
            red: Level.make(0),
          },
          level: Level.make(0.2),
        },
        to: LineMetres.make(40),
      },
    ],
  });
});

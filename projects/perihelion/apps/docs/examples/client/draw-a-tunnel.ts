import { LaserBeamCount, Level, ScanOffset, ScanSize, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * A green tunnel from each projector of the low pair: a circle 28° wide, scanned whole.
 */
export const drawATunnel = StageRemote.use((stageRemote) => {
  return stageRemote.setLasers({
    lasers: [
      {
        bank: 'low',
        parameters: {
          beams: LaserBeamCount.make(0),
          color: {
            blue: Level.make(0.4),
            green: Level.make(1),
            red: Level.make(0),
          },
          height: ScanSize.make(28),
          level: Level.make(1),
          pattern: 'circle',
          tilt: ScanOffset.make(5),
          width: ScanSize.make(28),
        },
      },
    ],
  });
});

import { LaserBeamCount, Level, ScanOffset, ScanSize, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * A pink wave from each projector of the low pair: a line 40° wide, bent by a height of 8°.
 */
export const drawALaserWave = StageRemote.use((stageRemote) => {
  return stageRemote.setLasers({
    lasers: [
      {
        bank: 'low',
        parameters: {
          beams: LaserBeamCount.make(0),
          color: {
            blue: Level.make(0.5),
            green: Level.make(0),
            red: Level.make(1),
          },
          height: ScanSize.make(8),
          level: Level.make(1),
          pattern: 'line',
          tilt: ScanOffset.make(-5),
          width: ScanSize.make(40),
        },
      },
    ],
  });
});

import { Level, PanDegrees, SelectionCount, StageRemote, TiltDegrees } from '@microeinhundert/perihelion-remote-control';

/**
 * The Flown bank nearest the Stage, turned out at its ends and straight at its middle, its two halves mirrored.
 */
export const openTwoWings = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'flown-front',
        parameters: {
          dimmer: Level.make(1),
          pan: {
            values: [PanDegrees.make(-60), PanDegrees.make(0)],
          },
          tilt: TiltDegrees.make(40),
        },
        selection: {
          isPanMirrored: true,
          wings: SelectionCount.make(2),
        },
      },
    ],
  });
});

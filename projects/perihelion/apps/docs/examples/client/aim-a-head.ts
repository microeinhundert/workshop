import { FixtureIndex, Level, PanDegrees, StageRemote, TiltDegrees } from '@microeinhundert/perihelion-remote-control';

/**
 * The fourth head of the Rails at full, turned 30° and tilted 45°.
 */
export const aimAHead = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'rails',
        index: FixtureIndex.make(3),
        parameters: {
          dimmer: Level.make(1),
          pan: PanDegrees.make(30),
          tilt: TiltDegrees.make(45),
        },
      },
    ],
  });
});

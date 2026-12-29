import { BeamDegrees, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The heads of the flown front as a wash: a wide zoom, the heavy frost in, at 0.4.
 */
export const makeAWash = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'flown-front',
        parameters: {
          dimmer: Level.make(0.4),
          heavyFrost: Level.make(1),
          zoom: BeamDegrees.make(45),
        },
      },
    ],
  });
});

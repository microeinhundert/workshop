import { BeamDegrees, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Every head of the seven Rails in red, at full, as narrow beams.
 */
export const redRails = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'rails',
        parameters: {
          color: {
            blue: Level.make(0),
            green: Level.make(0),
            red: Level.make(1),
          },
          dimmer: Level.make(1),
          zoom: BeamDegrees.make(10),
        },
      },
    ],
  });
});

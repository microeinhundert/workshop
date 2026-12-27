import { Degrees, Level, type LightColour, PassBeats, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Red, as the heads mix it.
 */
const RED: LightColour = {
  blue: Level.make(0),
  green: Level.make(0),
  red: Level.make(1),
};

/**
 * Blue, as the heads mix it.
 */
const BLUE: LightColour = {
  blue: Level.make(1),
  green: Level.make(0.2),
  red: Level.make(0),
};

/**
 * Red and blue chasing each other along the rear truss, once along it every four beats.
 */
export const chaseTwoColours = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'rear-truss',
        parameters: {
          color: {
            phaser: {
              beats: PassBeats.make(4),
              phases: [Degrees.make(0), Degrees.make(360)],
              steps: [
                {
                  transition: Level.make(0),
                  value: RED,
                },
                {
                  transition: Level.make(0),
                  value: BLUE,
                },
              ],
            },
          },
          dimmer: Level.make(1),
        },
      },
    ],
  });
});

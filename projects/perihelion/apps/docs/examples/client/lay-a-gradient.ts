import { Level, type LightColour, StageRemote } from '@microeinhundert/perihelion-remote-control';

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
 * A gradient from red to blue over the seven Rails, each Rail in one colour.
 */
export const layAGradient = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'rails',
        parameters: {
          color: {
            values: [RED, BLUE],
          },
          dimmer: Level.make(1),
        },
        selection: {
          order: 'lines',
        },
      },
    ],
  });
});

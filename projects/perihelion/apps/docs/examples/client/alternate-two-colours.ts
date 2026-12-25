import { Level, type LightColour, SelectionGroups, StageRemote } from '@microeinhundert/perihelion-remote-control';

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
 * The rear truss in red and blue by turns, head after head.
 */
export const alternateTwoColours = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'rear-truss',
        parameters: {
          color: {
            values: [RED, BLUE],
          },
          dimmer: Level.make(1),
        },
        selection: {
          groups: SelectionGroups.make(2),
        },
      },
    ],
  });
});

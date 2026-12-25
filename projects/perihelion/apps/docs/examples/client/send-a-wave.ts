import { Degrees, Level, PassBeats, SelectionCount, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * A wave of light that runs from the two ends of a Flown bank to its middle, every eight beats.
 */
export const sendAWave = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'flown-front',
        parameters: {
          dimmer: {
            phaser: {
              beats: PassBeats.make(8),
              phases: [Degrees.make(0), Degrees.make(360)],
              steps: [
                {
                  value: Level.make(1),
                },
                {
                  value: Level.make(0.1),
                },
              ],
            },
          },
        },
        selection: {
          wings: SelectionCount.make(2),
        },
      },
    ],
  });
});

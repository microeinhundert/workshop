import { Level, PassBeats, SelectionCount, StageRemote, TiltDegrees } from '@microeinhundert/perihelion-remote-control';

/**
 * A fan of a Flown bank that opens and closes by ten degrees either way, every eight beats.
 */
export const breatheAFan = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'flown-front',
        parameters: {
          dimmer: Level.make(1),
          tilt: {
            swing: {
              beats: PassBeats.make(8),
              steps: [
                {
                  value: -10,
                },
                { value: 10 },
              ],
            },
            values: [TiltDegrees.make(20), TiltDegrees.make(60)],
          },
        },
        selection: {
          wings: SelectionCount.make(2),
        },
      },
    ],
  });
});

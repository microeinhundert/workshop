import { CrossingBeats, LayerName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Clouds that fade in over eight beats, from the next bar on.
 */
export const fadeToSmoke = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        crossing: {
          beats: CrossingBeats.make(8),
          kind: 'cross',
          start: 'bar',
        },
        layers: [
          {
            generator: 'smoke',
            name: LayerName.make('Clouds'),
          },
        ],
      },
    ],
  });
});

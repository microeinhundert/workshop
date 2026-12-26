import { LayerName, PassBeats, PictureScale, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * An outline that grows and shrinks by a third, once every eight beats.
 */
export const breatheAStar = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            generator: 'polygon',
            name: LayerName.make('Star'),
            scale: {
              swing: {
                beats: PassBeats.make(8),
                steps: [
                  {
                    value: -0.3,
                  },
                  { value: 0.3 },
                ],
              },
              values: [PictureScale.make(1)],
            },
          },
        ],
      },
    ],
  });
});

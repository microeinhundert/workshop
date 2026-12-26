import { DrawingName, LayerName, Level, PassBeats, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The lamp drawn line by line in four beats and taken back in the next four.
 */
export const drawTheLines = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            draw: {
              phaser: {
                beats: PassBeats.make(8),
                steps: [
                  {
                    value: Level.make(0),
                  },
                  {
                    value: Level.make(1),
                  },
                ],
              },
            },
            drawing: DrawingName.make('Lamp'),
            drawOrder: 'in-turn',
            generator: 'drawing',
            name: LayerName.make('Logo'),
          },
        ],
      },
    ],
  });
});

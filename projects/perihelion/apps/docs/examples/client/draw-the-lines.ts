import { DrawingName, LayerName, Level, PassBeats, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The lamp taken back line by line in four beats and drawn again in the next four.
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
        surfaces: 'wall',
      },
    ],
  });
});

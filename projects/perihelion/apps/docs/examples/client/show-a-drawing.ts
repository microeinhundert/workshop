import { DrawingName, LayerName, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The lamp on the wall, glowing.
 */
export const showADrawing = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            drawing: DrawingName.make('Lamp'),
            generator: 'drawing',
            glow: Level.make(0.5),
            name: LayerName.make('Logo'),
          },
        ],
        surfaces: 'wall',
      },
    ],
  });
});

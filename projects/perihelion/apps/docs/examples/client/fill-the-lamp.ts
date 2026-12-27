import { DrawingName, LayerName, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Moving colours that show in the lines of the lamp alone, over dim curtains of light.
 */
export const fillTheLamp = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            generator: 'aurora',
            level: Level.make(0.2),
            name: LayerName.make('Curtains'),
          },
          {
            generator: 'plasma',
            mask: {
              drawing: DrawingName.make('Lamp'),
            },
            name: LayerName.make('Haze'),
          },
        ],
        surfaces: 'wall',
      },
    ],
  });
});

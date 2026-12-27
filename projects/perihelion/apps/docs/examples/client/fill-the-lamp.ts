import { DrawingName, LayerName, Level, LightPower, type ScreenLayer, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Bands from orange to pink that show in the lines of the lamp alone.
 */
const HAZE: ScreenLayer = {
  contrast: LightPower.make(0.3),
  generator: 'plasma',
  mask: {
    drawing: DrawingName.make('Lamp'),
  },
  name: LayerName.make('Haze'),
  palette: [
    {
      blue: Level.make(0.05),
      green: Level.make(0.25),
      red: Level.make(1),
    },
    {
      blue: Level.make(0.6),
      green: Level.make(0.05),
      red: Level.make(1),
    },
  ],
  width: Level.make(1),
};

/**
 * The bands on the main wall, over dim curtains of light.
 */
export const fillTheLamp = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            generator: 'aurora',
            level: Level.make(0.1),
            name: LayerName.make('Curtains'),
          },
          HAZE,
        ],
        surfaces: 'wall',
      },
    ],
  });
});

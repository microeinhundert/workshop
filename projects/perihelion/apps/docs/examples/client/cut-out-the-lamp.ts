import { DrawingName, GlitchAmount, LayerName, Level, LightPower, PassBeats, PictureScale, type ScreenLayer, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Bands from orange to pink with the lamp cut out of them, which
 * grows and shrinks once in two beats and is torn by a light glitch.
 */
const HAZE: ScreenLayer = {
  contrast: LightPower.make(0.3),
  generator: 'plasma',
  mask: {
    drawing: DrawingName.make('Lamp'),
    effects: [
      {
        amount: GlitchAmount.make(0.15),
        kind: 'glitch',
      },
    ],
    isInverted: true,
    scale: {
      phaser: {
        beats: PassBeats.make(2),
        steps: [
          {
            value: PictureScale.make(0.9),
          },
          {
            value: PictureScale.make(1.1),
          },
        ],
      },
    },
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
 * The bands on the main wall, with the lamp dark in them.
 */
export const cutOutTheLamp = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [HAZE],
        surfaces: 'wall',
      },
    ],
  });
});

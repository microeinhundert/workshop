import { DrawingName, LayerName, PassBeats, PictureScale, type ScreenLayer, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Moving colours with the lamp cut out of them, which grows and shrinks once in two beats and is torn by a glitch.
 */
const HAZE: ScreenLayer = {
  generator: 'plasma',
  mask: {
    drawing: DrawingName.make('Lamp'),
    effects: [
      {
        kind: 'glitch',
      },
    ],
    isInverted: true,
    scale: {
      phaser: {
        beats: PassBeats.make(2),
        steps: [
          {
            value: PictureScale.make(0.8),
          },
          {
            value: PictureScale.make(1.1),
          },
        ],
      },
    },
  },
  name: LayerName.make('Haze'),
};

/**
 * The colours on the main wall, with the lamp dark in them.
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

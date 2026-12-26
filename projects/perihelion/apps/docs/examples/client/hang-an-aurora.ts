import { LayerName, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Curtains of light from deep blue to green, across every screen.
 */
export const hangAnAurora = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            generator: 'aurora',
            name: LayerName.make('Curtains'),
            palette: [
              {
                blue: Level.make(0.6),
                green: Level.make(0),
                red: Level.make(0.1),
              },
              {
                blue: Level.make(0.4),
                green: Level.make(1),
                red: Level.make(0),
              },
            ],
          },
        ],
      },
    ],
  });
});

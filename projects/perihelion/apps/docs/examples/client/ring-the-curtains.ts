import { FormCount, LayerName, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Six rings that pulse out over dimmed curtains of light.
 */
export const ringTheCurtains = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            generator: 'aurora',
            level: Level.make(0.4),
            name: LayerName.make('Curtains'),
          },
          {
            blend: 'screen',
            count: FormCount.make(6),
            generator: 'rings',
            name: LayerName.make('Rings'),
          },
        ],
      },
    ],
  });
});

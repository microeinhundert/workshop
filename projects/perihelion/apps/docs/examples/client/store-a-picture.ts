import { FormCount, LayerName, Level, ScreenPresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Rings over dimmed curtains of light under the name `House rings`.
 */
export const storeAPicture = StageRemote.use((stageRemote) => {
  return stageRemote.setScreenPresets({
    presets: [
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
        name: ScreenPresetName.make('House rings'),
      },
    ],
  });
});

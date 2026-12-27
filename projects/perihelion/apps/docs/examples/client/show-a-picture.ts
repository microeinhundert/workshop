import { FormCount, LayerName, ScreenPresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The stored picture on the wall, with twelve rings in place of its six.
 */
export const showAPicture = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        overrides: [
          {
            count: FormCount.make(12),
            name: LayerName.make('Rings'),
          },
        ],
        preset: ScreenPresetName.make('House rings'),
        surfaces: 'wall',
      },
    ],
  });
});

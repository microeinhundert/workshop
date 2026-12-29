import { PresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Swaps the palette's two colours on the LED wall alone.
 */
export const swapTheWallColours = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    screens: {
      primary: {
        preset: PresetName.make('Accent'),
      },
      secondary: {
        preset: PresetName.make('Key'),
      },
    },
  });
});

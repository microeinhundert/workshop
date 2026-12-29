import { ScreenPresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Removes the picture `House rings`.
 */
export const removeHouseRings = StageRemote.use((stageRemote) => {
  return stageRemote.removeScreenPresets({
    names: [ScreenPresetName.make('House rings')],
  });
});

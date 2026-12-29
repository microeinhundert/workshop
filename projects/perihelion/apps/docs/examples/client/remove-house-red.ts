import { PresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Removes the colour preset `House red`.
 */
export const removeHouseRed = StageRemote.use((stageRemote) => {
  return stageRemote.removeColourPresets({
    names: [PresetName.make('House red')],
  });
});

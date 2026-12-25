import { Level, PresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * A red under the name `House red`.
 */
export const storeAColour = StageRemote.use((stageRemote) => {
  return stageRemote.setColourPresets({
    presets: [
      {
        color: {
          blue: Level.make(0.05),
          green: Level.make(0.1),
          red: Level.make(1),
        },
        name: PresetName.make('House red'),
      },
    ],
  });
});

import { Level, PresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The LED wall's highlights in a light blue and its depths in the palette's Accent.
 */
export const colourTheWall = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    screens: {
      primary: {
        blue: Level.make(1),
        green: Level.make(0.6),
        red: Level.make(0),
      },
      secondary: {
        preset: PresetName.make('Accent'),
      },
    },
  });
});

import { Level, PresetName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Every head of the seven Rails at full, in the colour stored as `House red`.
 */
export const followAPreset = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'rails',
        parameters: {
          color: {
            preset: PresetName.make('House red'),
          },
          dimmer: Level.make(1),
        },
      },
    ],
  });
});

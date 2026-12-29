import { FlashSeconds, Level, SparkleDensity, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The strobes sparkle: a few at a time, each at a moment of its own.
 */
export const sparkle = StageRemote.use((stageRemote) => {
  return stageRemote.setStrobes({
    strobes: [
      {
        parameters: {
          density: SparkleDensity.make(0.05),
          flashSeconds: FlashSeconds.make(0.05),
          intensity: Level.make(0.6),
          mode: 'sparkle',
        },
      },
    ],
  });
});

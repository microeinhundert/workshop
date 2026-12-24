import { FlashRate, FlashSeconds, Level, StageRemote, TailSeconds } from '@microeinhundert/perihelion-remote-control';

/**
 * One flash of every strobe under the roof, at full, that dies away over a fifth of a second.
 */
export const strikeTheHall = StageRemote.use((stageRemote) => {
  return stageRemote.setStrobes({
    strobes: [
      {
        parameters: {
          flashSeconds: FlashSeconds.make(0.05),
          intensity: Level.make(1),
          mode: 'flash',
          rate: FlashRate.make(0),
          tailSeconds: TailSeconds.make(0.2),
        },
      },
    ],
  });
});

import { FlashRate, FlashSeconds, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Three flashes a second from every strobe under the roof, without a pause: more than the hall may take.
 */
export const strobeTooFast = StageRemote.use((stageRemote) => {
  return stageRemote.setStrobes({
    strobes: [
      {
        parameters: {
          flashSeconds: FlashSeconds.make(0.05),
          intensity: Level.make(1),
          mode: 'flash',
          rate: FlashRate.make(3),
        },
      },
    ],
  });
});

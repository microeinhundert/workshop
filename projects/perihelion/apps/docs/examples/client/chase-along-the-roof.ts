import { ChaseSpread, FlashRate, FlashSeconds, Level, StageRemote, TailSeconds } from '@microeinhundert/perihelion-remote-control';

/**
 * A flash every two seconds that runs from the Stage to the back of the hall over four beats.
 */
export const chaseAlongTheRoof = StageRemote.use((stageRemote) => {
  return stageRemote.setStrobes({
    strobes: [
      {
        parameters: {
          flashSeconds: FlashSeconds.make(0.1),
          intensity: Level.make(0.4),
          mode: 'flash',
          rate: FlashRate.make(0.5),
          spreadAlong: ChaseSpread.make(4),
          tailSeconds: TailSeconds.make(0.25),
        },
      },
    ],
  });
});

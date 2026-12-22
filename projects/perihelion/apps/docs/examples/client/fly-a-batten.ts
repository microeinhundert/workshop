import { FlownIndex, Level, StageRemote, TrussHeight, TrussTiltDegrees } from '@microeinhundert/perihelion-remote-control';

/**
 * Brings the first Flown batten to 14 metres, tilted 10° and a fifth of the way toward the audience.
 */
export const flyABatten = StageRemote.use((stageRemote) => {
  return stageRemote.setTrusses({
    flown: [
      {
        index: FlownIndex.make(0),
        parameters: {
          height: TrussHeight.make(14),
          tilt: TrussTiltDegrees.make(10),
          travel: Level.make(0.2),
        },
      },
    ],
    rails: [],
  });
});

import { RailIndex, StageRemote, TrussHeight, TrussTiltDegrees } from '@microeinhundert/perihelion-remote-control';

/**
 * Brings the Rail in the middle to 12 metres and raises its right end by 10°.
 */
export const tiltARail = StageRemote.use((stageRemote) => {
  return stageRemote.setTrusses({
    flown: [],
    rails: [
      {
        index: RailIndex.make(3),
        parameters: {
          height: TrussHeight.make(12),
          tilt: TrussTiltDegrees.make(10),
        },
      },
    ],
  });
});

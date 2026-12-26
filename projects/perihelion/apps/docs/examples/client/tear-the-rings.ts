import { CycleBeats, EffectDegrees, LayerName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Rings torn into slanted slices that jump four times a beat, with their colours apart where they jumped.
 */
export const tearTheRings = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            effects: [
              {
                angle: EffectDegrees.make(45),
                beats: CycleBeats.make(2),
                kind: 'glitch',
              },
            ],
            generator: 'rings',
            name: LayerName.make('Rings'),
          },
        ],
      },
    ],
  });
});

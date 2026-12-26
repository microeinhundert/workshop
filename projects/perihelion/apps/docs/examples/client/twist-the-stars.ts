import { EffectReach, LayerName, Level, StageRemote, TwirlDegrees } from '@microeinhundert/perihelion-remote-control';

/**
 * Stars that fly out of the centre, wound up about it and pulled apart into red, green and blue.
 */
export const twistTheStars = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            effects: [
              {
                amount: TwirlDegrees.make(180),
                kind: 'twirl',
                size: EffectReach.make(3),
              },
              {
                kind: 'split',
                size: Level.make(0.08),
              },
            ],
            generator: 'starfield',
            name: LayerName.make('Stars'),
          },
        ],
      },
    ],
  });
});

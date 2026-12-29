import { Level, StageRemote, StrobeRate } from '@microeinhundert/perihelion-remote-control';

/**
 * The heads of the apron strobe at three flashes a second, at full.
 */
export const strobeTheApron = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'apron',
        parameters: {
          dimmer: Level.make(1),
          shutterMode: 'strobe',
          strobeRate: StrobeRate.make(3),
        },
      },
    ],
  });
});

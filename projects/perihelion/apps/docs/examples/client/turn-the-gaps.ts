import { Degrees, Level, PassBeats, StageRemote, StepWidth } from '@microeinhundert/perihelion-remote-control';

/**
 * A phaser turns the figure of the gaps' lasers once every eight beats.
 */
export const turnTheGaps = StageRemote.use((stageRemote) => {
  return stageRemote.setLasers({
    lasers: [
      {
        bank: 'gaps',
        parameters: {
          phase: {
            phaser: {
              beats: PassBeats.make(8),
              steps: [
                {
                  transition: Level.make(0),
                  value: Degrees.make(0),
                  width: StepWidth.make(0.01),
                },
                {
                  value: Degrees.make(360),
                },
              ],
            },
          },
        },
      },
    ],
  });
});

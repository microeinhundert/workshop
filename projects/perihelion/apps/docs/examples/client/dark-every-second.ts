import { Level, SelectionCount, SelectionOffset, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Every second head of the apron, from the second on, goes dark; the others keep what they have.
 */
export const darkEverySecond = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'apron',
        parameters: {
          dimmer: Level.make(0),
        },
        selection: {
          every: SelectionCount.make(2),
          offset: SelectionOffset.make(1),
        },
      },
    ],
  });
});

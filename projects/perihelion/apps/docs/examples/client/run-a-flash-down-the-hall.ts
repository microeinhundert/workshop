import { CycleBeats, Degrees, LayerName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * A flash that runs over the four banks of battens, from the Stage into the hall, once every eight beats.
 */
export const runAFlashDownTheHall = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        frame: 'panel',
        layers: [
          {
            beats: CycleBeats.make(8),
            generator: 'flash',
            name: LayerName.make('Flash'),
          },
        ],
        phaseAcross: Degrees.make(270),
        selection: {
          order: 'cells',
        },
        surfaces: 'battens',
      },
    ],
  });
});

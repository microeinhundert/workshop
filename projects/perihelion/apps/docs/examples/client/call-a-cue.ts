import { CueBeat, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * A Cue in amber at the middle of its eight beats: crossing
 * heads, tunnels from the lasers and a diamond on the LED wall.
 */
export const callACue = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    cue: {
      beat: CueBeat.make(4),
      cue: {
        focus: 'cross',
        gel: {
          blue: Level.make(0.05),
          green: Level.make(0.4),
          red: Level.make(1),
        },
        laser: 'orbit',
        motif: 'diamond',
      },
      level: Level.make(1),
    },
  });
});

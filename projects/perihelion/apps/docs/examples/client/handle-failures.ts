import { StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect } from 'effect';

/**
 * Jumps to the next Act, and says what to do where no Stage of this version answers.
 */
export const nextAct = StageRemote.use((stageRemote) => {
  return stageRemote.nextAct;
}).pipe(
  Effect.catchTags({
    RemoteControlUnreachable: () => {
      return Console.error('Start the Stage first.');
    },
    StageVersionUnsupported: ({ clientVersion, stageVersion }) => {
      return Console.error(`The Stage speaks version ${stageVersion}, this program ${clientVersion}.`);
    },
  }),
);

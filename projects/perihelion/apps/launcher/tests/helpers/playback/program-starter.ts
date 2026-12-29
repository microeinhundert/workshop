import type { InstalledVersion, VersionStarter } from '@microeinhundert/updates';
import { Effect, Function } from 'effect';

/**
 * What the start of a program can say of its Version.
 */
type TrialWord = 'begun' | 'failed' | 'working';

/**
 * What starts one program, whatever becomes of it, and hands on what its start says of it.
 */
export const starterOf = ({ executable, version }: InstalledVersion, hear: (word: TrialWord) => Effect.Effect<void> = Function.constant(Effect.void)): VersionStarter => {
  return {
    run: (start) => {
      return start({
        begun: hear('begun'),
        executable,
        failed: hear('failed'),
        version,
        working: hear('working'),
      });
    },
  };
};

import { Array, Effect, Option } from 'effect';

import type { Spawner } from '#src/shared/api/bounded-command.ts';
import { type NpmRun, retryingNpm, runNpmCommand } from '#src/shared/api/npm-cli.ts';
import type { RegistryConnection } from '#src/shared/api/npm-registry.ts';
import type { RunPlace } from '#src/shared/api/run-place.ts';
import { NpmCommandFailed, type NpmUnavailable } from '#src/shared/model/npm-failures.ts';

/**
 * What the npm operations past packing need: the spawner, the registry, the npm floor's check, run once, and where
 * release-kit runs.
 */
export interface NpmContext {
  readonly floor: Effect.Effect<void, NpmCommandFailed>;
  readonly place: RunPlace;
  readonly registry: RegistryConnection;
  readonly spawner: Spawner;
}

/**
 * The npm codes of a command refused for its credentials.
 */
const CREDENTIAL_CODES = ['E401', 'E403', 'ENEEDAUTH'];

/**
 * Whether npm refused a command for its credentials.
 */
export const isCredentialRefusal = (run: NpmRun) => {
  return Option.exists(run.code, (code) => {
    return Array.contains(CREDENTIAL_CODES, code);
  });
};

/**
 * Runs an npm command once the floor holds, retrying a registry that cannot answer now; answers how it ended.
 */
const npm = (context: NpmContext, args: readonly string[], cwd: Option.Option<string>) => {
  return Effect.andThen(context.floor, runNpmCommand(context.spawner, Array.prepend(args, 'npm'), cwd));
};

/**
 * Runs an npm command and decides on how it ended, retrying the whole while the registry cannot answer now.
 */
export const npmAttempt = <Value, Failure>(context: NpmContext, args: readonly string[], decide: (run: NpmRun) => Effect.Effect<Value, Failure | NpmUnavailable>) => {
  return retryingNpm(Effect.flatMap(npm(context, args, Option.none()), decide));
};

/**
 * The failure of something release-kit could not read in npm's output.
 */
export const unreadableOutput = (doing: string) => {
  return (error: { readonly message: string }) => {
    return NpmCommandFailed.make({
      fix: 'Rerun the job; should npm keep printing so, report it to release-kit with this message.',
      message: `npm's output could not be read, ${doing}: ${error.message}`,
    });
  };
};

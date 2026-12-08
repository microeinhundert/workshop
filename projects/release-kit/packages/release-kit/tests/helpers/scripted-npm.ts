import { type FetchStub, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { Array, ConfigProvider, Effect, Match, Ref, String } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { Npm } from '#src/shared/api/npm.ts';
import { withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '#tests/helpers/scripted-processes.ts';

/**
 * The npm the scripted command line reports unless a case says otherwise: the floor.
 */
export const SCRIPTED_NPM = '11.21.0';

/**
 * A registry that knows no package.
 */
export const emptyRegistry = () => {
  return respondWith(() => {
    return jsonResponse(404, {
      error: 'Not found',
    });
  });
};

/**
 * The lines of a run that start with a prefix.
 */
export const linesStarting = (lines: readonly string[], prefix: string) => {
  return Array.filter(lines, String.startsWith(prefix));
};

/**
 * Answers `npm --version` with {@link SCRIPTED_NPM} and every other command as the case's script says.
 */
export const withNpmVersion = (answer: (line: string) => ProcessAnswer, version: string = SCRIPTED_NPM) => {
  return (line: string) => {
    return Match.value(line).pipe(
      Match.when('npm --version', () => {
        return printing(`${version}\n`);
      }),
      Match.orElse(answer),
    );
  };
};

/**
 * Runs an operation of the npm service in the context.
 */
const withNpm = Effect.fnUntraced(function* <Value, Failure>(operation: (npm: (typeof Npm)['Service']) => Effect.Effect<Value, Failure>) {
  const npm = yield* Npm;

  return yield* operation(npm);
});

/**
 * Runs an operation of the live npm service over a scripted command line and a scripted registry, moving the test clock
 * past every retry, and returns its exit with the command lines it ran.
 */
export const overScriptedNpm = Effect.fn('overScriptedNpm')(function* <Value, Failure>(answer: (line: string) => ProcessAnswer, fetch: FetchStub, operation: (npm: (typeof Npm)['Service']) => Effect.Effect<Value, Failure>) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const client = yield* stubClient(fetch.run);

  const exit = yield* withRetriesElapsed(
    withNpm(operation).pipe(
      Effect.provideServiceEffect(Npm, Effect.orDie(Npm.make)),
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({
          env: {},
        }),
      ),
      Effect.exit,
    ),
  );

  const processes = yield* Ref.get(started);

  const lines = Array.map(processes, (process) => {
    return process.line;
  });

  return {
    exit,
    lines,
  };
}, Effect.scoped);

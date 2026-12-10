import { type FetchStub, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Array, ConfigProvider, Effect, type Exit, Match, Ref, String } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { Npm } from '#src/shared/api/npm.ts';
import { withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { timedClient } from '#tests/helpers/timed-client.ts';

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
 * What a run over the scripted command line and registry did: its exit, the command lines it ran, the processes it
 * started and the clock's times of the requests it sent.
 */
const runOf = Effect.fnUntraced(function* <Value, Failure>(exit: Exit.Exit<Value, Failure>, started: Ref.Ref<readonly StartedProcess[]>, sentAt: Ref.Ref<readonly number[]>) {
  const processes = yield* Ref.get(started);
  const sent = yield* Ref.get(sentAt);

  return {
    exit,
    lines: Array.map(processes, (process) => {
      return process.line;
    }),
    processes,
    sentAt: sent,
  };
});

/**
 * Runs an operation of the live npm service over a scripted command line and a scripted registry, in the given
 * environment, moving the test clock past every retry, and returns its exit with the command lines it ran, the
 * processes it started and the clock's times of the requests it sent to the registry.
 */
export const overScriptedNpmIn = (env: { readonly [Name in string]: string }) => {
  return Effect.fn('overScriptedNpm')(function* <Value, Failure>(answer: (line: string) => ProcessAnswer, fetch: FetchStub, operation: (npm: (typeof Npm)['Service']) => Effect.Effect<Value, Failure>) {
    const started = yield* Ref.make<readonly StartedProcess[]>([]);
    const sentAt = yield* Ref.make<readonly number[]>([]);
    const client = yield* timedClient(fetch, sentAt);

    const exit = yield* withRetriesElapsed(
      withNpm(operation).pipe(
        Effect.provideServiceEffect(Npm, Effect.orDie(Npm.make)),
        Effect.provideService(HttpClient.HttpClient, client),
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)),
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env,
          }),
        ),
        Effect.exit,
      ),
    );

    return yield* runOf(exit, started, sentAt);
  }, Effect.scoped);
};

/**
 * {@link overScriptedNpmIn} an environment that sets no variable.
 */
export const overScriptedNpm = overScriptedNpmIn({});

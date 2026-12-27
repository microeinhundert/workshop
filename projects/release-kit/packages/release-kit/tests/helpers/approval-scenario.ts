import { Array, Effect, Exit, Function, Option, pipe, Record, Schema, Struct } from 'effect';
import { CliError } from 'effect/cli';

import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { factsOf, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';

/**
 * What every failure of a command says: what is wrong and what clears it.
 */
const PRINTED = Schema.Struct({
  fix: Schema.String,
  message: Schema.String,
});

/**
 * A world where `run-1` staged `@acme/widgets` 1.3.0 into `prod`, and its configuration file.
 */
export const stagedWorld = Effect.fnUntraced(function* () {
  const configFile = yield* widgetsRepository('1.3.0');
  const world = yield* makeWorld();
  yield* workflowRun(world, configFile, 'run-1');

  return {
    configFile,
    world,
  };
});

/**
 * The status of `@acme/widgets` 1.3.0 on the registry, none where the registry lacks it.
 */
export const registryStatus = Effect.fnUntraced(function* (world: FakeWorld) {
  const facts = yield* factsOf(world);

  return pipe(Record.get(facts.registry, '@acme/widgets'), Option.flatMap(Record.get('1.3.0')), Option.map(Struct.get('status')));
});

/**
 * The tag of the failure a command ended with, none where it succeeded.
 */
export const failureTag = <
  Value,
  Failure extends {
    readonly _tag: string;
  },
>(
  exit: Exit.Exit<Value, Failure>,
) => {
  return pipe(Exit.findErrorOption(exit), Option.map(Struct.get('_tag')));
};

/**
 * What a command that ended with a failure prints about it, its fix included; empty where it succeeded.
 */
export const refusalText = <Value, Failure>(exit: Exit.Exit<Value, Failure>) => {
  return pipe(
    Exit.findErrorOption(exit),
    Option.flatMap((failure) => {
      return Option.liftPredicate(failure, Schema.is(PRINTED));
    }),
    Option.match({
      onNone: Function.constant(''),
      onSome: ({ fix, message }) => {
        return `${message}\n${fix}`;
      },
    }),
  );
};

/**
 * The tag of the failure a command ended with, or, where the command line refused its arguments and showed its help,
 * the tag of the first parse error behind that; none where it succeeded.
 */
export const refusalTag = <
  Value,
  Failure extends {
    readonly _tag: string;
  },
>(
  exit: Exit.Exit<Value, Failure>,
) => {
  return pipe(
    Exit.findErrorOption(exit),
    Option.flatMap((failure) => {
      if (!Schema.is(CliError.ShowHelp)(failure)) {
        return Option.some(failure._tag);
      }

      return Option.map(Array.head(failure.errors), Struct.get('_tag'));
    }),
  );
};

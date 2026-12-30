import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Result, String } from 'effect';

import type { StageFunctionReference } from '#src/shared/api/stage-function-reference.ts';
import { STAGE_FUNCTIONS } from '#src/shared/api/stage-functions.ts';
import { placedFields, wordsOf } from '#src/shared/model/reference/stage-field.ts';
import { groupsOf } from '#tests/helpers/cpp-text.ts';
import { requireFieldsOnce } from '#tests/helpers/struct-fields.ts';

/**
 * The stage's Remote Control settings, from this file, which allow the stage actor's functions one by one.
 */
const SETTINGS = ['..', '..', '..', '..', '..', 'apps', 'stage', 'Config', 'DefaultRemoteControl.ini'];

/**
 * The functions the stage lets Remote Control call, as its settings name them.
 */
const allowedFunctions = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...SETTINGS));

  return Array.map(groupsOf(text, /^\+CustomAllowedRemoteFunctionCalls=.*FunctionName=\("(?<name>\w+)"\)/gmu), ({ name = '' }) => {
    return name;
  });
});

/**
 * What of a function says nothing of itself: the function, by its
 * name, and each field of its command and its answer, by its path.
 */
const requireSilent = ({ answers, description, name, takes }: StageFunctionReference) => {
  const structs = Array.map([...Option.toArray(takes), ...Option.toArray(answers)], requireFieldsOnce);

  return Result.map(Result.all(structs), (fields) => {
    const silent = Array.filter(placedFields(Array.flatten(fields), name), ({ field }) => {
      return String.isEmpty(field.description);
    });

    return [
      ...(String.isEmpty(description) ? [name] : []),
      ...Array.map(silent, ({ path }) => {
        return path;
      }),
    ];
  });
};

/**
 * Every word of a function's command and answer, the client's with the wire's its reference sets beside it.
 */
const requireWords = ({ answers, takes }: StageFunctionReference) => {
  const structs = Array.map([...Option.toArray(takes), ...Option.toArray(answers)], requireFieldsOnce);

  return Result.map(Result.all(structs), (fields) => {
    return Array.flatMap(placedFields(Array.flatten(fields), ''), ({ field }) => {
      return wordsOf(field.value);
    });
  });
};

layer(NodeServices.layer)('The functions of the stage actor', (it) => {
  it.effect('are the ones the stage’s settings let Remote Control call, each once', () => {
    return Effect.gen(function* () {
      const allowed = yield* allowedFunctions;

      const named = Array.map(STAGE_FUNCTIONS, ({ name }) => {
        return name;
      });

      assert.deepStrictEqual(Array.sort(named, Order.String), Array.sort(allowed, Order.String));
    });
  });

  it.effect.each(STAGE_FUNCTIONS)('$name says what it does, and what every field of its command and its answer is', (stageFunction) => {
    return Effect.gen(function* () {
      const silent = yield* Effect.fromResult(requireSilent(stageFunction));

      assert.deepStrictEqual(silent, []);
    });
  });

  it.effect('hold the words that are set beside the stage’s, more than fifty in the screens’ alone', () => {
    return Effect.gen(function* () {
      const setScreens = yield* Effect.fromOption(
        Array.findFirst(STAGE_FUNCTIONS, ({ name }) => {
          return name === 'SetScreens';
        }),
      );

      const words = yield* Effect.fromResult(requireWords(setScreens));

      assert.isAbove(words.length, 50);
    });
  });

  it.effect.each(STAGE_FUNCTIONS)('$name sets each word of the client beside the stage’s own for it, though the schemas pair them by place alone', (stageFunction) => {
    return Effect.gen(function* () {
      const words = yield* Effect.fromResult(requireWords(stageFunction));

      const crossed = Array.filter(words, ({ name, wireName }) => {
        return pipe(name, String.kebabToSnake, String.snakeToPascal) !== wireName;
      });

      assert.deepStrictEqual(crossed, []);
    });
  });
});

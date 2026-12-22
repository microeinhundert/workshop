import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Result, String } from 'effect';

import { STAGE_FUNCTIONS, type StageFunctionReference } from '#src/shared/api/stage-functions.ts';
import { placedFields, StageValue, type StageWord } from '#src/shared/model/stage-field.ts';
import { requireStageFields } from '#src/shared/model/stage-fields.ts';
import { groupsOf } from '#tests/helpers/cpp-text.ts';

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
 * What of a function says nothing of itself: the function, by its name, and each field of its command and its answer,
 * by its path.
 */
const requireSilent = ({ answers, description, name, takes }: StageFunctionReference) => {
  const structs = Array.map([...Option.toArray(takes), ...Option.toArray(answers)], requireStageFields);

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
 * The words a value takes, those of a list's elements included.
 */
const wordsOf = (value: StageValue): readonly StageWord[] => {
  if (StageValue.$is('List')(value)) {
    return wordsOf(value.element);
  }

  if (StageValue.$is('Words')(value)) {
    return value.words;
  }

  return [];
};

/**
 * Every word of a function's command and answer, the client's with the wire's its reference sets beside it.
 */
const requireWords = ({ answers, takes }: StageFunctionReference) => {
  const structs = Array.map([...Option.toArray(takes), ...Option.toArray(answers)], requireStageFields);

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

  it.effect('say what they do, and what every field of their commands and answers is', () => {
    return Effect.gen(function* () {
      const silent = yield* pipe(Array.map(STAGE_FUNCTIONS, requireSilent), Result.all, Effect.fromResult);

      assert.deepStrictEqual(Array.flatten(silent), []);
    });
  });

  it.effect('set each word of the client beside the stage’s own for it, though the schemas pair them by place alone', () => {
    return Effect.gen(function* () {
      const words = yield* pipe(Array.map(STAGE_FUNCTIONS, requireWords), Result.all, Effect.fromResult);

      const crossed = Array.filter(Array.flatten(words), ({ name, wireName }) => {
        return pipe(name, String.kebabToSnake, String.snakeToPascal) !== wireName;
      });

      assert.isAbove(Array.flatten(words).length, 50);
      assert.deepStrictEqual(crossed, []);
    });
  });
});

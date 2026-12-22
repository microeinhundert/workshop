import { placedFields, requireStageFields, STAGE_FUNCTIONS, type StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, FileSystem, Function, Match, Option, pipe, Record, Result, Schema } from 'effect';

import type { KnownNames } from '#tests/helpers/docs-names.ts';
import { jsonExamples, keysIn } from '#tests/helpers/examples.ts';
import { PrintedCommandLine } from '#tests/helpers/printed-reference.ts';

/**
 * Reads the npm scripts of a package's manifest.
 */
const decodeScripts = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      scripts: Schema.Record(Schema.String, Schema.String),
    }),
  ),
);

/**
 * The words a value may be, as a request writes them, those of a list's elements included.
 */
const wordsOf = (value: StageValue): readonly string[] => {
  const hasNone = Function.constant([]);

  return Match.value(value).pipe(
    Match.tagsExhaustive({
      Colour: hasNone,
      Group: hasNone,
      List: ({ element }) => {
        return wordsOf(element);
      },
      Number: hasNone,
      Switch: hasNone,
      Text: hasNone,
      Words: ({ words }) => {
        return Array.map(words, ({ wireName }) => {
          return wireName;
        });
      },
    }),
  );
};

/**
 * The functions of the stage, every field of their commands and answers, and every word a field may be.
 */
const requireStageNames = () => {
  const structs = Array.flatMap(STAGE_FUNCTIONS, ({ answers, takes }) => {
    return [...Option.toArray(takes), ...Option.toArray(answers)];
  });

  const functions = Array.map(STAGE_FUNCTIONS, ({ name }) => {
    return name;
  });

  return pipe(
    structs,
    Array.map(requireStageFields),
    Result.all,
    Result.map((fields) => {
      const names = Array.flatMap(placedFields(Array.flatten(fields), ''), ({ field }) => {
        return [field.wireName, ...wordsOf(field.value)];
      });

      return Array.appendAll(functions, names);
    }),
  );
};

/**
 * What the stage, its command line and its client have, each name read from where it is defined: the stage's functions,
 * fields and values from the client's schemas, the commands from the stage's printer, the scripts from the stage's
 * manifest, what the client exports from its entry, and the words of a message around a request from the examples.
 */
export const knownNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const printedCommandLine = yield* PrintedCommandLine;
  const manifest = yield* fileSystem.readFileString('../stage/package.json');
  const { scripts } = yield* decodeScripts(manifest);
  const stageNames = yield* Effect.fromResult(requireStageNames());
  const examples = yield* jsonExamples('');

  const client = yield* Effect.promise(() => {
    return import('@microeinhundert/perihelion-remote-control');
  });

  const messageWords = Array.flatMap(examples, ({ json }) => {
    return keysIn(json);
  });

  const known: KnownNames = {
    commandLine: printedCommandLine,
    scripts: Record.keys(scripts),
    stageNames: pipe(
      stageNames,
      Array.appendAll(messageWords),
      Array.appendAll(
        Record.keys({
          ...client,
        }),
      ),
    ),
  };

  return known;
});

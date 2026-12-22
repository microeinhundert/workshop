import { type PlacedField, placedFields, requireStageFields, STAGE_FUNCTIONS, wordsOf } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, FileSystem, Option, pipe, Record, Result, Schema } from 'effect';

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
 * A field's name in a request, and every word it may be as a request writes it.
 */
const requestNames = ({ field }: PlacedField) => {
  const words = Array.map(wordsOf(field.value), ({ wireName }) => {
    return wireName;
  });

  return [field.wireName, ...words];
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
      return Array.appendAll(functions, Array.flatMap(placedFields(Array.flatten(fields), ''), requestNames));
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

import { type PlacedField, placedFields, requireStageFields, STAGE_FUNCTIONS, WirePushExtent, WireStatePush, wordsOf } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { sessionQuotes } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect, FileSystem, Option, pipe, Record, Result, Schema } from 'effect';

import type { CommandLine } from '#src/shared/model/command-line.ts';
import { jsonExamples, keysIn } from '#tests/helpers/examples.ts';
import { PrintedCommandLine } from '#tests/helpers/printed-reference.ts';

/**
 * What the stage and its client have to name: the commands and flags of `unreal:remote`, the npm scripts of the stage,
 * and the functions, fields, values and failures a page may write in code.
 */
export interface KnownNames {
  readonly commandLine: CommandLine;
  readonly scripts: readonly string[];
  readonly stageNames: readonly string[];
}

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
 * Reads the names of the colour presets out of the state a stage answered.
 */
const decodePresets = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: Schema.Struct({
      ColorPresets: Schema.Array(
        Schema.Struct({
          Name: Schema.String,
        }),
      ),
    }),
  }),
);

/**
 * The names of the presets a stage has before anyone stores one: the palette's two.
 */
const palettePresets = Effect.gen(function* () {
  const { firstState } = yield* sessionQuotes;
  const { ReturnValue } = yield* decodePresets(firstState);

  return Array.map(ReturnValue.ColorPresets, ({ Name }) => {
    return Name;
  });
});

/**
 * The stage's manifest, read for its npm scripts.
 */
const stageManifest = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const manifest = yield* fileSystem.readFileString('../stage/package.json');

  return yield* decodeScripts(manifest);
});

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
 * The fields around the state in a push of it, and the words of its extent.
 */
const PUSH_NAMES = [...Record.keys(WireStatePush.from.fields), ...WirePushExtent.literals];

/**
 * What the stage, its command line and its client have, each name read from where it is defined: the
 * stage's functions, fields and values from the client's schemas, the commands from the stage's
 * printer, the scripts from the stage's manifest, what the client exports from its entry, the palette's
 * presets from the recorded state, and the words of a message around a request from the examples.
 */
export const knownNames = Effect.gen(function* () {
  const printedCommandLine = yield* PrintedCommandLine;
  const { scripts } = yield* stageManifest;
  const stageNames = yield* Effect.fromResult(requireStageNames());
  const examples = yield* jsonExamples('');
  const presets = yield* palettePresets;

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
      Array.appendAll(PUSH_NAMES),
      Array.appendAll(presets),
      Array.appendAll(
        Record.keys({
          ...client,
        }),
      ),
    ),
  };

  return known;
});

import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Result, Schema, String } from 'effect';

/**
 * The `Models:` header of a model file: the line that starts with it and the lines below it that continue its list.
 */
const MODELS_HEADER = /^\\\* Models: (.*(?:\n\\\*\s{2,}.*)*)/mu;

/**
 * The note a header puts after a source, the symbol the model covers: ``src/features/x.ts (`claim`)``.
 */
const SOURCE_NOTE = /\s*\(.*\)$/u;

/**
 * The part of `turbo.json` the check reads: the inputs of the `test:models` task.
 */
const TurboSchema = Schema.Struct({
  tasks: Schema.Struct({
    'test:models': Schema.Struct({
      inputs: Schema.Array(Schema.String),
    }),
  }),
});

/**
 * Decodes the text of `turbo.json` into the part of it the check reads.
 */
const decodeTurbo = Schema.decodeEffect(Schema.fromJsonString(TurboSchema));

/**
 * The source paths a model file's `Models:` header names, without the note after each, none where it has no header.
 */
const modelledSources = (model: string): readonly string[] => {
  return pipe(
    model,
    String.match(MODELS_HEADER),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.match({
      onNone: Function.constant([]),
      onSome: (header) => {
        return pipe(
          header,
          String.replaceAll('\\*', ' '),
          String.split(','),
          Array.filterMap((part) => {
            return pipe(part, String.replace(SOURCE_NOTE, ''), String.trim, Result.liftPredicate(String.isNonEmpty, Function.identity));
          }),
        );
      },
    }),
  );
};

layer(NodeServices.layer)('The inputs of the test:models task', (it) => {
  it.effect('cover every source a model file names in its Models: header, so a change to the code a model checks reruns the check', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const site = path.resolve(import.meta.dirname, '../..');
      const turboText = yield* fileSystem.readFileString(path.join(site, 'turbo.json'));
      const turbo = yield* decodeTurbo(turboText);
      const covered = matchesAnyGlob(turbo.tasks['test:models'].inputs);
      const folder = path.join(site, 'tooling/models');
      const entries = yield* fileSystem.readDirectory(folder);

      const models = Array.filter(entries, (entry) => {
        return pipe(entry, String.endsWith('.tla'));
      });

      const headers = yield* Effect.forEach(
        models,
        (model) => {
          return Effect.map(fileSystem.readFileString(path.join(folder, model)), (text) => {
            return {
              model,
              sources: modelledSources(text),
            };
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.isAbove(models.length, 0);

      const problems = Array.flatMap(headers, ({ model, sources }) => {
        return Array.match(sources, {
          onEmpty: () => {
            return [`${model}: names no source in a Models: header`];
          },
          onNonEmpty: (named) => {
            return pipe(
              named,
              Array.filterMap((source) => {
                return Result.liftPredicate(source, Predicate.not(covered), Function.identity);
              }),
              Array.map((source) => {
                return `${model}: ${source}`;
              }),
            );
          },
        });
      });

      assert.deepStrictEqual(problems, []);
    });
  });
});
